use serde::{Deserialize, Serialize};
use tauri::State;
use uuid::Uuid;

use crate::db::Database;
use crate::models::{DailyUsage, UsageRecord};
use crate::usage::{aggregator, parser};

use super::CommandError;

// ─── Import Result ──────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ImportResult {
    pub imported: usize,
    pub total_parsed: usize,
    pub sources: Vec<String>,
}

// ─── Usage Summary Types ────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentUsageSummary {
    pub agent_id: String,
    pub total_tokens: i64,
    pub total_cost: f64,
    pub request_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelUsageSummary {
    pub model: String,
    pub total_tokens: i64,
    pub total_cost: f64,
    pub request_count: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UsageSummary {
    pub total_input_tokens: i64,
    pub total_output_tokens: i64,
    pub total_cache_read: i64,
    pub total_cache_write: i64,
    pub total_cost: f64,
    pub total_requests: i64,
    pub by_agent: Vec<AgentUsageSummary>,
    pub by_model: Vec<ModelUsageSummary>,
}

// ─── Error Conversion ───────────────────────────────────────────────────────

impl From<parser::ParseError> for CommandError {
    fn from(e: parser::ParseError) -> Self {
        Self {
            message: e.to_string(),
            code: "PARSE_ERROR".to_string(),
        }
    }
}

// ─── Commands ───────────────────────────────────────────────────────────────

#[tauri::command]
pub fn get_usage_records(
    db: State<'_, Database>,
    agent_id: Option<String>,
    from_date: Option<String>,
    to_date: Option<String>,
) -> Result<Vec<UsageRecord>, CommandError> {
    Ok(db.get_usage_records(
        agent_id.as_deref(),
        from_date.as_deref(),
        to_date.as_deref(),
    )?)
}

#[tauri::command]
pub fn get_daily_usage(
    db: State<'_, Database>,
    from_date: Option<String>,
    to_date: Option<String>,
) -> Result<Vec<DailyUsage>, CommandError> {
    Ok(db.get_daily_usage(from_date.as_deref(), to_date.as_deref())?)
}

#[tauri::command]
pub fn import_usage_logs(db: State<'_, Database>) -> Result<ImportResult, CommandError> {
    let raw_records = parser::parse_all_logs();
    let total_parsed = raw_records.len();

    let deduped = aggregator::deduplicate(raw_records);

    // Collect unique source files
    let mut sources: Vec<String> = deduped
        .iter()
        .map(|r| r.source_file.clone())
        .collect::<std::collections::HashSet<_>>()
        .into_iter()
        .collect();
    sources.sort();

    let now = chrono::Utc::now().to_rfc3339();
    let mut imported = 0;

    for raw in &deduped {
        let record = UsageRecord {
            id: Uuid::new_v4().to_string(),
            message_id: raw.message_id.clone(),
            session_id: None,
            agent_id: Some(raw.source_agent.clone()),
            provider_id: None,
            model: raw.model.clone().unwrap_or_else(|| "unknown".to_string()),
            input_tokens: raw.input_tokens.unwrap_or(0),
            output_tokens: raw.output_tokens.unwrap_or(0),
            cache_read_tokens: raw.cache_read_tokens.unwrap_or(0),
            cache_write_tokens: raw.cache_write_tokens.unwrap_or(0),
            estimated_cost: None,
            timestamp: raw.timestamp.clone().unwrap_or_else(|| now.clone()),
            source: Some("log_import".to_string()),
            created_at: Some(now.clone()),
        };

        db.insert_usage_record(&record)?;
        imported += 1;
    }

    Ok(ImportResult {
        imported,
        total_parsed,
        sources,
    })
}

#[tauri::command]
pub fn aggregate_daily(db: State<'_, Database>, date: String) -> Result<(), CommandError> {
    Ok(db.aggregate_daily_usage(&date)?)
}

#[tauri::command]
pub fn get_usage_summary(
    db: State<'_, Database>,
    from_date: Option<String>,
    to_date: Option<String>,
) -> Result<UsageSummary, CommandError> {
    let daily = db.get_daily_usage(from_date.as_deref(), to_date.as_deref())?;

    let mut total_input_tokens: i64 = 0;
    let mut total_output_tokens: i64 = 0;
    let mut total_cache_read: i64 = 0;
    let mut total_cache_write: i64 = 0;
    let mut total_cost: f64 = 0.0;
    let mut total_requests: i64 = 0;

    let mut agent_map: std::collections::HashMap<String, AgentUsageSummary> =
        std::collections::HashMap::new();
    let mut model_map: std::collections::HashMap<String, ModelUsageSummary> =
        std::collections::HashMap::new();

    for row in &daily {
        total_input_tokens += row.total_input;
        total_output_tokens += row.total_output;
        total_cache_read += row.total_cache_read;
        total_cache_write += row.total_cache_write;
        total_cost += row.total_cost;
        total_requests += row.request_count;

        let row_tokens = row.total_input + row.total_output;

        // Aggregate by agent
        let agent_id = row
            .agent_id
            .clone()
            .unwrap_or_else(|| "unknown".to_string());
        let agent_entry = agent_map
            .entry(agent_id.clone())
            .or_insert_with(|| AgentUsageSummary {
                agent_id,
                total_tokens: 0,
                total_cost: 0.0,
                request_count: 0,
            });
        agent_entry.total_tokens += row_tokens;
        agent_entry.total_cost += row.total_cost;
        agent_entry.request_count += row.request_count;

        // Aggregate by model
        let model = row.model.clone();
        let model_entry = model_map
            .entry(model.clone())
            .or_insert_with(|| ModelUsageSummary {
                model,
                total_tokens: 0,
                total_cost: 0.0,
                request_count: 0,
            });
        model_entry.total_tokens += row_tokens;
        model_entry.total_cost += row.total_cost;
        model_entry.request_count += row.request_count;
    }

    let mut by_agent: Vec<AgentUsageSummary> = agent_map.into_values().collect();
    by_agent.sort_by(|a, b| b.total_tokens.cmp(&a.total_tokens));

    let mut by_model: Vec<ModelUsageSummary> = model_map.into_values().collect();
    by_model.sort_by(|a, b| b.total_tokens.cmp(&a.total_tokens));

    Ok(UsageSummary {
        total_input_tokens,
        total_output_tokens,
        total_cache_read,
        total_cache_write,
        total_cost,
        total_requests,
        by_agent,
        by_model,
    })
}

#[tauri::command]
pub fn export_usage_csv(
    db: State<'_, Database>,
    from_date: Option<String>,
    to_date: Option<String>,
) -> Result<String, CommandError> {
    let records = db.get_usage_records(None, from_date.as_deref(), to_date.as_deref())?;

    let mut csv = String::from(
        "date,agent,model,input_tokens,output_tokens,cache_read,cache_write,cost,requests\n",
    );

    for r in &records {
        let date = r.timestamp.get(..10).unwrap_or(&r.timestamp);
        let agent = r.agent_id.as_deref().unwrap_or("");
        let cost = r.estimated_cost.unwrap_or(0.0);

        csv.push_str(&format!(
            "{},{},{},{},{},{},{},{:.6},1\n",
            date,
            agent,
            r.model,
            r.input_tokens,
            r.output_tokens,
            r.cache_read_tokens,
            r.cache_write_tokens,
            cost,
        ));
    }

    Ok(csv)
}
