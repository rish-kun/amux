use super::{Database, DbError, DbResult};
use crate::models::{ChatSession, CreateChatSession};
use uuid::Uuid;

fn row_to_session(row: &rusqlite::Row<'_>) -> rusqlite::Result<ChatSession> {
    Ok(ChatSession {
        id: row.get(0)?,
        project_id: row.get(1)?,
        agent_id: row.get(2)?,
        title: row.get(3)?,
        acp_session_id: row.get(4)?,
        is_active: row.get::<_, i32>(5)? != 0,
        created_at: row.get(6)?,
        updated_at: row.get(7)?,
    })
}

const SESSION_COLUMNS: &str =
    "id, project_id, agent_id, title, acp_session_id, is_active, created_at, updated_at";

impl Database {
    pub fn create_session(&self, input: CreateChatSession) -> DbResult<ChatSession> {
        let conn = self.conn.lock().unwrap();
        let id = Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO chat_sessions (id, project_id, agent_id, title) VALUES (?1, ?2, ?3, ?4)",
            rusqlite::params![id, input.project_id, input.agent_id, input.title],
        )?;
        drop(conn);
        self.get_session(&id)
    }

    pub fn get_session(&self, id: &str) -> DbResult<ChatSession> {
        let conn = self.conn.lock().unwrap();
        let sql = format!("SELECT {SESSION_COLUMNS} FROM chat_sessions WHERE id = ?1");
        conn.query_row(&sql, rusqlite::params![id], row_to_session)
            .map_err(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => {
                    DbError::NotFound(format!("Session '{id}' not found"))
                }
                other => DbError::Rusqlite(other),
            })
    }

    pub fn list_sessions_for_project(&self, project_id: &str) -> DbResult<Vec<ChatSession>> {
        let conn = self.conn.lock().unwrap();
        let sql = format!(
            "SELECT {SESSION_COLUMNS} FROM chat_sessions WHERE project_id = ?1 ORDER BY updated_at DESC"
        );
        let mut stmt = conn.prepare(&sql)?;
        let sessions = stmt
            .query_map(rusqlite::params![project_id], row_to_session)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(sessions)
    }

    pub fn update_session_title(&self, id: &str, title: &str) -> DbResult<ChatSession> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE chat_sessions SET title = ?1, updated_at = datetime('now') WHERE id = ?2",
            rusqlite::params![title, id],
        )?;
        drop(conn);
        self.get_session(id)
    }

    pub fn set_acp_session_id(&self, id: &str, acp_session_id: &str) -> DbResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE chat_sessions SET acp_session_id = ?1, updated_at = datetime('now') WHERE id = ?2",
            rusqlite::params![acp_session_id, id],
        )?;
        Ok(())
    }

    pub fn close_session(&self, id: &str) -> DbResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE chat_sessions SET is_active = 0, updated_at = datetime('now') WHERE id = ?1",
            rusqlite::params![id],
        )?;
        Ok(())
    }

    pub fn update_session_agent(&self, id: &str, agent_id: &str) -> DbResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE chat_sessions SET agent_id = ?1, updated_at = datetime('now') WHERE id = ?2",
            rusqlite::params![agent_id, id],
        )?;
        Ok(())
    }

    pub fn delete_session(&self, id: &str) -> DbResult<()> {
        let conn = self.conn.lock().unwrap();
        let affected = conn.execute(
            "DELETE FROM chat_sessions WHERE id = ?1",
            rusqlite::params![id],
        )?;
        if affected == 0 {
            return Err(DbError::NotFound(format!("Session '{id}' not found")));
        }
        Ok(())
    }
}
