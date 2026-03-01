import { useEffect } from "react";
import { Outlet } from "react-router-dom";
import { useAppStore } from "@/stores/app-store";
import { MainLayout } from "@/components/layout/main-layout";

export function AppShell() {
  const { theme, setupComplete, isLoading, initializeApp } = useAppStore();

  useEffect(() => {
    initializeApp();
  }, [initializeApp]);

  useEffect(() => {
    const root = document.documentElement;

    // Reset theme classes
    root.classList.remove("dark", "glass");

    if (theme === "dark") {
      root.classList.add("dark");
    } else if (theme === "glass") {
      root.classList.add("dark", "glass");
    } else if (theme === "light") {
      // Already removed above
    } else {
      // system
      const prefersDark = window.matchMedia(
        "(prefers-color-scheme: dark)"
      ).matches;
      if (prefersDark) {
        root.classList.add("dark");
      }

      const handler = (e: MediaQueryListEvent) => {
        root.classList.remove("dark");
        if (e.matches) {
          root.classList.add("dark");
        }
      };

      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", handler);
      return () => mq.removeEventListener("change", handler);
    }
  }, [theme]);

  if (isLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-muted border-t-primary" />
          <p className="text-sm text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!setupComplete) {
    return <Outlet />;
  }

  return (
    <MainLayout>
      <Outlet />
    </MainLayout>
  );
}
