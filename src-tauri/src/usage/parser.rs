use glob::glob;
use log::{debug, error, info, warn};
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum ParseError {
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Glob pattern error: {0}")]
    GlobPattern(#[from] glob::PatternError),
    #[error("JSON parse error: {0}")]
    Json(#[from] serde_json::Error),
}

pub type ParseResult<T> = Result<T, ParseError>;

/// Raw usage record parsed from a log file
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RawUsageRecord {
    pub message_id: Option<String>,
    pub model: Option<String>,
    pub input_tokens: Option<i64>,
    pub output_tokens: Option<i64>,
    pub cache_read_tokens: Option<i64>,
    pub cache_write_tokens: Option<i64>,
    pub timestamp: Option<String>,
    /// Which agent's logs this came from
    #[serde(skip)]
    pub source_agent: String,
    /// The file this was parsed from
    #[serde(skip)]
    pub source_file: String,
}

/// A flexible JSONL line that we try to extract usage from
#[derive(Debug, Deserialize)]
struct LogLine {
    #[serde(rename = "type")]
    record_type: Option<String>,
    message_id: Option<String>,
    #[serde(alias = "messageId")]
    message_id_alt: Option<String>,
    model: Option<String>,
    input_tokens: Option<i64>,
    output_tokens: Option<i64>,
    cache_read_tokens: Option<i64>,
    cache_write_tokens: Option<i64>,
    #[serde(alias = "cache_creation_input_tokens")]
    cache_write_tokens_alt: Option<i64>,
    timestamp: Option<String>,
    // Claude Code specific
    usage: Option<UsageBlock>,
}

#[derive(Debug, Deserialize)]
struct UsageBlock {
    input_tokens: Option<i64>,
    output_tokens: Option<i64>,
    cache_read_input_tokens: Option<i64>,
    cache_creation_input_tokens: Option<i64>,
}

/// Find all Claude Code log files
pub fn find_claude_logs() -> Vec<PathBuf> {
    let home = match dirs::home_dir() {
        Some(h) => h,
        None => return vec![],
    };

    let pattern = home.join(".claude/projects/**/*.jsonl");
    match glob(&pattern.to_string_lossy()) {
        Ok(paths) => paths.filter_map(|p| p.ok()).collect(),
        Err(e) => {
            warn!("Failed to glob Claude logs: {}", e);
            vec![]
        }
    }
}

/// Find all Codex CLI log files
pub fn find_codex_logs() -> Vec<PathBuf> {
    let home = match dirs::home_dir() {
        Some(h) => h,
        None => return vec![],
    };

    let pattern = home.join(".codex/sessions/**/*.jsonl");
    match glob(&pattern.to_string_lossy()) {
        Ok(paths) => paths.filter_map(|p| p.ok()).collect(),
        Err(e) => {
            warn!("Failed to glob Codex logs: {}", e);
            vec![]
        }
    }
}

/// Parse a single JSONL log file and extract usage records
pub fn parse_log_file(path: &Path, source_agent: &str) -> ParseResult<Vec<RawUsageRecord>> {
    let file = File::open(path)?;
    let reader = BufReader::new(file);
    let mut records = Vec::new();

    for (line_num, line) in reader.lines().enumerate() {
        let line = match line {
            Ok(l) => l,
            Err(e) => {
                debug!("Failed to read line {} in {:?}: {}", line_num, path, e);
                continue;
            }
        };

        if line.trim().is_empty() {
            continue;
        }

        let log_line: LogLine = match serde_json::from_str(&line) {
            Ok(l) => l,
            Err(_) => continue, // Skip non-JSON lines
        };

        // Extract usage record if this line has token data
        if let Some(record) = extract_usage(&log_line, source_agent, path) {
            records.push(record);
        }
    }

    info!("Parsed {} usage records from {:?}", records.len(), path);
    Ok(records)
}

/// Try to extract a usage record from a parsed log line
fn extract_usage(line: &LogLine, source_agent: &str, path: &Path) -> Option<RawUsageRecord> {
    // Check if this is explicitly a usage record
    let is_usage = line.record_type.as_deref() == Some("usage");

    // Get token counts — either from top-level or nested usage block
    let (input, output, cache_read, cache_write) = if let Some(ref usage) = line.usage {
        (
            usage.input_tokens,
            usage.output_tokens,
            usage.cache_read_input_tokens,
            usage.cache_creation_input_tokens,
        )
    } else {
        (
            line.input_tokens,
            line.output_tokens,
            line.cache_read_tokens,
            line.cache_write_tokens.or(line.cache_write_tokens_alt),
        )
    };

    // Only include if we have at least some token data or it's marked as usage
    if !is_usage && input.is_none() && output.is_none() {
        return None;
    }

    let message_id = line
        .message_id
        .clone()
        .or_else(|| line.message_id_alt.clone());

    Some(RawUsageRecord {
        message_id,
        model: line.model.clone(),
        input_tokens: input,
        output_tokens: output,
        cache_read_tokens: cache_read,
        cache_write_tokens: cache_write,
        timestamp: line.timestamp.clone(),
        source_agent: source_agent.to_string(),
        source_file: path.to_string_lossy().to_string(),
    })
}

/// Parse all known log sources and return all usage records
pub fn parse_all_logs() -> Vec<RawUsageRecord> {
    let mut all_records = Vec::new();

    // Claude Code logs
    for path in find_claude_logs() {
        match parse_log_file(&path, "claude-code") {
            Ok(records) => all_records.extend(records),
            Err(e) => warn!("Failed to parse {:?}: {}", path, e),
        }
    }

    // Codex CLI logs
    for path in find_codex_logs() {
        match parse_log_file(&path, "codex-cli") {
            Ok(records) => all_records.extend(records),
            Err(e) => warn!("Failed to parse {:?}: {}", path, e),
        }
    }

    info!("Total usage records parsed: {}", all_records.len());
    all_records
}
