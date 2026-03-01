use super::{Database, DbError, DbResult};
use crate::models::{Agent, CreateAgent, UpdateAgent};

fn row_to_agent(row: &rusqlite::Row<'_>) -> rusqlite::Result<Agent> {
    Ok(Agent {
        id: row.get(0)?,
        display_name: row.get(1)?,
        cli_path: row.get(2)?,
        acp_command: row.get(3)?,
        config_path: row.get(4)?,
        config_format: row.get(5)?,
        is_available: row.get::<_, i32>(6)? != 0,
        version: row.get(7)?,
        created_at: row.get(8)?,
        updated_at: row.get(9)?,
    })
}

const AGENT_COLUMNS: &str =
    "id, display_name, cli_path, acp_command, config_path, config_format, is_available, version, created_at, updated_at";

impl Database {
    pub fn create_agent(&self, input: CreateAgent) -> DbResult<Agent> {
        let conn = self.conn.lock().unwrap();
        let id = input.id.clone();
        conn.execute(
            "INSERT INTO agents (id, display_name, cli_path, acp_command, config_path, config_format)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            rusqlite::params![
                id,
                input.display_name,
                input.cli_path,
                input.acp_command,
                input.config_path,
                input.config_format,
            ],
        )?;
        drop(conn);
        self.get_agent(&id)
    }

    pub fn get_agent(&self, id: &str) -> DbResult<Agent> {
        let conn = self.conn.lock().unwrap();
        let sql = format!("SELECT {AGENT_COLUMNS} FROM agents WHERE id = ?1");
        conn.query_row(&sql, rusqlite::params![id], row_to_agent)
            .map_err(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => {
                    DbError::NotFound(format!("Agent '{id}' not found"))
                }
                other => DbError::Rusqlite(other),
            })
    }

    pub fn list_agents(&self) -> DbResult<Vec<Agent>> {
        let conn = self.conn.lock().unwrap();
        let sql = format!("SELECT {AGENT_COLUMNS} FROM agents ORDER BY display_name");
        let mut stmt = conn.prepare(&sql)?;
        let agents = stmt
            .query_map([], row_to_agent)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(agents)
    }

    pub fn update_agent(&self, id: &str, input: UpdateAgent) -> DbResult<Agent> {
        let conn = self.conn.lock().unwrap();
        let mut updates = Vec::new();
        let mut params: Vec<Box<dyn rusqlite::types::ToSql>> = Vec::new();

        if let Some(ref v) = input.display_name {
            updates.push("display_name = ?");
            params.push(Box::new(v.clone()));
        }
        if let Some(ref v) = input.cli_path {
            updates.push("cli_path = ?");
            params.push(Box::new(v.clone()));
        }
        if let Some(ref v) = input.acp_command {
            updates.push("acp_command = ?");
            params.push(Box::new(v.clone()));
        }
        if let Some(ref v) = input.config_path {
            updates.push("config_path = ?");
            params.push(Box::new(v.clone()));
        }
        if let Some(ref v) = input.config_format {
            updates.push("config_format = ?");
            params.push(Box::new(v.clone()));
        }
        if let Some(v) = input.is_available {
            updates.push("is_available = ?");
            params.push(Box::new(v as i32));
        }
        if let Some(ref v) = input.version {
            updates.push("version = ?");
            params.push(Box::new(v.clone()));
        }

        if updates.is_empty() {
            drop(conn);
            return self.get_agent(id);
        }

        updates.push("updated_at = datetime('now')");
        params.push(Box::new(id.to_string()));

        let sql = format!("UPDATE agents SET {} WHERE id = ?", updates.join(", "));
        let params_refs: Vec<&dyn rusqlite::types::ToSql> =
            params.iter().map(|p| p.as_ref()).collect();
        conn.execute(&sql, params_refs.as_slice())?;
        drop(conn);
        self.get_agent(id)
    }

    pub fn delete_agent(&self, id: &str) -> DbResult<()> {
        let conn = self.conn.lock().unwrap();
        let affected = conn.execute("DELETE FROM agents WHERE id = ?1", rusqlite::params![id])?;
        if affected == 0 {
            return Err(DbError::NotFound(format!("Agent '{id}' not found")));
        }
        Ok(())
    }
}
