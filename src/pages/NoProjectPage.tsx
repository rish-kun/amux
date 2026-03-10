import { HugeiconsIcon } from "@hugeicons/react";
import { FolderOpenIcon } from "@hugeicons/core-free-icons";
import { open } from "@tauri-apps/plugin-dialog";
import { useProjectStore } from "../stores/projectStore";

export function NoProjectPage() {
  const addProject = useProjectStore((s) => s.addProject);

  const handleSelectProject = async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "Select Project Directory",
    });

    if (selected && typeof selected === "string") {
      await addProject(selected);
    }
  };

  return (
    <div className="flex h-full flex-col items-center justify-center">
      <div className="text-center">
        <div className="mb-4 text-3xl font-bold text-text-primary">
          CloudCode
        </div>
        <p className="mb-8 text-sm text-text-muted">
          Select a project from the sidebar or add a new one.
        </p>
        <button
          onClick={handleSelectProject}
          className="flex items-center gap-2 rounded-xl bg-accent px-6 py-3 text-sm font-medium text-white transition-all duration-200 hover:bg-accent-hover active:scale-[0.98]"
        >
          <HugeiconsIcon icon={FolderOpenIcon} size={16} />
          Select Project
        </button>
      </div>
    </div>
  );
}
