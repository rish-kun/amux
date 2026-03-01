import { lazy, Suspense } from "react";
import { createBrowserRouter } from "react-router-dom";
import { AppShell } from "@/components/layout";

const ChatPage = lazy(() => import("@/pages/chat"));
const SettingsPage = lazy(() => import("@/pages/settings"));
const ModelsPage = lazy(() => import("@/pages/models"));
const McpsPage = lazy(() => import("@/pages/mcps"));
const SkillsPage = lazy(() => import("@/pages/skills"));
const SetupWizard = lazy(() => import("@/pages/setup"));

function PageLoader() {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-muted border-t-primary" />
    </div>
  );
}

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      {
        path: "/",
        element: (
          <Suspense fallback={<PageLoader />}>
            <ChatPage />
          </Suspense>
        ),
      },
      {
        path: "/chat/:sessionId",
        element: (
          <Suspense fallback={<PageLoader />}>
            <ChatPage />
          </Suspense>
        ),
      },
      {
        path: "/settings",
        element: (
          <Suspense fallback={<PageLoader />}>
            <SettingsPage />
          </Suspense>
        ),
      },
      {
        path: "/models",
        element: (
          <Suspense fallback={<PageLoader />}>
            <ModelsPage />
          </Suspense>
        ),
      },
      {
        path: "/mcps",
        element: (
          <Suspense fallback={<PageLoader />}>
            <McpsPage />
          </Suspense>
        ),
      },
      {
        path: "/skills",
        element: (
          <Suspense fallback={<PageLoader />}>
            <SkillsPage />
          </Suspense>
        ),
      },
      {
        path: "/usage",
        lazy: async () => {
          const { default: UsagePage } = await import("./pages/usage");
          return { Component: UsagePage };
        },
      },
      {
        path: "/orchestrator",
        lazy: async () => {
          const { default: OrchestratorPage } = await import("./pages/orchestrator");
          return { Component: OrchestratorPage };
        },
      },
      {
        path: "/setup",
        element: (
          <Suspense fallback={<PageLoader />}>
            <SetupWizard />
          </Suspense>
        ),
      },
    ],
  },
]);
