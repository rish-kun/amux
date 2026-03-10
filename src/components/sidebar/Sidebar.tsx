import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, ArrowRight01Icon, Settings01Icon, Sun01Icon, Moon02Icon } from "@hugeicons/core-free-icons";
import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "motion/react";
import { useProjectStore } from "../../stores/projectStore";
import { useSessionStore } from "../../stores/sessionStore";
import { useThemeStore } from "../../stores/themeStore";
import type { Session } from "../../lib/types";
import { ProjectItem } from "./ProjectItem";
import { SessionItem } from "./SessionItem";

interface SidebarProps {
  collapsed: boolean;
}

// Consistent palette of muted background colors for project avatars
const PROJECT_COLORS = [
  { bg: "bg-indigo-400/80", text: "text-white" },
  { bg: "bg-violet-400/80", text: "text-white" },
  { bg: "bg-sky-400/80", text: "text-white" },
  { bg: "bg-teal-400/80", text: "text-white" },
  { bg: "bg-emerald-400/80", text: "text-white" },
  { bg: "bg-amber-400/80", text: "text-white" },
  { bg: "bg-rose-400/80", text: "text-white" },
  { bg: "bg-pink-400/80", text: "text-white" },
];

function getProjectColor(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return PROJECT_COLORS[Math.abs(hash) % PROJECT_COLORS.length];
}

