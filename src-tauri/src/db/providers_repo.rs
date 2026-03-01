use super::{Database, DbError, DbResult};
use crate::models::Provider;

fn row_to_provider(row: &rusqlite::Row<'_>) -> rusqlite::Result<Provider> {
    Ok(Provider {
        id: row.get(0)?,
        display_name: row.get(1)?,
        api_base_url: row.get(2)?,
    })
}

const PROVIDER_COLUMNS: &str = "id, display_name, api_base_url";

impl Database {
    /// Insert or update a provider.
    pub fn upsert_provider(&self, provider: &Provider) -> DbResult<Provider> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO providers (id, display_name, api_base_url)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(id) DO UPDATE SET
                display_name = excluded.display_name,
                api_base_url = excluded.api_base_url",
            rusqlite::params![provider.id, provider.display_name, provider.api_base_url],
        )?;
        drop(conn);
        self.get_provider(&provider.id)
    }

    pub fn get_provider(&self, id: &str) -> DbResult<Provider> {
        let conn = self.conn.lock().unwrap();
        let sql = format!("SELECT {PROVIDER_COLUMNS} FROM providers WHERE id = ?1");
        conn.query_row(&sql, rusqlite::params![id], row_to_provider)
            .map_err(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => {
                    DbError::NotFound(format!("Provider '{id}' not found"))
                }
                other => DbError::Rusqlite(other),
            })
    }

    pub fn list_providers(&self) -> DbResult<Vec<Provider>> {
        let conn = self.conn.lock().unwrap();
        let sql = format!("SELECT {PROVIDER_COLUMNS} FROM providers ORDER BY display_name");
        let mut stmt = conn.prepare(&sql)?;
        let providers = stmt
            .query_map([], row_to_provider)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(providers)
    }
}
