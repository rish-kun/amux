use super::{Database, DbError, DbResult};
use crate::models::{CreateSkill, Skill};
use uuid::Uuid;

fn row_to_skill(row: &rusqlite::Row<'_>) -> rusqlite::Result<Skill> {
    Ok(Skill {
        id: row.get(0)?,
        name: row.get(1)?,
        description: row.get(2)?,
        content: row.get(3)?,
        agent_id: row.get(4)?,
        is_enabled: row.get::<_, i32>(5)? != 0,
        created_at: row.get(6)?,
        updated_at: row.get(7)?,
    })
}

const SKILL_COLUMNS: &str =
    "id, name, description, content, agent_id, is_enabled, created_at, updated_at";

impl Database {
    pub fn create_skill(&self, input: CreateSkill) -> DbResult<Skill> {
        let conn = self.conn.lock().unwrap();
        let id = Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO skills (id, name, description, content, agent_id)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            rusqlite::params![
                id,
                input.name,
                input.description,
                input.content,
                input.agent_id
            ],
        )?;
        drop(conn);
        self.get_skill(&id)
    }

    pub fn get_skill(&self, id: &str) -> DbResult<Skill> {
        let conn = self.conn.lock().unwrap();
        let sql = format!("SELECT {SKILL_COLUMNS} FROM skills WHERE id = ?1");
        conn.query_row(&sql, rusqlite::params![id], row_to_skill)
            .map_err(|e| match e {
                rusqlite::Error::QueryReturnedNoRows => {
                    DbError::NotFound(format!("Skill '{id}' not found"))
                }
                other => DbError::Rusqlite(other),
            })
    }

    pub fn list_skills(&self, agent_id: Option<&str>) -> DbResult<Vec<Skill>> {
        let conn = self.conn.lock().unwrap();
        let (sql, params): (String, Vec<Box<dyn rusqlite::types::ToSql>>) = match agent_id {
            Some(aid) => (
                format!("SELECT {SKILL_COLUMNS} FROM skills WHERE agent_id = ?1 ORDER BY name"),
                vec![Box::new(aid.to_string())],
            ),
            None => (
                format!("SELECT {SKILL_COLUMNS} FROM skills ORDER BY name"),
                vec![],
            ),
        };
        let mut stmt = conn.prepare(&sql)?;
        let params_refs: Vec<&dyn rusqlite::types::ToSql> =
            params.iter().map(|p| p.as_ref()).collect();
        let skills = stmt
            .query_map(params_refs.as_slice(), row_to_skill)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(skills)
    }

    pub fn update_skill_enabled(&self, id: &str, enabled: bool) -> DbResult<Skill> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE skills SET is_enabled = ?1, updated_at = datetime('now') WHERE id = ?2",
            rusqlite::params![enabled as i32, id],
        )?;
        drop(conn);
        self.get_skill(id)
    }

    pub fn delete_skill(&self, id: &str) -> DbResult<()> {
        let conn = self.conn.lock().unwrap();
        let affected = conn.execute("DELETE FROM skills WHERE id = ?1", rusqlite::params![id])?;
        if affected == 0 {
            return Err(DbError::NotFound(format!("Skill '{id}' not found")));
        }
        Ok(())
    }
}