export function Sidebar({ collapsed }: SidebarProps) {
  // Note: onToggleCollapse and handleAddProject are now in AppShell as fixed-position overlay
  const { projects, activeProject, removeProject, selectProject } =
    useProjectStore();
  const {
    sessions,
    activeSession,
    selectSession,
    archiveSession,
    deleteSession,
    createSession,
  } = useSessionStore();
  const { theme, toggleTheme } = useThemeStore();
  const navigate = useNavigate();
  const location = useLocation();

  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(
    new Set()
  );

  useEffect(() => {
    if (activeProject) {
      setExpandedProjects((prev) => new Set([...prev, activeProject.id]));
    }
  }, [activeProject?.id]);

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

  const getSessionsForProject = (projectId: string): Session[] => {
    if (activeProject?.id === projectId) {
      return sessions;
    }
    return [];
  };

  // Collapsed mode: icon strip
  if (collapsed) {
    return (
      <div className="flex h-full flex-col items-center border-r border-black/[0.06] bg-sidebar-bg backdrop-blur-2xl dark:border-white/[0.08]">
        {/* Traffic light clearance */}
        <div data-tauri-drag-region className="w-full flex-shrink-0" style={{ height: 38 }} />

        {/* Project avatars — compact circles */}
        <div className="mt-1 flex flex-1 flex-col items-center gap-1.5 overflow-y-auto px-1.5">
          {projects.map((project) => {
            const isActive = activeProject?.id === project.id;
            const color = getProjectColor(project.name);
            return (
              <motion.button
                key={project.id}
                whileTap={{ scale: 0.92 }}
                whileHover={{ scale: 1.05 }}
                onClick={async () => {
                  await selectProject(project);
                }}
                className={`flex h-7 w-7 items-center justify-center rounded-md text-[10px] font-semibold transition-opacity ${color.bg} ${color.text} ${
                  isActive ? "opacity-100 shadow-sm" : "opacity-50 hover:opacity-80"
                }`}
                title={project.name}
              >
                {project.name.charAt(0).toUpperCase()}
              </motion.button>
            );
          })}
        </div>

        {/* Bottom icons */}
        <div className="mt-2 flex flex-col items-center gap-0.5 pb-3">
          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={toggleTheme}
            className="rounded-lg p-1.5 text-text-muted transition-colors hover:bg-sidebar-hover hover:text-text-primary"
            title={theme === "light" ? "Dark mode" : "Light mode"}
          >
            <HugeiconsIcon icon={theme === "light" ? Moon02Icon : Sun01Icon} size={16} />
          </motion.button>
          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={() => navigate(location.pathname === "/settings" ? "/" : "/settings")}
            className="rounded-lg p-1.5 text-text-muted transition-colors hover:bg-sidebar-hover hover:text-text-primary"
            title="Settings"
          >
            <HugeiconsIcon icon={Settings01Icon} size={16} />
          </motion.button>
        </div>
      </div>
    );
  }

  // Expanded mode
  return (
    <div className="flex h-full flex-col border-r border-black/[0.06] bg-sidebar-bg backdrop-blur-2xl dark:border-white/[0.08]">
      {/* Traffic light clearance */}
      <div data-tauri-drag-region className="w-full flex-shrink-0" style={{ height: 38 }} />

      {/* Header */}
      <div className="flex items-center justify-between px-4 py-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
          Projects
        </span>
      </div>

      {/* Project tree */}
      <div className="flex-1 overflow-y-auto px-2 pb-3">
        {projects.length === 0 ? (
          <div className="px-2 py-8 text-center text-[13px] text-text-muted">
            No projects yet
          </div>
        ) : (
          <div className="flex flex-col gap-0.5">
            {projects.map((project) => {
              const isExpanded = expandedProjects.has(project.id);
              const isActive = activeProject?.id === project.id;
              const projectSessions = getSessionsForProject(project.id);
              const hasActiveThread = isActive && activeSession != null;
              const showThreads = isExpanded && isActive;

              return (
                <div key={project.id}>
                  <div className="flex items-center gap-0.5">
                    <motion.button
                      whileTap={{ scale: 0.85 }}
                      onClick={() => toggleExpand(project.id)}
                      className="flex-shrink-0 rounded p-0.5 text-text-muted hover:bg-sidebar-hover"
                    >
                      {isExpanded ? (
                        <HugeiconsIcon icon={ArrowDown01Icon} size={14} />
                      ) : (
                        <HugeiconsIcon icon={ArrowRight01Icon} size={14} />
                      )}
                    </motion.button>
                    <div className="flex-1 min-w-0">
                      <ProjectItem
                        project={project}
                        isActive={isActive && !hasActiveThread}
                        onSelect={async () => {
                          await selectProject(project);
                          if (!isExpanded) toggleExpand(project.id);
                        }}
                        onRemove={() => removeProject(project.id)}
                        onNewThread={async () => {
                          await selectProject(project);
                          await createSession(project.id, "claude-code");
                        }}
                      />
                    </div>
                  </div>

                  <AnimatePresence>
                    {showThreads && projectSessions.length > 0 && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: "easeInOut" }}
                        className="overflow-hidden"
                      >
                        <div className="ml-5 mt-0.5 flex flex-col gap-0.5 border-l border-black/[0.06] pl-2 dark:border-white/[0.08]">
                          {projectSessions.map((session) => (
                            <SessionItem
                              key={session.id}
                              session={session}
                              isActive={activeSession?.id === session.id}
                              onSelect={() => selectSession(session)}
                              onArchive={() => archiveSession(session.id)}
                              onDelete={() => deleteSession(session.id)}
                            />
                          ))}
                        </div>
                      </motion.div>
                    )}
                    {showThreads && projectSessions.length === 0 && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: "easeInOut" }}
                        className="overflow-hidden"
                      >
                        <div className="ml-5 mt-0.5 border-l border-black/[0.06] pl-2 dark:border-white/[0.08]">
                          <div className="px-2 py-1.5 text-xs text-text-muted">
                            No threads yet
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom bar */}
      <div className="flex items-center justify-between border-t border-black/[0.06] px-3 py-2 dark:border-white/[0.08]">
        <motion.button
          whileTap={{ scale: 0.95 }}
          onClick={() => navigate(location.pathname === "/settings" ? "/" : "/settings")}
          className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-text-muted transition-colors hover:bg-sidebar-hover hover:text-text-primary"
          title="Settings"
        >
          <HugeiconsIcon icon={Settings01Icon} size={16} />
          <span className="text-xs">Settings</span>
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.9 }}
          whileHover={{ scale: 1.1 }}
          onClick={toggleTheme}
          className="rounded-lg px-2 py-1.5 text-text-muted transition-colors hover:bg-sidebar-hover hover:text-text-primary"
          title={theme === "light" ? "Dark mode" : "Light mode"}
        >
          <HugeiconsIcon icon={theme === "light" ? Moon02Icon : Sun01Icon} size={16} />
        </motion.button>
      </div>
    </div>
  );
}
