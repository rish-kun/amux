import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  MessageSquare,
  Settings,
  Cpu,
  Plug,
  Sparkles,
  FolderOpen,
  Plus,
  Search,
  ChevronRight,
  ChevronLeft,
  MoreHorizontal,
  Trash2,
  Pencil,
  X,
  Check,
  BarChart3,
  Network,
} from "lucide-react";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
} from "@/components/ui/tooltip";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useAppStore } from "@/stores/app-store";
import { useProjectsStore } from "@/stores/projects-store";
import { useChatStore } from "@/stores/chat-store";
import { useAgentsStore } from "@/stores/agents-store";
import { deleteSession, updateSessionTitle } from "@/lib/commands";
import { open } from "@tauri-apps/plugin-dialog";
import type { NavPage } from "@/lib/types";

const NAV_ITEMS: { page: NavPage; icon: typeof MessageSquare; label: string; path: string }[] = [
  { page: "chat", icon: MessageSquare, label: "Chat", path: "/" },
  { page: "settings", icon: Settings, label: "Settings", path: "/settings" },
  { page: "models", icon: Cpu, label: "Models", path: "/models" },
  { page: "mcps", icon: Plug, label: "MCPs", path: "/mcps" },
  { page: "skills", icon: Sparkles, label: "Skills", path: "/skills" },
  { page: "usage" as NavPage, icon: BarChart3, label: "Usage", path: "/usage" },
  { page: "orchestrator", icon: Network, label: "Orchestrator", path: "/orchestrator" },
];

