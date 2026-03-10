import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, ArrowDown01Icon, ArrowRight01Icon, Settings01Icon } from "@hugeicons/core-free-icons";
import { useState, useEffect } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { useNavigate, useLocation } from "react-router-dom";
import { useProjectStore } from "../../stores/projectStore";
import { useSessionStore } from "../../stores/sessionStore";
import type { Session } from "../../lib/types";
import { ProjectItem } from "./ProjectItem";
import { SessionItem } from "./SessionItem";

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function Sidebar({ collapsed }: SidebarProps) {
  const { projects, activeProject, addProject, removeProject, selectProject } =
    useProjectStore();
  const {
    sessions,
    activeSession,
    selectSession,
    createSession,
    archiveSession,
    deleteSession,
  } = useSessionStore();
  const navigate = useNavigate();
  const location = useLocation();

  // Track which projects are expanded in the tree
  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(
    new Set()
  );

  // Auto-expand active project
  useEffect(() => {
    if (activeProject) {
      setExpandedProjects((prev) => new Set([...prev, activeProject.id]));
    }
  }, [activeProject?.id]);

  const handleAddProject = async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "Select Project Directory",
    });

    if (selected && typeof selected === "string") {
      await addProject(selected);
    }
  };

  const toggleExpand = (projectId: string) => {
    setExpandedProjects((prev) => {
      const next = new Set(prev);
      if (next.has(projectId)) {
        next.delete(projectId);
      } else {
        next.add(projectId);
      }
      return next;
    });
  };

  // Filter sessions for the active project
  const getSessionsForProject = (projectId: string): Session[] => {
    if (activeProject?.id === projectId) {
      return sessions;
    }
    return [];
  };

  // Generate a color from project name for the avatar
  const getProjectColor = (name: string) => {
    const colors = [
      "bg-indigo-500", "bg-violet-500", "bg-blue-500", "bg-cyan-500",
      "bg-emerald-500", "bg-amber-500", "bg-rose-500", "bg-pink-500",
    ];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  };

  // Collapsed mode: show icon strip
  if (collapsed) {
    return (
      <div className="flex h-full flex-col items-center border-r border-black/5 bg-sidebar-bg py-3 backdrop-blur-2xl dark:border-white/5">
        {/* Add project button */}
        <button
          onClick={handleAddProject}
          className="mb-3 rounded-lg p-2 text-text-muted transition-colors hover:bg-sidebar-hover hover:text-text-primary"
          title="Add project"
        >
          <HugeiconsIcon icon={Add01Icon} size={18} />
        </button>

        {/* Project avatars */}
        <div className="flex flex-1 flex-col items-center gap-1.5 overflow-y-auto">
          {projects.map((project) => {
            const isActive = activeProject?.id === project.id;
            return (
              <button
                key={project.id}
                onClick={async () => {
                  await selectProject(project);
                }}
                className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-white transition-all ${getProjectColor(project.name)} ${
                  isActive ? "ring-2 ring-accent ring-offset-1 ring-offset-surface-primary" : "opacity-60 hover:opacity-100"
                }`}
                title={project.name}
              >
                {project.name.charAt(0).toUpperCase()}
              </button>
            );
          })}
        </div>

        {/* Settings at bottom */}
        <button
          onClick={() => navigate(location.pathname === "/settings" ? "/" : "/settings")}
          className="mt-3 rounded-lg p-2 text-text-muted transition-colors hover:bg-sidebar-hover hover:text-text-primary"
          title="Settings"
        >
          <HugeiconsIcon icon={Settings01Icon} size={18} />
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col border-r border-black/5 bg-sidebar-bg backdrop-blur-2xl dark:border-white/5">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3">
        <span className="text-xs font-medium uppercase tracking-wider text-text-muted">
          Projects
        </span>
        <button
          onClick={handleAddProject}
          className="rounded-md p-1 text-text-muted transition-colors hover:bg-sidebar-hover hover:text-text-primary"
          title="Add project"
        >
          <HugeiconsIcon icon={Add01Icon} size={16} />
        </button>
      </div>

      {/* Project tree with nested threads */}
      <div className="flex-1 overflow-y-auto px-2 pb-3">
        {projects.length === 0 ? (
          <div className="px-2 py-8 text-center text-sm text-text-muted">
            No projects yet
          </div>
        ) : (
          <div className="flex flex-col gap-0.5">
            {projects.map((project) => {
              const isExpanded = expandedProjects.has(project.id);
              const isActive = activeProject?.id === project.id;
              const projectSessions = getSessionsForProject(project.id);
              const hasActiveThread = isActive && activeSession != null;

              return (
                <div key={project.id}>
                  {/* Project row */}
                  <div className="flex items-center gap-0.5">
                    <button
                      onClick={() => toggleExpand(project.id)}
                      className="flex-shrink-0 rounded p-0.5 text-text-muted hover:bg-sidebar-hover"
                    >
                      {isExpanded ? (
                        <HugeiconsIcon icon={ArrowDown01Icon} size={14} />
                      ) : (
                        <HugeiconsIcon icon={ArrowRight01Icon} size={14} />
                      )}
                    </button>
                    <div className="flex-1 min-w-0">
                      <ProjectItem
                        project={project}
                        isActive={isActive && !hasActiveThread}
                        onSelect={async () => {
                          await selectProject(project);
                          if (!isExpanded) toggleExpand(project.id);
                        }}
                        onRemove={() => removeProject(project.id)}
                      />
                    </div>
                  </div>

                  {/* Nested threads */}
                  {isExpanded && (
                    <div className="ml-5 mt-0.5 flex flex-col gap-0.5 border-l border-black/5 pl-2 dark:border-white/5">
                      {isActive && projectSessions.length > 0 ? (
                        projectSessions.map((session) => (
                          <SessionItem
                            key={session.id}
                            session={session}
                            isActive={activeSession?.id === session.id}
                            onSelect={() => selectSession(session)}
                            onArchive={() => archiveSession(session.id)}
                            onDelete={() => deleteSession(session.id)}
                          />
                        ))
                      ) : isActive ? (
                        <div className="px-2 py-1.5 text-xs text-text-muted">
                          No threads yet
                        </div>
                      ) : (
                        <div className="px-2 py-1.5 text-xs text-text-muted">
                          Click to load threads
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Settings pinned to bottom */}
      <div className="border-t border-black/5 px-3 py-2 dark:border-white/5">
        <button
          onClick={() => navigate(location.pathname === "/settings" ? "/" : "/settings")}
          className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-text-muted transition-colors hover:bg-sidebar-hover hover:text-text-primary"
          title="Settings"
        >
          <HugeiconsIcon icon={Settings01Icon} size={16} />
          <span className="text-xs">Settings</span>
        </button>
      </div>
    </div>
  );
}
