use super::{Database, DbError, DbResult};
use crate::models::{CreatePermissionRequest, PermissionRequest};
use uuid::Uuid;

fn row_to_permission(row: &rusqlite::Row<'_>) -> rusqlite::Result<PermissionRequest> {
    Ok(PermissionRequest {
        id: row.get(0)?,
        session_id: row.get(1)?,
        message_id: row.get(2)?,
        tool_name: row.get(3)?,
        tool_kind: row.get(4)?,
        description: row.get(5)?,
        status: row.get(6)?,
        auto_approve: row.get::<_, i32>(7)? != 0,
        responded_at: row.get(8)?,
        created_at: row.get(9)?,
    })
}

const PERMISSION_COLUMNS: &str =
    "id, session_id, message_id, tool_name, tool_kind, description, status, auto_approve, responded_at, created_at";

impl Database {
    pub fn create_permission(&self, input: CreatePermissionRequest) -> DbResult<PermissionRequest> {
        let conn = self.conn.lock().unwrap();
        let id = Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO permission_requests (id, session_id, message_id, tool_name, tool_kind, description)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            rusqlite::params![
                id,
                input.session_id,
                input.message_id,
                input.tool_name,
                input.tool_kind,
                input.description,
            ],
        )?;
        drop(conn);
        self.get_permission(&id)
    }

    pub fn get_permission(&self, id: &str) -> DbResult<PermissionRequest> {
        let conn = self.conn.lock().unwrap();
        let sql = format!("SELECT {PERMISSION_COLUMNS} FROM permission_requests WHERE id = ?1");
        conn.query_row(&sql, rusqlite::params![id], row_to_permission)
            .map_err(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => {
                    DbError::NotFound(format!("Permission request '{id}' not found"))
                }
                other => DbError::Rusqlite(other),
            })
    }

    pub fn get_pending_permissions(&self, session_id: &str) -> DbResult<Vec<PermissionRequest>> {
        let conn = self.conn.lock().unwrap();
        let sql = format!(
            "SELECT {PERMISSION_COLUMNS} FROM permission_requests WHERE session_id = ?1 AND status = 'pending' ORDER BY created_at ASC"
        );
        let mut stmt = conn.prepare(&sql)?;
        let perms = stmt
            .query_map(rusqlite::params![session_id], row_to_permission)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(perms)
    }

    pub fn respond_to_permission(&self, id: &str, status: &str) -> DbResult<PermissionRequest> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE permission_requests SET status = ?1, responded_at = datetime('now') WHERE id = ?2",
            rusqlite::params![status, id],
        )?;
        drop(conn);
        self.get_permission(id)
    }

    pub fn list_permissions_for_session(
        &self,
        session_id: &str,
    ) -> DbResult<Vec<PermissionRequest>> {
        let conn = self.conn.lock().unwrap();
        let sql = format!(
            "SELECT {PERMISSION_COLUMNS} FROM permission_requests WHERE session_id = ?1 ORDER BY created_at ASC"
        );
        let mut stmt = conn.prepare(&sql)?;
        let perms = stmt
            .query_map(rusqlite::params![session_id], row_to_permission)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(perms)
    }
}
