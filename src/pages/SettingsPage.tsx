import { motion } from "motion/react";
import { useThemeStore } from "../stores/themeStore";

export function SettingsPage() {
  const { theme, setTheme } = useThemeStore();

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl px-6 py-8">
        <motion.h1
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="mb-8 text-xl font-semibold tracking-tight text-text-primary"
        >
          Settings
        </motion.h1>

        {/* Appearance Section */}
        <motion.section
          id="appearance"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.05 }}
          className="mb-8"
        >
          <h2 className="mb-4 text-sm font-semibold text-text-primary">
            Appearance
          </h2>
          <div className="rounded-xl border border-black/[0.06] bg-surface-secondary p-5 dark:border-white/[0.08]">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-[13px] font-medium text-text-primary">Theme</div>
                <div className="text-xs text-text-muted">Choose light or dark mode</div>
              </div>
              <div className="flex gap-1 rounded-lg bg-black/[0.05] p-0.5 dark:bg-white/[0.08]">
                <button
                  onClick={() => setTheme("light")}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-all ${
                    theme === "light"
                      ? "bg-white text-text-primary shadow-sm dark:bg-white/20 dark:text-white"
                      : "text-text-muted hover:text-text-secondary"
                  }`}
                >
                  Light
                </button>
                <button
                  onClick={() => setTheme("dark")}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-all ${
                    theme === "dark"
                      ? "bg-white text-text-primary shadow-sm dark:bg-white/20 dark:text-white"
                      : "text-text-muted hover:text-text-secondary"
                  }`}
                >
                  Dark
                </button>
              </div>
            </div>
          </div>
        </motion.section>

        {/* API Keys Section */}
        <motion.section
          id="api-keys"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1 }}
          className="mb-8"
        >
          <h2 className="mb-4 text-sm font-semibold text-text-primary">
            API Keys
          </h2>
          <div className="rounded-xl border border-black/[0.06] bg-surface-secondary p-5 dark:border-white/[0.08]">
            <p className="text-[13px] text-text-muted">
              API key management will be available in a future update.
            </p>
          </div>
        </motion.section>

        {/* MCP Servers Section */}
        <motion.section
          id="mcp-servers"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.15 }}
          className="mb-8"
        >
          <h2 className="mb-4 text-sm font-semibold text-text-primary">
            MCP Servers
          </h2>
          <div className="rounded-xl border border-black/[0.06] bg-surface-secondary p-5 dark:border-white/[0.08]">
            <p className="text-[13px] text-text-muted">
              MCP server configuration will be available in a future update.
            </p>
          </div>
        </motion.section>

        {/* Permissions Section */}
        <motion.section
          id="permissions"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.2 }}
          className="mb-8"
        >
          <h2 className="mb-4 text-sm font-semibold text-text-primary">
            Permissions
          </h2>
          <div className="rounded-xl border border-black/[0.06] bg-surface-secondary p-5 dark:border-white/[0.08]">
            <p className="text-[13px] text-text-muted">
              Permission policy configuration will be available in a future
              update.
            </p>
          </div>
        </motion.section>
      </div>
    </div>
  );
}
