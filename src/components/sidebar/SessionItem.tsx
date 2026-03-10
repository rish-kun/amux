import { HugeiconsIcon } from "@hugeicons/react";
import { Message01Icon, Archive01Icon, Delete01Icon } from "@hugeicons/core-free-icons";
import { motion } from "motion/react";
import type { Session } from "../../lib/types";

interface SessionItemProps {
  session: Session;
  isActive: boolean;
  onSelect: () => void;
  onArchive: () => void;
  onDelete: () => void;
}

export function SessionItem({
  session,
  isActive,
  onSelect,
  onArchive,
  onDelete,
}: SessionItemProps) {
  const title = session.title || "New Thread";
  const timeAgo = getRelativeTime(session.updated_at);

  return (
    <motion.div
      initial={{ opacity: 0, x: -4 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.15 }}
      whileTap={{ scale: 0.98 }}
      onClick={onSelect}
      className={`group flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1 transition-colors ${
        isActive
          ? "bg-sidebar-active text-text-primary"
          : "text-text-secondary hover:bg-sidebar-hover hover:text-text-primary"
      }`}
    >
      <HugeiconsIcon icon={Message01Icon} size={13} className="flex-shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-xs">{title}</div>
        <div className="flex items-center gap-1 text-[10px] text-text-muted">
          <span>{session.agent_harness}</span>
          <span>·</span>
          <span>{timeAgo}</span>
        </div>
      </div>
      <div className="flex flex-shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
        <button
          onClick={(e) => {
            e.stopPropagation();
            onArchive();
          }}
          className="rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
          title="Archive"
        >
          <HugeiconsIcon icon={Archive01Icon} size={11} />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
          title="Delete"
        >
          <HugeiconsIcon icon={Delete01Icon} size={11} />
        </button>
      </div>
    </motion.div>
  );
}

function getRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return "now";
  if (diffMin < 60) return `${diffMin}m`;
  if (diffHour < 24) return `${diffHour}h`;
  if (diffDay < 7) return `${diffDay}d`;
  if (diffDay < 30) return `${Math.floor(diffDay / 7)}w`;
  return `${Math.floor(diffDay / 30)}mo`;
}
