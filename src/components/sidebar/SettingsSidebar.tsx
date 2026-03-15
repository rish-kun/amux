import { HugeiconsIcon } from "@hugeicons/react";
import { Settings01Icon, Sun01Icon, Moon02Icon } from "@hugeicons/core-free-icons";
import { motion } from "motion/react";
import { useThemeStore } from "../../stores/themeStore";

interface SettingsSidebarProps {
  collapsed: boolean;
}

const SETTINGS_SECTIONS = [
  { id: "appearance", label: "Appearance" },
  { id: "api-keys", label: "API Keys" },
  { id: "mcp-servers", label: "MCP Servers" },
  { id: "permissions", label: "Permissions" },
];

export function SettingsSidebar({ collapsed }: SettingsSidebarProps) {
  const { theme, toggleTheme } = useThemeStore();

  if (collapsed) {
    return (
      <div className="flex h-full flex-col items-center border-r border-black/[0.06] bg-sidebar-bg backdrop-blur-2xl dark:border-white/[0.08]">
        {/* Traffic light clearance */}
        <div data-tauri-drag-region className="w-full flex-shrink-0" style={{ height: 38 }} />

        <div className="flex flex-1 flex-col items-center pt-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-black/[0.04] text-text-muted dark:bg-white/[0.06]">
            <HugeiconsIcon icon={Settings01Icon} size={16} />
          </div>
        </div>

        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={toggleTheme}
          className="mb-3 rounded-lg p-2 text-text-muted transition-colors hover:bg-sidebar-hover hover:text-text-primary"
          title={theme === "light" ? "Dark mode" : "Light mode"}
        >
          <HugeiconsIcon icon={theme === "light" ? Moon02Icon : Sun01Icon} size={16} />
        </motion.button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col border-r border-black/[0.06] bg-sidebar-bg backdrop-blur-2xl dark:border-white/[0.08]">
      {/* Traffic light clearance */}
      <div data-tauri-drag-region className="w-full flex-shrink-0" style={{ height: 38 }} />

      {/* Header */}
      <div className="px-4 py-1.5">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
          Settings
        </span>
      </div>

      {/* Settings nav */}
      <div className="flex-1 overflow-y-auto px-2 pb-3">
        <div className="flex flex-col gap-0.5">
          {SETTINGS_SECTIONS.map((section) => (
            <motion.button
              key={section.id}
              whileTap={{ scale: 0.98 }}
              onClick={() => {
                const el = document.getElementById(section.id);
                el?.scrollIntoView({ behavior: "smooth" });
              }}
              className="rounded-lg px-3 py-1.5 text-left text-[13px] text-text-secondary transition-colors hover:bg-sidebar-hover hover:text-text-primary"
            >
              {section.label}
            </motion.button>
          ))}
        </div>
      </div>

      {/* Bottom bar: theme toggle */}
      <div className="flex items-center justify-between border-t border-black/[0.06] px-3 py-2 dark:border-white/[0.08]">
        <span className="text-xs text-text-muted">Theme</span>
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
