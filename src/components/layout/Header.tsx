import { HugeiconsIcon } from "@hugeicons/react";
import { SidebarLeft01Icon, Add01Icon } from "@hugeicons/core-free-icons";
import { useProjectStore } from "../../stores/projectStore";
import { useSessionStore } from "../../stores/sessionStore";

interface HeaderProps {
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}

export function Header({ sidebarCollapsed, onToggleSidebar }: HeaderProps) {
  const activeProject = useProjectStore((s) => s.activeProject);
  const createSession = useSessionStore((s) => s.createSession);

  const handleNewThread = async () => {
    if (activeProject) {
      await createSession(activeProject.id, "claude-code");
    }
  };

  return (
    <header className="flex h-12 flex-shrink-0 items-center justify-between border-b border-black/5 bg-white/40 px-4 backdrop-blur-xl dark:border-white/5 dark:bg-white/[0.03]">
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleSidebar}
          className="rounded-md p-1.5 text-text-secondary transition-colors hover:bg-sidebar-hover hover:text-text-primary"
          title={sidebarCollapsed ? "Show sidebar" : "Hide sidebar"}
        >
          <HugeiconsIcon icon={SidebarLeft01Icon} size={18} />
        </button>
        <h1 className="text-sm font-semibold text-text-primary">CloudCode</h1>
      </div>

      <div className="flex items-center gap-2">
        {activeProject && (
          <button
            onClick={handleNewThread}
            className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-sidebar-hover hover:text-text-primary"
          >
            <HugeiconsIcon icon={Add01Icon} size={14} />
            New thread
          </button>
        )}
      </div>
    </header>
  );
}
