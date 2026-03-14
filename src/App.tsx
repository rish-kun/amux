import { useEffect } from "react";
import { Routes, Route } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { SplashScreen } from "./components/layout/SplashScreen";
import { ChatPage } from "./pages/ChatPage";
import { NoProjectPage } from "./pages/NoProjectPage";
import { SettingsPage } from "./pages/SettingsPage";
import { useProjectStore } from "./stores/projectStore";
import { useSessionStore } from "./stores/sessionStore";
import { useMessageStore } from "./stores/messageStore";
import { useAgentConfigStore } from "./stores/agentConfigStore";

function App() {
  const { projects, activeProject, loading, loadProjects } = useProjectStore();
  const { activeSession, loadSessions } = useSessionStore();
  const { loadMessages, clearMessages } = useMessageStore();
  const loadAvailableAgents = useAgentConfigStore((s) => s.loadAvailableAgents);

  // Load projects and detect agents on mount
  useEffect(() => {
    loadProjects();
    loadAvailableAgents();
  }, [loadProjects, loadAvailableAgents]);

  // Load sessions when active project changes
  useEffect(() => {
    if (activeProject) {
      loadSessions(activeProject.id);
    }
  }, [activeProject?.id, loadSessions]);

  // Load messages when active session changes
  useEffect(() => {
    if (activeSession) {
      loadMessages(activeSession.id);
    } else {
      clearMessages();
    }
  }, [activeSession?.id, loadMessages, clearMessages]);

  // Show loading state
  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-surface-primary">
        <div className="text-text-muted">Loading...</div>
      </div>
    );
  }

  // First launch — no projects at all
  if (projects.length === 0) {
    return <SplashScreen />;
  }

  // Main app with shell
  return (
    <AppShell>
      <Routes>
        <Route
          path="/"
          element={activeProject ? <ChatPage /> : <NoProjectPage />}
        />
        <Route path="/settings" element={<SettingsPage />} />
      </Routes>
    </AppShell>
  );
}

export default App;
