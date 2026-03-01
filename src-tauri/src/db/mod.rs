pub mod agents_repo;
pub mod api_keys_repo;
pub mod mcp_repo;
pub mod messages_repo;
pub mod models_repo;
pub mod permissions_repo;
pub mod projects_repo;
pub mod providers_repo;
pub mod sessions_repo;
pub mod settings_repo;
pub mod skills_repo;
pub mod usage_repo;

use std::path::PathBuf;
use std::sync::Mutex;

use rusqlite::Connection;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum DbError {
    #[error("Database error: {0}")]
    Rusqlite(#[from] rusqlite::Error),
    #[error("Not found: {0}")]
    NotFound(String),
    #[error("Constraint violation: {0}")]
    Constraint(String),
}

// Allow DbError to be used in Tauri command results
impl serde::Serialize for DbError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}

pub type DbResult<T> = Result<T, DbError>;

/// Managed database state — wraps a rusqlite connection in a Mutex for thread safety.
pub struct Database {
    pub conn: Mutex<Connection>,
}

impl Database {
    /// Open or create the database at the given path.
    pub fn new(db_path: PathBuf) -> DbResult<Self> {
        let conn = Connection::open(&db_path)?;
        // Enable WAL mode for better concurrent read performance
        conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;")?;
        Ok(Self {
            conn: Mutex::new(conn),
        })
    }
}
