use serde::{Deserialize, Serialize};
use std::collections::HashMap;

use super::parser::RawUsageRecord;

/// Aggregated usage for a specific day + agent + model combo
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DailyAggregate {
    pub date: String,
    pub agent_id: String,
    pub model: String,
    pub total_input: i64,
    pub total_output: i64,
    pub total_cache_read: i64,
    pub total_cache_write: i64,
    pub request_count: i64,
}

/// Aggregate raw records by date + agent + model
pub fn aggregate_by_day(records: &[RawUsageRecord]) -> Vec<DailyAggregate> {
    let mut aggregates: HashMap<(String, String, String), DailyAggregate> = HashMap::new();

    for record in records {
        let date = record
            .timestamp
            .as_deref()
            .and_then(|ts| ts.get(..10)) // Extract YYYY-MM-DD
            .unwrap_or("unknown")
            .to_string();
        let agent = record.source_agent.clone();
        let model = record
            .model
            .clone()
            .unwrap_or_else(|| "unknown".to_string());
        let key = (date.clone(), agent.clone(), model.clone());

        let agg = aggregates.entry(key).or_insert_with(|| DailyAggregate {
            date: date.clone(),
            agent_id: agent,
            model,
            total_input: 0,
            total_output: 0,
            total_cache_read: 0,
            total_cache_write: 0,
            request_count: 0,
        });

        agg.total_input += record.input_tokens.unwrap_or(0);
        agg.total_output += record.output_tokens.unwrap_or(0);
        agg.total_cache_read += record.cache_read_tokens.unwrap_or(0);
        agg.total_cache_write += record.cache_write_tokens.unwrap_or(0);
        agg.request_count += 1;
    }

    let mut result: Vec<DailyAggregate> = aggregates.into_values().collect();
    result.sort_by(|a, b| a.date.cmp(&b.date).then(a.agent_id.cmp(&b.agent_id)));
    result
}

/// Deduplicate records by message_id (keep first occurrence)
pub fn deduplicate(records: Vec<RawUsageRecord>) -> Vec<RawUsageRecord> {
    let mut seen = std::collections::HashSet::new();
    let mut unique = Vec::new();

    for record in records {
        let key = record.message_id.clone().unwrap_or_else(|| {
            // Generate a synthetic key from content for records without message_id
            format!(
                "{}:{}:{}:{}",
                record.source_agent,
                record.timestamp.as_deref().unwrap_or(""),
                record.model.as_deref().unwrap_or(""),
                record.input_tokens.unwrap_or(0)
            )
        });

        if seen.insert(key) {
            unique.push(record);
        }
    }

    unique
}
