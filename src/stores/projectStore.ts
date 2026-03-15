import { create } from "zustand";
import { getDb, generateId, nowISO } from "../lib/db";
import type { Project } from "../lib/types";

interface ProjectState {
  projects: Project[];
  activeProject: Project | null;
  loading: boolean;

  loadProjects: () => Promise<void>;
  selectProject: (project: Project) => Promise<void>;
  addProject: (path: string) => Promise<Project>;
  removeProject: (id: string) => Promise<void>;
}

export const useProjectStore = create<ProjectState>((set) => ({
  projects: [],
  activeProject: null,
  loading: true,

  loadProjects: async () => {
    const db = await getDb();
    const projects = await db.select<Project[]>(
      "SELECT * FROM projects ORDER BY last_opened_at DESC"
    );
    const activeProject = projects.length > 0 ? projects[0] : null;
    set({ projects, activeProject, loading: false });
  },

  selectProject: async (project: Project) => {
    const db = await getDb();
    const now = nowISO();
    await db.execute(
      "UPDATE projects SET last_opened_at = $1 WHERE id = $2",
      [now, project.id]
    );
    set({ activeProject: { ...project, last_opened_at: now } });
  },

  addProject: async (path: string) => {
    const db = await getDb();
    const name =
      path.split("/").filter(Boolean).pop() ||
      path.split("\\").filter(Boolean).pop() ||
      path;
    const id = generateId();
    const now = nowISO();

    // Upsert — if path already exists, just update last_opened_at
    const existing = await db.select<Project[]>(
      "SELECT * FROM projects WHERE path = $1",
      [path]
    );

    if (existing.length > 0) {
      await db.execute(
        "UPDATE projects SET last_opened_at = $1 WHERE path = $2",
        [now, path]
      );
      const project = { ...existing[0], last_opened_at: now };
      set((state) => ({
        activeProject: project,
        projects: [
          project,
          ...state.projects.filter((p) => p.id !== project.id),
        ],
      }));
      return project;
    }

    const project: Project = {
      id,
      name,
      path,
      last_opened_at: now,
      created_at: now,
    };

    await db.execute(
      "INSERT INTO projects (id, name, path, last_opened_at, created_at) VALUES ($1, $2, $3, $4, $5)",
      [id, name, path, now, now]
    );

    set((state) => ({
      activeProject: project,
      projects: [project, ...state.projects],
    }));

    return project;
  },

  removeProject: async (id: string) => {
    const db = await getDb();
    await db.execute("DELETE FROM projects WHERE id = $1", [id]);
    set((state) => {
      const projects = state.projects.filter((p) => p.id !== id);
      const activeProject =
        state.activeProject?.id === id
          ? projects[0] || null
          : state.activeProject;
      return { projects, activeProject };
    });
  },
}));
