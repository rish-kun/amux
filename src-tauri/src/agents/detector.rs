use serde::Serialize;
use std::process::Command as StdCommand;

#[derive(Debug, Serialize)]
pub struct DetectedAgent {
    pub harness_name: String,
    pub display_name: String,
    pub binary_path: String,
    pub is_available: bool,
    pub icon_url: String,
    pub acp_args: Vec<String>,
    pub models_command: Option<Vec<String>>,
    pub supported_models: Vec<String>,
}

struct KnownAgent {
    harness_name: &'static str,
    display_name: &'static str,
    binary: &'static str,
    icon_url: &'static str,
    acp_args: &'static [&'static str],
    /// Command + args to list available models (stdout, one per line)
    models_command: Option<(&'static str, &'static [&'static str])>,
    fallback_models: &'static [&'static str],
}

const KNOWN_AGENTS: &[KnownAgent] = &[
    KnownAgent {
        harness_name: "claude-code",
        display_name: "Claude Code",
        binary: "claude",
        icon_url: "https://cdn.simpleicons.org/anthropic",
        acp_args: &[],
        models_command: None,
        fallback_models: &["claude-sonnet-4-6", "claude-opus-4-6", "claude-haiku-4-5"],
    },
    KnownAgent {
        harness_name: "codex-cli",
        display_name: "Codex CLI",
        binary: "codex",
        icon_url: "https://cdn.simpleicons.org/openai",
        acp_args: &["--acp"],
        models_command: None,
        fallback_models: &["gpt-4.1", "gpt-4.1-mini", "o3", "o4-mini"],
    },
    KnownAgent {
        harness_name: "aider",
        display_name: "Aider",
        binary: "aider",
        icon_url: "https://cdn.simpleicons.org/aider",
        acp_args: &["--acp"],
        models_command: Some(("aider", &["--list-models", "--no-check-update"])),
        fallback_models: &["claude-sonnet-4-6", "gpt-4.1", "deepseek-chat"],
    },
    KnownAgent {
        harness_name: "goose",
        display_name: "Goose",
        binary: "goose",
        icon_url: "https://cdn.simpleicons.org/goland",
        acp_args: &["--acp"],
        models_command: None,
        fallback_models: &["claude-sonnet-4-6", "gpt-4.1"],
    },
    KnownAgent {
        harness_name: "opencode",
        display_name: "OpenCode",
        binary: "opencode",
        icon_url: "https://cdn.simpleicons.org/opensourceinitiative",
        acp_args: &["acp"],
        models_command: Some(("opencode", &["models"])),
        fallback_models: &["claude-sonnet-4-6", "gpt-4.1"],
    },
];

#[tauri::command]
pub async fn detect_agents() -> Result<Vec<DetectedAgent>, String> {
    let mut agents = Vec::new();

    for known in KNOWN_AGENTS {
        let (is_available, binary_path) = match which::which(known.binary) {
            Ok(path) => (true, path.to_string_lossy().to_string()),
            Err(_) => (false, String::new()),
        };

        agents.push(DetectedAgent {
            harness_name: known.harness_name.to_string(),
            display_name: known.display_name.to_string(),
            binary_path,
            is_available,
            icon_url: known.icon_url.to_string(),
            acp_args: known.acp_args.iter().map(|s| s.to_string()).collect(),
            models_command: known.models_command.as_ref().map(|(cmd, args)| {
                let mut v = vec![cmd.to_string()];
                v.extend(args.iter().map(|s| s.to_string()));
                v
            }),
            supported_models: known
                .fallback_models
                .iter()
                .map(|s| s.to_string())
                .collect(),
        });
    }

    Ok(agents)
}

#[tauri::command]
pub async fn discover_agent_models(binary_path: String, args: Vec<String>) -> Result<Vec<String>, String> {
    let output = StdCommand::new(&binary_path)
        .args(&args)
        .output()
        .map_err(|e| format!("Failed to run {} {}: {}", binary_path, args.join(" "), e))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(format!("Command failed: {}", stderr));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let models: Vec<String> = stdout
        .lines()
        .map(|l| l.trim().to_string())
        .filter(|l| !l.is_empty())
        .collect();

    Ok(models)
}
