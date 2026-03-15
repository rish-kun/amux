import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon } from "@hugeicons/core-free-icons";
import { motion } from "motion/react";
import { useLocation } from "react-router-dom";
import { useProjectStore } from "../../stores/projectStore";
import { useSessionStore } from "../../stores/sessionStore";

export function NewThreadButton() {
  const activeProject = useProjectStore((s) => s.activeProject);
  const createSession = useSessionStore((s) => s.createSession);
  const location = useLocation();
  const isSettingsPage = location.pathname === "/settings";

  if (!activeProject || isSettingsPage) return null;

  const handleNewThread = async () => {
    await createSession(activeProject.id, "claude-code");
  };

  return (
    <motion.button
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      whileTap={{ scale: 0.95 }}
      whileHover={{ scale: 1.02 }}
      onClick={handleNewThread}
      className="absolute right-4 top-2.5 z-20 flex items-center gap-1.5 rounded-lg border border-black/[0.06] bg-white/70 px-3 py-1.5 text-xs font-medium text-text-secondary shadow-sm backdrop-blur-xl transition-colors hover:bg-white/90 hover:text-text-primary dark:border-white/[0.08] dark:bg-white/[0.06] dark:hover:bg-white/[0.1]"
    >
      <HugeiconsIcon icon={Add01Icon} size={14} />
      New thread
    </motion.button>
  );
}
