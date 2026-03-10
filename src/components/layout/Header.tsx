import { HugeiconsIcon } from "@hugeicons/react";
import { SidebarLeft01Icon, Add01Icon } from "@hugeicons/core-free-icons";
import { useLocation } from "react-router-dom";
import { motion } from "motion/react";
import { useProjectStore } from "../../stores/projectStore";
import { useSessionStore } from "../../stores/sessionStore";

interface HeaderProps {
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}

export function Header({ sidebarCollapsed, onToggleSidebar }: HeaderProps) {
  const activeProject = useProjectStore((s) => s.activeProject);
  const createSession = useSessionStore((s) => s.createSession);
  const location = useLocation();
  const isSettingsPage = location.pathname === "/settings";

  const handleNewThread = async () => {
    if (activeProject) {
      await createSession(activeProject.id, "claude-code");
    }
  };

  return (
    <header
      data-tauri-drag-region
      className="flex h-12 flex-shrink-0 items-center justify-between border-b border-black/[0.06] bg-white/50 px-4 backdrop-blur-xl dark:border-white/[0.08] dark:bg-white/[0.03]"
    >
      {/* Left side — leave space for macOS traffic lights in overlay mode */}
      <div className="flex items-center gap-2 pl-[60px]">
        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={onToggleSidebar}
          className="rounded-md p-1.5 text-text-secondary transition-colors hover:bg-sidebar-hover hover:text-text-primary"
          title={sidebarCollapsed ? "Show sidebar" : "Hide sidebar"}
        >
          <HugeiconsIcon icon={SidebarLeft01Icon} size={18} />
        </motion.button>
      </div>

      <div className="flex items-center gap-2">
        {activeProject && !isSettingsPage && (
          <motion.button
            whileTap={{ scale: 0.95 }}
            whileHover={{ scale: 1.02 }}
            onClick={handleNewThread}
            className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-text-secondary transition-colors hover:bg-sidebar-hover hover:text-text-primary"
          >
            <HugeiconsIcon icon={Add01Icon} size={14} />
            New thread
          </motion.button>
        )}
      </div>
    </header>
  );
}
