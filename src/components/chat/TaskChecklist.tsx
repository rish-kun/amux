import { HugeiconsIcon } from "@hugeicons/react";
import { CheckmarkSquare02Icon, SquareIcon } from "@hugeicons/core-free-icons";
import { motion, AnimatePresence } from "motion/react";
import type { ChecklistMetadata } from "../../lib/types";

interface TaskChecklistProps {
  metadata: ChecklistMetadata;
}

export function TaskChecklist({ metadata }: TaskChecklistProps) {
  const completedCount = metadata.items.filter((item) => item.completed).length;
  const totalCount = metadata.items.length;
  const progressPercentage = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="rounded-lg border border-black/[0.08] dark:border-white/[0.08] bg-surface-secondary p-3"
    >
      <div className="mb-3">
        <div className="text-xs font-medium text-text-secondary">
          {completedCount} of {totalCount} todos completed
        </div>
        <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.06]">
          <motion.div
            className="h-full bg-green-500"
            initial={{ width: 0 }}
            animate={{ width: `${progressPercentage}%` }}
            transition={{ duration: 0.4, ease: "easeOut" }}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <AnimatePresence mode="popLayout">
          {metadata.items.map((item) => (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 4 }}
              transition={{ duration: 0.2 }}
              className="flex items-center gap-2"
            >
              <motion.div
                initial={false}
                animate={{ scale: item.completed ? [1, 1.2, 1] : 1 }}
                transition={{ type: "spring", stiffness: 500, damping: 30 }}
              >
                <HugeiconsIcon
                  icon={item.completed ? CheckmarkSquare02Icon : SquareIcon}
                  size={14}
                  className={item.completed ? "text-green-500" : "text-text-muted"}
                />
              </motion.div>
              <span
                className={`text-xs ${
                  item.completed
                    ? "line-through text-text-muted"
                    : "text-text-primary"
                }`}
              >
                {item.text}
              </span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}