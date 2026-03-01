import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';
import type { Project, CreateProject } from '@/lib/types';

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

interface ProjectsState {
  projects: Project[];
  activeProjectId: string | null;
  projectTabs: string[];
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

interface ProjectsActions {
  fetchProjects: () => Promise<void>;
  addProject: (project: CreateProject) => Promise<void>;
  removeProject: (projectId: string) => Promise<void>;
  setActiveProject: (projectId: string | null) => void;
  openProjectTab: (projectId: string) => void;
  closeProjectTab: (projectId: string) => void;
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export type ProjectsStore = ProjectsState & ProjectsActions;

export const useProjectsStore = create<ProjectsStore>()((set) => ({
  // --- defaults ---
  projects: [],
  activeProjectId: null,
  projectTabs: [],

  // --- actions ---
  fetchProjects: async () => {
    try {
      const projects = await invoke<Project[]>('list_projects');
      set({ projects });
    } catch (error) {
      console.error('Failed to fetch projects:', error);
    }
  },

  addProject: async (project) => {
    try {
      const created = await invoke<Project>('add_project', { project });
      set((state) => ({
        projects: [...state.projects, created],
        projectTabs: [...state.projectTabs, created.id],
        activeProjectId: created.id,
      }));
    } catch (error) {
      console.error('Failed to add project:', error);
    }
  },

  removeProject: async (projectId) => {
    try {
      await invoke('remove_project', { projectId });
      set((state) => {
        const projects = state.projects.filter((p) => p.id !== projectId);
        const projectTabs = state.projectTabs.filter((id) => id !== projectId);
        const activeProjectId =
          state.activeProjectId === projectId
            ? (projectTabs[0] ?? null)
            : state.activeProjectId;
        return { projects, projectTabs, activeProjectId };
      });
    } catch (error) {
      console.error('Failed to remove project:', error);
    }
  },

  setActiveProject: (projectId) => set({ activeProjectId: projectId }),

  openProjectTab: (projectId) =>
    set((state) => {
      if (state.projectTabs.includes(projectId)) {
        return { activeProjectId: projectId };
      }
      return {
        projectTabs: [...state.projectTabs, projectId],
        activeProjectId: projectId,
      };
    }),

  closeProjectTab: (projectId) =>
    set((state) => {
      const projectTabs = state.projectTabs.filter((id) => id !== projectId);
      const activeProjectId =
        state.activeProjectId === projectId
          ? (projectTabs[projectTabs.length - 1] ?? null)
          : state.activeProjectId;
      return { projectTabs, activeProjectId };
    }),
}));
