use super::{Database, DbError, DbResult};
use crate::models::Model;

fn row_to_model(row: &rusqlite::Row<'_>) -> rusqlite::Result<Model> {
    Ok(Model {
        id: row.get(0)?,
        provider: row.get(1)?,
        display_name: row.get(2)?,
        input_price: row.get(3)?,
        output_price: row.get(4)?,
        cache_read_price: row.get(5)?,
        cache_write_price: row.get(6)?,
        context_window: row.get(7)?,
        max_output: row.get(8)?,
        supports_vision: row.get::<_, i32>(9)? != 0,
        supports_audio: row.get::<_, i32>(10)? != 0,
        updated_at: row.get(11)?,
    })
}

const MODEL_COLUMNS: &str =
    "id, provider, display_name, input_price, output_price, cache_read_price, cache_write_price, context_window, max_output, supports_vision, supports_audio, updated_at";

impl Database {
    /// Insert or update a model definition.
    pub fn upsert_model(&self, model: &Model) -> DbResult<Model> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO models (id, provider, display_name, input_price, output_price, cache_read_price, cache_write_price, context_window, max_output, supports_vision, supports_audio)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
             ON CONFLICT(id) DO UPDATE SET
                provider = excluded.provider,
                display_name = excluded.display_name,
                input_price = excluded.input_price,
                output_price = excluded.output_price,
                cache_read_price = excluded.cache_read_price,
                cache_write_price = excluded.cache_write_price,
                context_window = excluded.context_window,
                max_output = excluded.max_output,
                supports_vision = excluded.supports_vision,
                supports_audio = excluded.supports_audio,
                updated_at = datetime('now')",
            rusqlite::params![
                model.id,
                model.provider,
                model.display_name,
                model.input_price,
                model.output_price,
                model.cache_read_price,
                model.cache_write_price,
                model.context_window,
                model.max_output,
                model.supports_vision as i32,
                model.supports_audio as i32,
            ],
        )?;
        drop(conn);
        self.get_model(&model.id)
    }

    pub fn get_model(&self, id: &str) -> DbResult<Model> {
        let conn = self.conn.lock().unwrap();
        let sql = format!("SELECT {MODEL_COLUMNS} FROM models WHERE id = ?1");
        conn.query_row(&sql, rusqlite::params![id], row_to_model)
            .map_err(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => {
                    DbError::NotFound(format!("Model '{id}' not found"))
                }
                other => DbError::Rusqlite(other),
            })
    }

    pub fn list_models(&self, provider: Option<&str>) -> DbResult<Vec<Model>> {
        let conn = self.conn.lock().unwrap();
        let (sql, params): (String, Vec<Box<dyn rusqlite::types::ToSql>>) = match provider {
            Some(p) => (
                format!(
                    "SELECT {MODEL_COLUMNS} FROM models WHERE provider = ?1 ORDER BY display_name"
                ),
                vec![Box::new(p.to_string())],
            ),
            None => (
                format!("SELECT {MODEL_COLUMNS} FROM models ORDER BY provider, display_name"),
                vec![],
            ),
        };
        let mut stmt = conn.prepare(&sql)?;
        let params_refs: Vec<&dyn rusqlite::types::ToSql> =
            params.iter().map(|p| p.as_ref()).collect();
        let models = stmt
            .query_map(params_refs.as_slice(), row_to_model)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(models)
    }

    /// Returns (input_price, output_price) for a model, if pricing data exists.
    pub fn get_model_pricing(&self, model_id: &str) -> DbResult<Option<(f64, f64)>> {
        let conn = self.conn.lock().unwrap();
        let result = conn.query_row(
            "SELECT input_price, output_price FROM models WHERE id = ?1",
            rusqlite::params![model_id],
            |row| {
                let input: Option<f64> = row.get(0)?;
                let output: Option<f64> = row.get(1)?;
                Ok(input.zip(output))
            },
        );
        match result {
            Ok(pricing) => Ok(pricing),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(DbError::Rusqlite(e)),
        }
    }
}
