use super::{Database, DbError, DbResult};
use crate::models::AppSetting;

impl Database {
    pub fn get_setting(&self, key: &str) -> DbResult<AppSetting> {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT key, value, updated_at FROM app_settings WHERE key = ?1",
            rusqlite::params![key],
            |row| {
                Ok(AppSetting {
                    key: row.get(0)?,
                    value: row.get(1)?,
                    updated_at: row.get(2)?,
                })
            },
        )
        .map_err(|e| match e {
            rusqlite::Error::QueryReturnedNoRows => {
                DbError::NotFound(format!("Setting '{key}' not found"))
            }
            other => DbError::Rusqlite(other),
        })
    }

    pub fn set_setting(&self, key: &str, value: &str) -> DbResult<AppSetting> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO app_settings (key, value, updated_at) VALUES (?1, ?2, datetime('now'))
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')",
            rusqlite::params![key, value],
        )?;
        drop(conn);
        self.get_setting(key)
    }

    pub fn get_all_settings(&self) -> DbResult<Vec<AppSetting>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt =
            conn.prepare("SELECT key, value, updated_at FROM app_settings ORDER BY key")?;
        let settings = stmt
            .query_map([], |row| {
                Ok(AppSetting {
                    key: row.get(0)?,
                    value: row.get(1)?,
                    updated_at: row.get(2)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(settings)
    }

    pub fn delete_setting(&self, key: &str) -> DbResult<()> {
        let conn = self.conn.lock().unwrap();
        let affected = conn.execute(
            "DELETE FROM app_settings WHERE key = ?1",
            rusqlite::params![key],
        )?;
        if affected == 0 {
            return Err(DbError::NotFound(format!("Setting '{key}' not found")));
        }
        Ok(())
    }
}
