use log::info;
use std::process::Stdio;
use thiserror::Error;
use tokio::process::{Child, Command};

#[derive(Debug, Error)]
pub enum ProcessError {
    #[error("Failed to spawn agent process: {0}")]
    SpawnFailed(#[from] std::io::Error),
    #[error("Agent process exited unexpectedly with code: {0:?}")]
    UnexpectedExit(Option<i32>),
    #[error("Agent binary not found at: {0}")]
    BinaryNotFound(String),
}

/// Manages an agent subprocess.
pub struct AgentProcess {
    child: Child,
    agent_id: String,
}

impl AgentProcess {
    /// Spawn an agent subprocess with the given CLI path and ACP command args.
    pub fn spawn(
        agent_id: &str,
        cli_path: &str,
        acp_args: &[&str],
        working_dir: &str,
        env_vars: Vec<(String, String)>,
    ) -> Result<Self, ProcessError> {
        // Verify binary exists on disk or in PATH
        if !std::path::Path::new(cli_path).exists() && which::which(cli_path).is_err() {
            return Err(ProcessError::BinaryNotFound(cli_path.to_string()));
        }

        let mut cmd = Command::new(cli_path);
        cmd.args(acp_args)
            .current_dir(working_dir)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .kill_on_drop(true);

        for (key, value) in env_vars {
            cmd.env(key, value);
        }

        let child = cmd.spawn()?;
        info!(
            "Spawned agent process '{}' with PID {:?}",
            agent_id,
            child.id()
        );

        Ok(Self {
            child,
            agent_id: agent_id.to_string(),
        })
    }

    /// Take ownership of stdin (for writing to agent).
    pub fn take_stdin(&mut self) -> Option<tokio::process::ChildStdin> {
        self.child.stdin.take()
    }

    /// Take ownership of stdout (for reading from agent).
    pub fn take_stdout(&mut self) -> Option<tokio::process::ChildStdout> {
        self.child.stdout.take()
    }

    /// Take ownership of stderr (for logging).
    pub fn take_stderr(&mut self) -> Option<tokio::process::ChildStderr> {
        self.child.stderr.take()
    }

    /// Kill the agent process.
    pub async fn kill(&mut self) -> Result<(), ProcessError> {
        info!("Killing agent process '{}'", self.agent_id);
        self.child.kill().await.map_err(ProcessError::SpawnFailed)
    }

    /// Wait for the process to exit.
    pub async fn wait(&mut self) -> Result<std::process::ExitStatus, ProcessError> {
        self.child.wait().await.map_err(ProcessError::SpawnFailed)
    }

    /// Check if process is still running without blocking.
    pub fn try_wait(&mut self) -> Result<Option<std::process::ExitStatus>, ProcessError> {
        self.child.try_wait().map_err(ProcessError::SpawnFailed)
    }

    pub fn agent_id(&self) -> &str {
        &self.agent_id
    }
}

impl Drop for AgentProcess {
    fn drop(&mut self) {
        // Try to kill on drop if still running.
        // `kill_on_drop(true)` on the Command already handles this, but
        // this is a safety net if the child was moved out.
        if let Ok(None) = self.child.try_wait() {
            let _ = self.child.start_kill();
        }
    }
}
