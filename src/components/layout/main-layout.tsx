import { useEffect, useCallback, useRef, useState } from "react";
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from "@/components/ui/resizable";
import { useAppStore } from "@/stores/app-store";
import { useChatStore } from "@/stores/chat-store";
import { Sidebar } from "@/components/layout/sidebar";
import { FileTree } from "@/components/file-tree";
import { NotificationPanel, NotificationTrigger } from "@/components/chat/notification-panel";
import type { PanelImperativeHandle } from "react-resizable-panels";

interface MainLayoutProps {
  children: React.ReactNode;
}

export function MainLayout({ children }: MainLayoutProps) {
  const { panelMode, sidebarCollapsed, toggleSidebar, togglePanelMode } =
    useAppStore();
  const pendingPermissions = useChatStore((s) => s.pendingPermissions);
  const sidebarPanelRef = useRef<PanelImperativeHandle | null>(null);
  const [notificationPanelOpen, setNotificationPanelOpen] = useState(false);

  // Sync collapse state with panel ref
  useEffect(() => {
    const panel = sidebarPanelRef.current;
    if (!panel) return;
    if (sidebarCollapsed && !panel.isCollapsed()) {
      panel.collapse();
    } else if (!sidebarCollapsed && panel.isCollapsed()) {
      panel.expand();
    }
  }, [sidebarCollapsed]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key === "b") {
        e.preventDefault();
        toggleSidebar();
      }
      if (mod && e.key === "e") {
        e.preventDefault();
        togglePanelMode();
      }
    },
    [toggleSidebar, togglePanelMode]
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background">
      {/* Skip to main content — accessibility */}
      <a href="#main-content" className="skip-to-content">
        Skip to main content
      </a>

      <ResizablePanelGroup orientation="horizontal" id="main-layout">
        {/* Sidebar panel */}
        <ResizablePanel
          panelRef={sidebarPanelRef}
          defaultSize={20}
          minSize={15}
          maxSize={30}
          collapsedSize={3}
          collapsible
          onResize={(size) => {
            const isNowCollapsed = size.asPercentage <= 3;
            if (isNowCollapsed && !sidebarCollapsed) {
              toggleSidebar();
            } else if (!isNowCollapsed && sidebarCollapsed) {
              toggleSidebar();
            }
          }}
        >
          <Sidebar />
        </ResizablePanel>

        <ResizableHandle className="w-px bg-border hover:bg-primary/20 transition-colors" />

        {/* File tree panel (three-panel mode only) */}
        {panelMode === "three-panel" && (
          <>
            <ResizablePanel defaultSize={18} minSize={10} maxSize={30}>
              <FileTree />
            </ResizablePanel>
            <ResizableHandle className="w-px bg-border hover:bg-primary/20 transition-colors" />
          </>
        )}

        {/* Main content panel */}
        <ResizablePanel
          defaultSize={panelMode === "three-panel" ? 62 : 80}
          minSize={40}
        >
          <main id="main-content" role="main" className="relative h-full flex flex-col">
            {/* Notification trigger in top-right */}
            <div className="absolute top-2 right-3 z-10">
              <NotificationTrigger
                onClick={() => setNotificationPanelOpen(!notificationPanelOpen)}
                count={pendingPermissions.length}
              />
            </div>
            {children}
          </main>
        </ResizablePanel>
      </ResizablePanelGroup>

      {/* Notification panel overlay */}
      <NotificationPanel
        open={notificationPanelOpen}
        onOpenChange={setNotificationPanelOpen}
      />

      {/* Backdrop when panel is open */}
      {notificationPanelOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/20"
          onClick={() => setNotificationPanelOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setNotificationPanelOpen(false);
          }}
          role="button"
          tabIndex={-1}
          aria-label="Close notification panel"
        />
      )}
    </div>
  );
}
