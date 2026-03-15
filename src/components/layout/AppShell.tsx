import { useState, useRef, useCallback, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { SidebarLeft01Icon, Add01Icon, ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { open } from "@tauri-apps/plugin-dialog";
import { Sidebar } from "../sidebar/Sidebar";
import { SettingsSidebar } from "../sidebar/SettingsSidebar";
import { NewThreadButton } from "./NewThreadButton";
import { useProjectStore } from "../../stores/projectStore";

interface AppShellProps {
  children: React.ReactNode;
}

const MIN_SIDEBAR_WIDTH = 200;
const MAX_SIDEBAR_WIDTH = 480;
const COLLAPSED_WIDTH = 52;
const DEFAULT_WIDTH = 280;

export function AppShell({ children }: AppShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_WIDTH);
  const [isResizing, setIsResizing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const isSettingsPage = location.pathname === "/settings";
  const addProject = useProjectStore((s) => s.addProject);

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

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  }, []);

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      const newWidth = e.clientX;
      if (newWidth >= MIN_SIDEBAR_WIDTH && newWidth <= MAX_SIDEBAR_WIDTH) {
        setSidebarWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    document.addEventListener("mousemove", handleMouseMove);
    document.addEventListener("mouseup", handleMouseUp);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isResizing]);

  const currentWidth = sidebarCollapsed ? COLLAPSED_WIDTH : sidebarWidth;

  return (
    <div ref={containerRef} className="flex h-screen w-screen overflow-hidden">
      {/* Fixed traffic-light-row icons — always at same position regardless of sidebar state */}
      <div
        className="pointer-events-none absolute left-0 top-0 z-40 flex items-center gap-1 pl-[76px] pr-2"
        style={{ height: 38 }}
      >
        {isSettingsPage ? (
          <motion.button
            whileTap={{ scale: 0.9 }}
            onClick={() => navigate("/")}
            className="pointer-events-auto rounded-md p-1 text-text-muted transition-colors hover:bg-sidebar-hover hover:text-text-primary"
            title="Back to projects"
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} size={16} />
          </motion.button>
        ) : (
          <>
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              className="pointer-events-auto rounded-md p-1 text-text-muted transition-colors hover:bg-sidebar-hover hover:text-text-primary"
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <HugeiconsIcon icon={SidebarLeft01Icon} size={16} />
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={handleAddProject}
              className="pointer-events-auto rounded-md p-1 text-text-muted transition-colors hover:bg-sidebar-hover hover:text-text-primary"
              title="Add project"
            >
              <HugeiconsIcon icon={Add01Icon} size={16} />
            </motion.button>
          </>
        )}
      </div>

      {/* Sidebar */}
      <motion.div
        className="relative flex-shrink-0"
        animate={{ width: currentWidth }}
        transition={{ duration: isResizing ? 0 : 0.25, ease: "easeOut" }}
      >
        {isSettingsPage ? (
          <SettingsSidebar collapsed={sidebarCollapsed} />
        ) : (
          <Sidebar collapsed={sidebarCollapsed} />
        )}

        {/* Resize handle */}
        {!sidebarCollapsed && (
          <div
            onMouseDown={handleMouseDown}
            className="group absolute right-0 top-0 z-30 h-full w-1.5 cursor-col-resize"
          >
            <div className={`h-full w-full transition-colors ${isResizing ? "bg-accent/30" : "group-hover:bg-accent/20"}`} />
          </div>
        )}
      </motion.div>

      {/* Main content area */}
      <div className="relative flex flex-1 flex-col overflow-hidden">
        {/* Drag region for window dragging (top strip) */}
        <div
          data-tauri-drag-region
          className="absolute inset-x-0 top-0 z-10 h-[38px]"
        />
        {/* Floating New Thread button */}
        <NewThreadButton />
        <main className="flex-1 overflow-hidden">{children}</main>
      </div>
    </div>
  );
}
