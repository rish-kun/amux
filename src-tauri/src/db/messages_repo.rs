use super::{Database, DbError, DbResult};
use crate::models::{ChatMessage, CreateChatMessage};
use uuid::Uuid;

fn row_to_message(row: &rusqlite::Row<'_>) -> rusqlite::Result<ChatMessage> {
    Ok(ChatMessage {
        id: row.get(0)?,
        session_id: row.get(1)?,
        role: row.get(2)?,
        content: row.get(3)?,
        content_type: row.get(4)?,
        tool_call_id: row.get(5)?,
        tool_name: row.get(6)?,
        tool_kind: row.get(7)?,
        stop_reason: row.get(8)?,
        token_usage: row.get(9)?,
        model: row.get(10)?,
        created_at: row.get(11)?,
    })
}

const MESSAGE_COLUMNS: &str =
    "id, session_id, role, content, content_type, tool_call_id, tool_name, tool_kind, stop_reason, token_usage, model, created_at";

impl Database {
    pub fn create_message(&self, input: CreateChatMessage) -> DbResult<ChatMessage> {
        let conn = self.conn.lock().unwrap();
        let id = Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO chat_messages (id, session_id, role, content, content_type, tool_call_id, tool_name, tool_kind, stop_reason, token_usage, model)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            rusqlite::params![
                id,
                input.session_id,
                input.role,
                input.content,
                input.content_type,
                input.tool_call_id,
                input.tool_name,
                input.tool_kind,
                input.stop_reason,
                input.token_usage,
                input.model,
            ],
        )?;
        drop(conn);
        self.get_message(&id)
    }

    pub fn get_message(&self, id: &str) -> DbResult<ChatMessage> {
        let conn = self.conn.lock().unwrap();
        let sql = format!("SELECT {MESSAGE_COLUMNS} FROM chat_messages WHERE id = ?1");
        conn.query_row(&sql, rusqlite::params![id], row_to_message)
            .map_err(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => {
                    DbError::NotFound(format!("Message '{id}' not found"))
                }
                other => DbError::Rusqlite(other),
            })
    }

    pub fn list_messages_for_session(&self, session_id: &str) -> DbResult<Vec<ChatMessage>> {
        let conn = self.conn.lock().unwrap();
        let sql = format!(
            "SELECT {MESSAGE_COLUMNS} FROM chat_messages WHERE session_id = ?1 ORDER BY created_at ASC"
        );
        let mut stmt = conn.prepare(&sql)?;
        let messages = stmt
            .query_map(rusqlite::params![session_id], row_to_message)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(messages)
    }

    pub fn search_messages(&self, query: &str) -> DbResult<Vec<ChatMessage>> {
        let conn = self.conn.lock().unwrap();
        let sql = format!(
            "SELECT {MESSAGE_COLUMNS} FROM chat_messages WHERE content LIKE ?1 ORDER BY created_at DESC LIMIT 100"
        );
        let pattern = format!("%{query}%");
        let mut stmt = conn.prepare(&sql)?;
        let messages = stmt
            .query_map(rusqlite::params![pattern], row_to_message)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(messages)
    }

    pub fn delete_message(&self, id: &str) -> DbResult<()> {
        let conn = self.conn.lock().unwrap();
        let affected = conn.execute(
            "DELETE FROM chat_messages WHERE id = ?1",
            rusqlite::params![id],
        )?;
        if affected == 0 {
            return Err(DbError::NotFound(format!("Message '{id}' not found")));
        }
        Ok(())
    }
}
