use super::{Database, DbError, DbResult};
use crate::models::ApiKey;
use uuid::Uuid;

fn row_to_api_key(row: &rusqlite::Row<'_>) -> rusqlite::Result<ApiKey> {
    Ok(ApiKey {
        id: row.get(0)?,
        provider: row.get(1)?,
        key_encrypted: row.get(2)?,
        is_valid: row.get::<_, i32>(3)? != 0,
        created_at: row.get(4)?,
        updated_at: row.get(5)?,
    })
}

const API_KEY_COLUMNS: &str = "id, provider, key_encrypted, is_valid, created_at, updated_at";

impl Database {
    /// Upsert an API key — inserts or replaces for the given provider.
    pub fn set_api_key(&self, provider: &str, key_encrypted: &str) -> DbResult<ApiKey> {
        let conn = self.conn.lock().unwrap();
        let id = Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO api_keys (id, provider, key_encrypted)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(provider) DO UPDATE SET key_encrypted = excluded.key_encrypted, is_valid = 1, updated_at = datetime('now')",
            rusqlite::params![id, provider, key_encrypted],
        )?;
        drop(conn);
        self.get_api_key(provider)
    }

    pub fn get_api_key(&self, provider: &str) -> DbResult<ApiKey> {
        let conn = self.conn.lock().unwrap();
        let sql = format!("SELECT {API_KEY_COLUMNS} FROM api_keys WHERE provider = ?1");
        conn.query_row(&sql, rusqlite::params![provider], row_to_api_key)
            .map_err(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => {
                    DbError::NotFound(format!("API key for provider '{provider}' not found"))
                }
                other => DbError::Rusqlite(other),
            })
    }

    pub fn list_api_keys(&self) -> DbResult<Vec<ApiKey>> {
        let conn = self.conn.lock().unwrap();
        let sql = format!("SELECT {API_KEY_COLUMNS} FROM api_keys ORDER BY provider");
        let mut stmt = conn.prepare(&sql)?;
        let keys = stmt
            .query_map([], row_to_api_key)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(keys)
    }

    pub fn delete_api_key(&self, provider: &str) -> DbResult<()> {
        let conn = self.conn.lock().unwrap();
        let affected = conn.execute(
            "DELETE FROM api_keys WHERE provider = ?1",
            rusqlite::params![provider],
        )?;
        if affected == 0 {
            return Err(DbError::NotFound(format!(
                "API key for provider '{provider}' not found"
            )));
        }
        Ok(())
    }
}
