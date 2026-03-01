use super::{Database, DbError, DbResult};
use crate::models::{CreateProject, Project};
use uuid::Uuid;

fn row_to_project(row: &rusqlite::Row<'_>) -> rusqlite::Result<Project> {
    Ok(Project {
        id: row.get(0)?,
        name: row.get(1)?,
        path: row.get(2)?,
        default_agent_id: row.get(3)?,
        last_opened_at: row.get(4)?,
        created_at: row.get(5)?,
        updated_at: row.get(6)?,
    })
}

const PROJECT_COLUMNS: &str =
    "id, name, path, default_agent_id, last_opened_at, created_at, updated_at";

impl Database {
    pub fn create_project(&self, input: CreateProject) -> DbResult<Project> {
        let conn = self.conn.lock().unwrap();
        let id = Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO projects (id, name, path, default_agent_id) VALUES (?1, ?2, ?3, ?4)",
            rusqlite::params![id, input.name, input.path, input.default_agent_id],
        )?;
        drop(conn);
        self.get_project(&id)
    }

    pub fn get_project(&self, id: &str) -> DbResult<Project> {
        let conn = self.conn.lock().unwrap();
        let sql = format!("SELECT {PROJECT_COLUMNS} FROM projects WHERE id = ?1");
        conn.query_row(&sql, rusqlite::params![id], row_to_project)
            .map_err(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => {
                    DbError::NotFound(format!("Project '{id}' not found"))
                }
                other => DbError::Rusqlite(other),
            })
    }

    pub fn get_project_by_path(&self, path: &str) -> DbResult<Project> {
        let conn = self.conn.lock().unwrap();
        let sql = format!("SELECT {PROJECT_COLUMNS} FROM projects WHERE path = ?1");
        conn.query_row(&sql, rusqlite::params![path], row_to_project)
            .map_err(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => {
                    DbError::NotFound(format!("Project with path '{path}' not found"))
                }
                other => DbError::Rusqlite(other),
            })
    }

    pub fn list_projects(&self) -> DbResult<Vec<Project>> {
        let conn = self.conn.lock().unwrap();
        let sql = format!(
            "SELECT {PROJECT_COLUMNS} FROM projects ORDER BY last_opened_at DESC NULLS LAST"
        );
        let mut stmt = conn.prepare(&sql)?;
        let projects = stmt
            .query_map([], row_to_project)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(projects)
    }

    pub fn update_project_last_opened(&self, id: &str) -> DbResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE projects SET last_opened_at = datetime('now'), updated_at = datetime('now') WHERE id = ?1",
            rusqlite::params![id],
        )?;
        Ok(())
    }

    pub fn delete_project(&self, id: &str) -> DbResult<()> {
        let conn = self.conn.lock().unwrap();
        let affected = conn.execute("DELETE FROM projects WHERE id = ?1", rusqlite::params![id])?;
        if affected == 0 {
            return Err(DbError::NotFound(format!("Project '{id}' not found")));
        }
        Ok(())
    }
}
