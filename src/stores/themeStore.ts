import { create } from "zustand";

type Theme = "light" | "dark";

interface ThemeStore {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
}

export const useThemeStore = create<ThemeStore>((set, get) => {
  // Read initial theme from localStorage
  const stored = localStorage.getItem("cloudcode-theme") as Theme | null;
  const initial: Theme = stored || "light";

  // Apply initial class
  if (initial === "dark") {
    document.documentElement.classList.add("dark");
  } else {
    document.documentElement.classList.remove("dark");
  }

  return {
    theme: initial,
    setTheme: (theme) => {
      localStorage.setItem("cloudcode-theme", theme);
      if (theme === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
      set({ theme });
    },
    toggleTheme: () => {
      const next = get().theme === "light" ? "dark" : "light";
      get().setTheme(next);
    },
  };
});
