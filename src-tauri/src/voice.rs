//! Voice transcription sidecar lifecycle management.
//!
//! Manages the Python whisper-api process: start, stop, health checks,
//! and proxying transcription requests.

use std::process::Stdio;
use std::time::Duration;

use log::{debug, info};
use serde::{Deserialize, Serialize};
use tokio::process::{Child, Command};
use tokio::sync::Mutex;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VoiceServiceStatus {
    pub running: bool,
    pub status: String, // "stopped", "starting", "loading", "ready", "error"
    pub model_size: Option<String>,
    pub device: Option<String>,
    pub compute_type: Option<String>,
    pub error: Option<String>,
    pub port: u16,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TranscriptionResult {
    pub text: String,
    pub language: Option<String>,
    pub language_probability: Option<f64>,
    pub duration: Option<f64>,
    pub processing_time: Option<f64>,
}

#[derive(Debug, thiserror::Error)]
pub enum VoiceError {
    #[error("Voice service not running")]
    NotRunning,
    #[error("Voice service failed to start: {0}")]
    StartFailed(String),
    #[error("Health check failed: {0}")]
    HealthCheckFailed(String),
    #[error("Transcription failed: {0}")]
    TranscriptionFailed(String),
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Request error: {0}")]
    Request(String),
}

// ---------------------------------------------------------------------------
// VoiceService
// ---------------------------------------------------------------------------

/// Manages the Python whisper-api sidecar process.
pub struct VoiceService {
    process: Mutex<Option<Child>>,
    port: u16,
    whisper_api_dir: String,
}

impl VoiceService {
    pub fn new(whisper_api_dir: String, port: u16) -> Self {
        Self {
            process: Mutex::new(None),
            port,
            whisper_api_dir,
        }
    }

    /// Start the Python whisper-api sidecar process.
    pub async fn start(&self) -> Result<(), VoiceError> {
        let mut proc_guard = self.process.lock().await;

        // Check if already running
        if let Some(ref mut child) = *proc_guard {
            match child.try_wait() {
                Ok(Some(_)) => {
                    // Process exited, clear it
                    *proc_guard = None;
                }
                Ok(None) => {
                    info!("Voice service already running");
                    return Ok(());
                }
                Err(_) => {
                    *proc_guard = None;
                }
            }
        }

        info!("Starting voice service on port {}...", self.port);

        // Find uv binary
        let uv_path = which::which("uv").map_err(|e| {
            VoiceError::StartFailed(format!("uv not found in PATH: {}", e))
        })?;

        let child = Command::new(uv_path)
            .arg("run")
            .arg("--directory")
            .arg(&self.whisper_api_dir)
            .arg("python")
            .arg("-m")
            .arg("whisper_api")
            .env("WHISPER_HOST", "127.0.0.1")
            .env("WHISPER_PORT", self.port.to_string())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true)
            .spawn()
            .map_err(|e| VoiceError::StartFailed(format!("Failed to spawn process: {}", e)))?;

        *proc_guard = Some(child);
        drop(proc_guard);

        // Wait for the service to become reachable (health endpoint)
        self.wait_for_ready(Duration::from_secs(60)).await?;

        info!("Voice service started successfully");
        Ok(())
    }

    /// Stop the voice service.
    pub async fn stop(&self) -> Result<(), VoiceError> {
        let mut proc_guard = self.process.lock().await;
        if let Some(mut child) = proc_guard.take() {
            info!("Stopping voice service...");
            let _ = child.kill().await;
            let _ = child.wait().await;
            info!("Voice service stopped");
        }
        Ok(())
    }

    /// Check if the process is still running.
    pub async fn is_running(&self) -> bool {
        let mut proc_guard = self.process.lock().await;
        if let Some(ref mut child) = *proc_guard {
            match child.try_wait() {
                Ok(Some(_)) => {
                    *proc_guard = None;
                    false
                }
                Ok(None) => true,
                Err(_) => {
                    *proc_guard = None;
                    false
                }
            }
        } else {
            false
        }
    }

    /// Get the service status by calling the /health endpoint.
    pub async fn get_status(&self) -> VoiceServiceStatus {
        if !self.is_running().await {
            return VoiceServiceStatus {
                running: false,
                status: "stopped".to_string(),
                model_size: None,
                device: None,
                compute_type: None,
                error: None,
                port: self.port,
            };
        }

        let url = format!("http://127.0.0.1:{}/health", self.port);
        match reqwest::get(&url).await {
            Ok(resp) => {
                if let Ok(json) = resp.json::<serde_json::Value>().await {
                    let status = json["status"].as_str().unwrap_or("unknown").to_string();
                    let model = &json["model"];
                    VoiceServiceStatus {
                        running: true,
                        status,
                        model_size: model["model_size"].as_str().map(String::from),
                        device: model["device"].as_str().map(String::from),
                        compute_type: model["compute_type"].as_str().map(String::from),
                        error: model["load_error"].as_str().map(String::from),
                        port: self.port,
                    }
                } else {
                    VoiceServiceStatus {
                        running: true,
                        status: "unknown".to_string(),
                        model_size: None,
                        device: None,
                        compute_type: None,
                        error: Some("Failed to parse health response".to_string()),
                        port: self.port,
                    }
                }
            }
            Err(e) => VoiceServiceStatus {
                running: true,
                status: "unreachable".to_string(),
                model_size: None,
                device: None,
                compute_type: None,
                error: Some(e.to_string()),
                port: self.port,
            },
        }
    }

    /// Wait for the service to respond to health checks.
    async fn wait_for_ready(&self, timeout: Duration) -> Result<(), VoiceError> {
        let start = std::time::Instant::now();
        let url = format!("http://127.0.0.1:{}/health", self.port);

        loop {
            if start.elapsed() > timeout {
                return Err(VoiceError::HealthCheckFailed(
                    "Timeout waiting for voice service to start".to_string(),
                ));
            }

            // Check if process is still alive
            if !self.is_running().await {
                return Err(VoiceError::StartFailed(
                    "Voice service process exited unexpectedly".to_string(),
                ));
            }

            match reqwest::get(&url).await {
                Ok(resp) if resp.status().is_success() => {
                    debug!("Voice service health check passed");
                    return Ok(());
                }
                _ => {
                    tokio::time::sleep(Duration::from_millis(500)).await;
                }
            }
        }
    }

    pub fn base_url(&self) -> String {
        format!("http://127.0.0.1:{}", self.port)
    }
}

impl Drop for VoiceService {
    fn drop(&mut self) {
        // Try to kill the process synchronously on drop
        if let Ok(mut guard) = self.process.try_lock() {
            if let Some(ref mut child) = *guard {
                // Use start_kill which is non-async
                let _ = child.start_kill();
            }
        }
    }
}
