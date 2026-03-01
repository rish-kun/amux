use super::{Database, DbError, DbResult};
use crate::models::{DailyUsage, UsageRecord};
use uuid::Uuid;

fn row_to_usage_record(row: &rusqlite::Row<'_>) -> rusqlite::Result<UsageRecord> {
    Ok(UsageRecord {
        id: row.get(0)?,
        message_id: row.get(1)?,
        session_id: row.get(2)?,
        agent_id: row.get(3)?,
        provider_id: row.get(4)?,
        model: row.get(5)?,
        input_tokens: row.get(6)?,
        output_tokens: row.get(7)?,
        cache_read_tokens: row.get(8)?,
        cache_write_tokens: row.get(9)?,
        estimated_cost: row.get(10)?,
        timestamp: row.get(11)?,
        source: row.get(12)?,
        created_at: row.get(13)?,
    })
}

fn row_to_daily_usage(row: &rusqlite::Row<'_>) -> rusqlite::Result<DailyUsage> {
    Ok(DailyUsage {
        id: row.get(0)?,
        date: row.get(1)?,
        agent_id: row.get(2)?,
        provider_id: row.get(3)?,
        model: row.get(4)?,
        total_input: row.get(5)?,
        total_output: row.get(6)?,
        total_cache_read: row.get(7)?,
        total_cache_write: row.get(8)?,
        total_cost: row.get(9)?,
        request_count: row.get(10)?,
    })
}

const USAGE_COLUMNS: &str =
    "id, message_id, session_id, agent_id, provider_id, model, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, estimated_cost, timestamp, source, created_at";

const DAILY_COLUMNS: &str =
    "id, date, agent_id, provider_id, model, total_input, total_output, total_cache_read, total_cache_write, total_cost, request_count";

impl Database {
    /// Insert a usage record. Uses ON CONFLICT on message_id to deduplicate.
    pub fn insert_usage_record(&self, record: &UsageRecord) -> DbResult<UsageRecord> {
        let conn = self.conn.lock().unwrap();
        let id = if record.id.is_empty() {
            Uuid::new_v4().to_string()
        } else {
            record.id.clone()
        };
        conn.execute(
            "INSERT INTO usage_records (id, message_id, session_id, agent_id, provider_id, model, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, estimated_cost, timestamp, source)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
             ON CONFLICT(message_id) DO UPDATE SET
                input_tokens = excluded.input_tokens,
                output_tokens = excluded.output_tokens,
                cache_read_tokens = excluded.cache_read_tokens,
                cache_write_tokens = excluded.cache_write_tokens,
                estimated_cost = excluded.estimated_cost",
            rusqlite::params![
                id,
                record.message_id,
                record.session_id,
                record.agent_id,
                record.provider_id,
                record.model,
                record.input_tokens,
                record.output_tokens,
                record.cache_read_tokens,
                record.cache_write_tokens,
                record.estimated_cost,
                record.timestamp,
                record.source,
            ],
        )?;
        drop(conn);
        self.get_usage_record(&id)
    }

    pub fn get_usage_record(&self, id: &str) -> DbResult<UsageRecord> {
        let conn = self.conn.lock().unwrap();
        let sql = format!("SELECT {USAGE_COLUMNS} FROM usage_records WHERE id = ?1");
        conn.query_row(&sql, rusqlite::params![id], row_to_usage_record)
            .map_err(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => {
                    DbError::NotFound(format!("Usage record '{id}' not found"))
                }
                other => DbError::Rusqlite(other),
            })
    }

    /// Get usage records filtered by optional agent_id and date range.
    pub fn get_usage_records(
        &self,
        agent_id: Option<&str>,
        from_date: Option<&str>,
        to_date: Option<&str>,
    ) -> DbResult<Vec<UsageRecord>> {
        let conn = self.conn.lock().unwrap();
        let mut conditions = Vec::new();
        let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = Vec::new();

        if let Some(aid) = agent_id {
            conditions.push("agent_id = ?");
            params.push(Box::new(aid.to_string()));
        }
        if let Some(from) = from_date {
            conditions.push("timestamp >= ?");
            params.push(Box::new(from.to_string()));
        }
        if let Some(to) = to_date {
            conditions.push("timestamp <= ?");
            params.push(Box::new(to.to_string()));
        }

        let where_clause = if conditions.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", conditions.join(" AND "))
        };

        let sql = format!(
            "SELECT {USAGE_COLUMNS} FROM usage_records {where_clause} ORDER BY timestamp DESC"
        );
        let mut stmt = conn.prepare(&sql)?;
        let params_refs: Vec<&dyn rusqlite::types::ToSql> =
            params.iter().map(|p| p.as_ref()).collect();
        let records = stmt
            .query_map(params_refs.as_slice(), row_to_usage_record)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(records)
    }

    /// Get daily usage records for a date range.
    pub fn get_daily_usage(
        &self,
        from_date: Option<&str>,
        to_date: Option<&str>,
    ) -> DbResult<Vec<DailyUsage>> {
        let conn = self.conn.lock().unwrap();
        let mut conditions = Vec::new();
        let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = Vec::new();

        if let Some(from) = from_date {
            conditions.push("date >= ?");
            params.push(Box::new(from.to_string()));
        }
        if let Some(to) = to_date {
            conditions.push("date <= ?");
            params.push(Box::new(to.to_string()));
        }

        let where_clause = if conditions.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", conditions.join(" AND "))
        };

        let sql =
            format!("SELECT {DAILY_COLUMNS} FROM daily_usage {where_clause} ORDER BY date DESC");
        let mut stmt = conn.prepare(&sql)?;
        let params_refs: Vec<&dyn rusqlite::types::ToSql> =
            params.iter().map(|p| p.as_ref()).collect();
        let records = stmt
            .query_map(params_refs.as_slice(), row_to_daily_usage)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(records)
    }

    /// Aggregate usage_records for a given date into daily_usage.
    /// Groups by (date, agent_id, provider_id, model) and upserts into daily_usage.
    pub fn aggregate_daily_usage(&self, date: &str) -> DbResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO daily_usage (id, date, agent_id, provider_id, model, total_input, total_output, total_cache_read, total_cache_write, total_cost, request_count)
             SELECT
                 lower(hex(randomblob(16))),
                 DATE(timestamp) as d,
                 agent_id,
                 provider_id,
                 model,
                 SUM(input_tokens),
                 SUM(output_tokens),
                 SUM(cache_read_tokens),
                 SUM(cache_write_tokens),
                 SUM(COALESCE(estimated_cost, 0)),
                 COUNT(*)
             FROM usage_records
             WHERE DATE(timestamp) = ?1
             GROUP BY d, agent_id, provider_id, model
             ON CONFLICT(date, agent_id, provider_id, model) DO UPDATE SET
                 total_input = excluded.total_input,
                 total_output = excluded.total_output,
                 total_cache_read = excluded.total_cache_read,
                 total_cache_write = excluded.total_cache_write,
                 total_cost = excluded.total_cost,
                 request_count = excluded.request_count",
            rusqlite::params![date],
        )?;
        Ok(())
    }
}
