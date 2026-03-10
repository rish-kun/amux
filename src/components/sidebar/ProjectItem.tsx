import { HugeiconsIcon } from "@hugeicons/react";
import { Folder01Icon, Cancel01Icon, Edit02Icon } from "@hugeicons/core-free-icons";
import { motion } from "motion/react";
import type { Project } from "../../lib/types";

interface ProjectItemProps {
  project: Project;
  isActive: boolean;
  onSelect: () => void;
  onRemove: () => void;
  onNewThread?: () => void;
}

export function ProjectItem({
  project,
  isActive,
  onSelect,
  onRemove,
  onNewThread,
}: ProjectItemProps) {
  return (
    <motion.div
      whileTap={{ scale: 0.98 }}
      onClick={onSelect}
      className={`group flex cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 transition-colors ${
        isActive
          ? "bg-sidebar-active text-text-primary"
          : "text-text-secondary hover:bg-sidebar-hover hover:text-text-primary"
      }`}
    >
      <HugeiconsIcon icon={Folder01Icon} size={14} className="flex-shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{project.name}</div>
        <div className="truncate text-xs text-text-muted">{project.path}</div>
      </div>
      <div className="flex flex-shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
        {onNewThread && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onNewThread();
            }}
            className="rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
            title="New thread"
          >
            <HugeiconsIcon icon={Edit02Icon} size={12} />
          </button>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/10"
          title="Remove project"
        >
          <HugeiconsIcon icon={Cancel01Icon} size={12} />
        </button>
      </div>
    </motion.div>
  );
}
