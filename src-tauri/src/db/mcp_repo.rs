use super::{Database, DbError, DbResult};
use crate::models::{CreateMcpServer, McpServer};
use uuid::Uuid;

fn row_to_mcp_server(row: &rusqlite::Row<'_>) -> rusqlite::Result<McpServer> {
    Ok(McpServer {
        id: row.get(0)?,
        name: row.get(1)?,
        agent_id: row.get(2)?,
        transport: row.get(3)?,
        command: row.get(4)?,
        args: row.get(5)?,
        env: row.get(6)?,
        url: row.get(7)?,
        is_enabled: row.get::<_, i32>(8)? != 0,
        created_at: row.get(9)?,
        updated_at: row.get(10)?,
    })
}

const MCP_COLUMNS: &str =
    "id, name, agent_id, transport, command, args, env, url, is_enabled, created_at, updated_at";

impl Database {
    pub fn create_mcp_server(&self, input: CreateMcpServer) -> DbResult<McpServer> {
        let conn = self.conn.lock().unwrap();
        let id = Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO mcp_servers (id, name, agent_id, transport, command, args, env, url)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            rusqlite::params![
                id,
                input.name,
                input.agent_id,
                input.transport,
                input.command,
                input.args,
                input.env,
                input.url,
            ],
        )?;
        drop(conn);
        self.get_mcp_server(&id)
    }

    pub fn get_mcp_server(&self, id: &str) -> DbResult<McpServer> {
        let conn = self.conn.lock().unwrap();
        let sql = format!("SELECT {MCP_COLUMNS} FROM mcp_servers WHERE id = ?1");
        conn.query_row(&sql, rusqlite::params![id], row_to_mcp_server)
            .map_err(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => {
                    DbError::NotFound(format!("MCP server '{id}' not found"))
                }
                other => DbError::Rusqlite(other),
            })
    }

    pub fn list_mcp_servers(&self, agent_id: Option<&str>) -> DbResult<Vec<McpServer>> {
        let conn = self.conn.lock().unwrap();
        let (sql, params): (String, Vec<Box<dyn rusqlite::types::ToSql>>) = match agent_id {
            Some(aid) => (
                format!("SELECT {MCP_COLUMNS} FROM mcp_servers WHERE agent_id = ?1 ORDER BY name"),
                vec![Box::new(aid.to_string())],
            ),
            None => (
                format!("SELECT {MCP_COLUMNS} FROM mcp_servers ORDER BY name"),
                vec![],
            ),
        };
        let mut stmt = conn.prepare(&sql)?;
        let params_refs: Vec<&dyn rusqlite::types::ToSql> =
            params.iter().map(|p| p.as_ref()).collect();
        let servers = stmt
            .query_map(params_refs.as_slice(), row_to_mcp_server)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(servers)
    }

    pub fn update_mcp_server_enabled(&self, id: &str, enabled: bool) -> DbResult<McpServer> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE mcp_servers SET is_enabled = ?1, updated_at = datetime('now') WHERE id = ?2",
            rusqlite::params![enabled as i32, id],
        )?;
        drop(conn);
        self.get_mcp_server(id)
    }

    pub fn delete_mcp_server(&self, id: &str) -> DbResult<()> {
        let conn = self.conn.lock().unwrap();
        let affected = conn.execute(
            "DELETE FROM mcp_servers WHERE id = ?1",
            rusqlite::params![id],
        )?;
        if affected == 0 {
            return Err(DbError::NotFound(format!("MCP server '{id}' not found")));
        }
        Ok(())
    }
}