export function Sidebar() {
  const navigate = useNavigate();
  const { sessionId: routeSessionId } = useParams<{ sessionId: string }>();
  const { currentPage, setCurrentPage, sidebarCollapsed, toggleSidebar } =
    useAppStore();
  const { projects, activeProjectId, setActiveProject, fetchProjects, addProject, removeProject } =
    useProjectsStore();
  const { sessions, fetchSessions, createSession } = useChatStore();
  const { selectedAgentId } = useAgentsStore();

  const [historySearch, setHistorySearch] = useState("");
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const renameInputRef = useRef<HTMLInputElement>(null);

  // ---- Fetch projects on mount ----
  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  // ---- Fetch sessions when active project changes ----
  useEffect(() => {
    if (activeProjectId) {
      fetchSessions(activeProjectId);
    }
  }, [activeProjectId, fetchSessions]);

  // ---- Focus rename input when entering rename mode ----
  useEffect(() => {
    if (renamingSessionId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [renamingSessionId]);

  // ---- Derived data ----
  const projectSessions = useMemo(() => {
    if (!activeProjectId) return [];
    return Object.values(sessions)
      .filter((s) => s.project_id === activeProjectId)
      .sort(
        (a, b) =>
          new Date(b.created_at ?? 0).getTime() -
          new Date(a.created_at ?? 0).getTime()
      );
  }, [sessions, activeProjectId]);

  const filteredSessions = useMemo(() => {
    if (!historySearch) return projectSessions;
    const q = historySearch.toLowerCase();
    return projectSessions.filter(
      (s) =>
        s.title?.toLowerCase().includes(q) || s.id.toLowerCase().includes(q)
    );
  }, [projectSessions, historySearch]);

  // ---- Handlers ----
  const handleNav = (page: NavPage, path: string) => {
    setCurrentPage(page);
    navigate(path);
  };

  const handleAddProject = useCallback(async () => {
    try {
      const selected = await open({ directory: true, multiple: false });
      if (typeof selected === "string") {
        const parts = selected.replace(/[\\/]+$/, "").split(/[\\/]/);
        const folderName = parts[parts.length - 1] || "Unnamed Project";
        await addProject({ name: folderName, path: selected, default_agent_id: null });
      }
    } catch (error) {
      console.error("Failed to open folder picker:", error);
    }
  }, [addProject]);

  const handleNewChat = useCallback(async () => {
    if (!activeProjectId || !selectedAgentId) return;
    try {
      const created = await createSession(activeProjectId, selectedAgentId);
      if (created) {
        setCurrentPage("chat");
        navigate(`/chat/${created.id}`);
      }
    } catch (error) {
      console.error("Failed to create new session:", error);
    }
  }, [activeProjectId, selectedAgentId, createSession, setCurrentPage, navigate]);

  const handleRemoveProject = useCallback(
    async (projectId: string) => {
      try {
        await removeProject(projectId);
      } catch (error) {
        console.error("Failed to remove project:", error);
      }
    },
    [removeProject]
  );

  const handleDeleteSession = useCallback(
    async (sessionId: string) => {
      try {
        await deleteSession(sessionId);
        // Refresh sessions for the active project
        if (activeProjectId) {
          await fetchSessions(activeProjectId);
        }
        // If the deleted session was active, navigate away
        if (routeSessionId === sessionId) {
          navigate("/");
        }
      } catch (error) {
        console.error("Failed to delete session:", error);
      }
    },
    [activeProjectId, fetchSessions, routeSessionId, navigate]
  );

  const handleStartRename = (sessionId: string, currentTitle: string | null) => {
    setRenamingSessionId(sessionId);
    setRenameValue(currentTitle || "");
  };

  const handleConfirmRename = useCallback(async () => {
    if (!renamingSessionId) return;
    const trimmed = renameValue.trim();
    if (trimmed) {
      try {
        await updateSessionTitle(renamingSessionId, trimmed);
        if (activeProjectId) {
          await fetchSessions(activeProjectId);
        }
      } catch (error) {
        console.error("Failed to rename session:", error);
      }
    }
    setRenamingSessionId(null);
    setRenameValue("");
  }, [renamingSessionId, renameValue, activeProjectId, fetchSessions]);

  const handleCancelRename = () => {
    setRenamingSessionId(null);
    setRenameValue("");
  };

  return (
    <nav aria-label="Main navigation" className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      {/* App name header — only when expanded */}
      {!sidebarCollapsed && (
        <div className="flex items-center px-3 pt-3 pb-1">
          <span className="text-xs font-medium tracking-wide text-sidebar-foreground/40">
            CloudCode
          </span>
        </div>
      )}

      {/* Icon navigation rail */}
      <div className="flex flex-col items-center gap-1 border-b border-sidebar-border p-2">
        {NAV_ITEMS.map(({ page, icon: Icon, label, path }) => (
          <Tooltip key={page}>
            <TooltipTrigger asChild>
              <button
                onClick={() => handleNav(page, path)}
                aria-label={label}
                aria-current={currentPage === page ? "page" : undefined}
                className={`flex h-9 w-9 items-center justify-center rounded-md transition-colors hover:bg-sidebar-accent ${
                  currentPage === page
                    ? "bg-accent text-accent-foreground"
                    : "text-sidebar-foreground/70 hover:text-sidebar-foreground"
                }`}
              >
                <Icon className="h-5 w-5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">{label}</TooltipContent>
          </Tooltip>
        ))}
      </div>

      {/* Expanded content (hidden when collapsed) */}
      {!sidebarCollapsed && (
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Projects section */}
          <div className="border-b border-sidebar-border p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/50">
                Projects
              </span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={handleAddProject}
                    aria-label="Add project folder"
                    className="flex h-5 w-5 items-center justify-center rounded transition-colors hover:bg-sidebar-accent text-sidebar-foreground/50 hover:text-sidebar-foreground"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right">Add project folder</TooltipContent>
              </Tooltip>
            </div>
            <ScrollArea className="max-h-40">
              {projects.length === 0 ? (
                <p className="text-xs text-sidebar-foreground/40">
                  No projects yet
                </p>
              ) : (
                <div className="flex flex-col gap-0.5">
                  {projects.map((project) => (
                    <div
                      key={project.id}
                      className="group relative flex items-center"
                    >
                      <button
                        onClick={() => setActiveProject(project.id)}
                        className={`flex flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-sidebar-accent ${
                          activeProjectId === project.id
                            ? "bg-accent text-accent-foreground"
                            : "text-sidebar-foreground/70 hover:text-sidebar-foreground"
                        }`}
                      >
                        <FolderOpen className="h-4 w-4 shrink-0" />
                        <span className="truncate">{project.name}</span>
                        {activeProjectId === project.id && (
                          <ChevronRight className="ml-auto h-3 w-3 shrink-0" />
                        )}
                      </button>

                      {/* Project context menu */}
                      <div className="absolute right-1 opacity-0 transition-opacity group-hover:opacity-100">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              aria-label={`Project options for ${project.name}`}
                              className="flex h-5 w-5 items-center justify-center rounded transition-colors hover:bg-sidebar-accent text-sidebar-foreground/50 hover:text-sidebar-foreground"
                            >
                              <MoreHorizontal className="h-3.5 w-3.5" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent side="right" align="start">
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() => handleRemoveProject(project.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                              Remove
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </ScrollArea>
          </div>

          {/* Chat history section */}
          <div className="flex flex-1 flex-col overflow-hidden p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-sidebar-foreground/50">
                History
              </span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    onClick={handleNewChat}
                    disabled={!activeProjectId || !selectedAgentId}
                    aria-label="New chat"
                    className="flex h-5 w-5 items-center justify-center rounded transition-colors hover:bg-sidebar-accent text-sidebar-foreground/50 hover:text-sidebar-foreground disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right">
                  {!activeProjectId
                    ? "Select a project first"
                    : !selectedAgentId
                      ? "Select an agent first"
                      : "New chat"}
                </TooltipContent>
              </Tooltip>
            </div>
            <div className="relative mb-2">
              <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sidebar-foreground/40" />
              <input
                type="text"
                placeholder="Search chats..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                aria-label="Search chat history"
                className="w-full rounded-md border border-sidebar-border bg-transparent py-1.5 pl-7 pr-2 text-xs placeholder:text-sidebar-foreground/40 focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
            <ScrollArea className="flex-1">
              {filteredSessions.length === 0 ? (
                <p className="text-xs text-sidebar-foreground/40">
                  {activeProjectId ? "No chats yet" : "Select a project to see chats"}
                </p>
              ) : (
                <div className="flex flex-col gap-0.5">
                  {filteredSessions.map((session) => {
                    const isActive = routeSessionId === session.id;
                    const isRenaming = renamingSessionId === session.id;

                    return (
                      <div
                        key={session.id}
                        className="group relative flex items-center"
                      >
                        {isRenaming ? (
                          /* Inline rename input */
                          <div className="flex flex-1 items-center gap-1 rounded-md px-2 py-1">
                            <input
                              ref={renameInputRef}
                              type="text"
                              value={renameValue}
                              onChange={(e) => setRenameValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") handleConfirmRename();
                                if (e.key === "Escape") handleCancelRename();
                              }}
                              className="flex-1 rounded border border-sidebar-border bg-transparent px-1 py-0.5 text-sm text-sidebar-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                            />
                            <button
                              onClick={handleConfirmRename}
                              className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-green-500 transition-colors hover:bg-sidebar-accent"
                            >
                              <Check className="h-3 w-3" />
                            </button>
                            <button
                              onClick={handleCancelRename}
                              className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-sidebar-foreground/50 transition-colors hover:bg-sidebar-accent"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              onClick={() => {
                                setCurrentPage("chat");
                                navigate(`/chat/${session.id}`);
                              }}
                              className={`flex flex-1 flex-col rounded-md px-2 py-1.5 text-left transition-colors hover:bg-sidebar-accent ${
                                isActive
                                  ? "bg-accent text-accent-foreground"
                                  : "text-sidebar-foreground/70 hover:text-sidebar-foreground"
                              }`}
                            >
                              <span className="truncate text-sm">
                                {session.title || "New Chat"}
                              </span>
                              {session.created_at && (
                                <span className="text-[10px] text-sidebar-foreground/40">
                                  {new Date(session.created_at).toLocaleDateString()}
                                </span>
                              )}
                            </button>

                            {/* Session context menu */}
                            <div className="absolute right-1 opacity-0 transition-opacity group-hover:opacity-100">
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <button
                                     aria-label={`Chat options for ${session.title || 'New Chat'}`}
                                     className="flex h-5 w-5 items-center justify-center rounded transition-colors hover:bg-sidebar-accent text-sidebar-foreground/50 hover:text-sidebar-foreground"
                                   >
                                     <MoreHorizontal className="h-3.5 w-3.5" />
                                   </button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent side="right" align="start">
                                  <DropdownMenuItem
                                    onClick={() =>
                                      handleStartRename(session.id, session.title)
                                    }
                                  >
                                    <Pencil className="h-4 w-4" />
                                    Rename
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    variant="destructive"
                                    onClick={() => handleDeleteSession(session.id)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                    Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </ScrollArea>
          </div>
        </div>
      )}

      {/* Collapse / Expand toggle at the bottom */}
      <div className="border-t border-sidebar-border p-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="flex h-8 w-full items-center justify-center rounded-md transition-colors text-sidebar-foreground/50 hover:bg-sidebar-accent hover:text-sidebar-foreground"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">
            {sidebarCollapsed ? "Expand sidebar (Ctrl+B)" : "Collapse sidebar (Ctrl+B)"}
          </TooltipContent>
        </Tooltip>
      </div>
    </nav>
  );
}
