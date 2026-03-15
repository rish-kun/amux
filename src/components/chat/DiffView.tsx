import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, ArrowRight01Icon, FileEditIcon } from "@hugeicons/core-free-icons";
import { motion, AnimatePresence } from "motion/react";

interface DiffViewProps {
  filePath: string;
  hunks: string;
}

export function DiffView({ filePath, hunks }: DiffViewProps) {
  const [expanded, setExpanded] = useState(true);

  const lines = hunks.split("\n");

  return (
    <div className="my-2 overflow-hidden rounded-lg border border-black/[0.08] dark:border-white/[0.08]">
      <motion.button
        whileTap={{ scale: 0.995 }}
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center gap-2 bg-black/[0.03] px-3 py-2 text-left transition-colors hover:bg-black/[0.06] dark:bg-white/[0.04] dark:hover:bg-white/[0.07]"
      >
        {expanded ? <HugeiconsIcon icon={ArrowDown01Icon} size={14} /> : <HugeiconsIcon icon={ArrowRight01Icon} size={14} />}
        <HugeiconsIcon icon={FileEditIcon} size={14} className="text-text-muted" />
        <span className="truncate text-xs font-medium text-text-secondary">
          {filePath}
        </span>
      </motion.button>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div className="overflow-x-auto bg-surface-primary font-mono text-xs">
              {lines.map((line, i) => {
                let bgClass = "";
                let textClass = "text-text-primary";

                if (line.startsWith("+")) {
                  bgClass = "bg-green-500/10";
                  textClass = "text-green-700 dark:text-green-400";
                } else if (line.startsWith("-")) {
                  bgClass = "bg-red-500/10";
                  textClass = "text-red-700 dark:text-red-400";
                } else if (line.startsWith("@@")) {
                  bgClass = "bg-blue-500/10";
                  textClass = "text-blue-700 dark:text-blue-400";
                }

                return (
                  <div
                    key={i}
                    className={`px-3 py-0.5 ${bgClass} ${textClass} whitespace-pre`}
                  >
                    {line}
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
