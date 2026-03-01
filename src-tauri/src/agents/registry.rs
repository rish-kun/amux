use log::info;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::Mutex;

use super::detection::{self, DetectionResult};
use super::harness::{self, AgentHarness};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RegisteredAgent {
    pub harness: AgentHarness,
    pub binary_path: Option<String>,
    pub version: Option<String>,
    pub is_available: bool,
    pub is_manually_added: bool,
}

pub struct AgentRegistry {
    agents: Mutex<HashMap<String, RegisteredAgent>>,
}

impl AgentRegistry {
    pub fn new() -> Self {
        Self {
            agents: Mutex::new(HashMap::new()),
        }
    }

    pub fn initialize(&self) {
        let known = harness::known_agents();
        let detected = detection::detect_all_agents(&known);
        let detection_map: HashMap<String, DetectionResult> = detected
            .into_iter()
            .map(|d| (d.agent_id.clone(), d))
            .collect();

        let mut agents = self.agents.lock().unwrap();
        for harness in known {
            let detection = detection_map.get(&harness.id);
            let registered = RegisteredAgent {
                binary_path: detection.map(|d| d.binary_path.to_string_lossy().to_string()),
                version: detection.and_then(|d| d.version.clone()),
                is_available: detection.map(|d| d.is_available).unwrap_or(false),
                is_manually_added: false,
                harness,
            };
            info!(
                "Registered agent '{}': available={}, version={:?}",
                registered.harness.id, registered.is_available, registered.version
            );
            agents.insert(registered.harness.id.clone(), registered);
        }
    }

    pub fn rescan(&self) {
        let agents_lock = self.agents.lock().unwrap();
        let harnesses: Vec<AgentHarness> =
            agents_lock.values().map(|a| a.harness.clone()).collect();
        drop(agents_lock);

        let detected = detection::detect_all_agents(&harnesses);
        let detection_map: HashMap<String, DetectionResult> = detected
            .into_iter()
            .map(|d| (d.agent_id.clone(), d))
            .collect();

        let mut agents = self.agents.lock().unwrap();
        for (id, agent) in agents.iter_mut() {
            if let Some(detection) = detection_map.get(id) {
                agent.binary_path = Some(detection.binary_path.to_string_lossy().to_string());
                agent.version = detection.version.clone();
                agent.is_available = detection.is_available;
            } else if !agent.is_manually_added {
                agent.is_available = false;
            }
        }
    }

    pub fn add_manual_agent(&self, harness: AgentHarness, binary_path: String) {
        let mut agents = self.agents.lock().unwrap();
        agents.insert(
            harness.id.clone(),
            RegisteredAgent {
                binary_path: Some(binary_path),
                version: None,
                is_available: true,
                is_manually_added: true,
                harness,
            },
        );
    }

    pub fn remove_agent(&self, id: &str) -> Option<RegisteredAgent> {
        let mut agents = self.agents.lock().unwrap();
        agents.remove(id)
    }

    pub fn get_agent(&self, id: &str) -> Option<RegisteredAgent> {
        let agents = self.agents.lock().unwrap();
        agents.get(id).cloned()
    }

    pub fn list_agents(&self) -> Vec<RegisteredAgent> {
        let agents = self.agents.lock().unwrap();
        agents.values().cloned().collect()
    }

    pub fn available_agents(&self) -> Vec<RegisteredAgent> {
        let agents = self.agents.lock().unwrap();
        agents
            .values()
            .filter(|a| a.is_available)
            .cloned()
            .collect()
    }

    pub fn get_cli_path(&self, id: &str) -> Option<String> {
        let agents = self.agents.lock().unwrap();
        agents.get(id).and_then(|a| {
            a.binary_path.clone().or_else(|| {
                which::which(&a.harness.binary_name)
                    .ok()
                    .map(|p| p.to_string_lossy().to_string())
            })
        })
    }

    pub fn get_acp_args(&self, id: &str) -> Option<Vec<String>> {
        let agents = self.agents.lock().unwrap();
        agents.get(id).map(|a| a.harness.acp_args.clone())
    }
}
