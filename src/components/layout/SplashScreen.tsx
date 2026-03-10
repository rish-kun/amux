import { HugeiconsIcon } from "@hugeicons/react";
import { FolderOpenIcon } from "@hugeicons/core-free-icons";
import { open } from "@tauri-apps/plugin-dialog";
import { useProjectStore } from "../../stores/projectStore";

export function SplashScreen() {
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
    <div className="flex h-screen w-screen flex-col items-center justify-center">
      <div className="animate-fade-in mb-8 flex flex-col items-center">
        <div className="mb-6 text-6xl font-bold tracking-tight text-text-primary">
          CloudCode
        </div>
        <p className="mb-12 max-w-md text-center text-text-secondary">
          A unified interface for AI coding agents.
          <br />
          Select a project to get started.
        </p>
        <button
          onClick={handleSelectProject}
          className="flex items-center gap-3 rounded-xl bg-accent px-8 py-4 text-base font-medium text-white shadow-sm transition-all duration-200 hover:bg-accent-hover hover:shadow-md active:scale-[0.98]"
        >
          <HugeiconsIcon icon={FolderOpenIcon} size={20} />
          Select Project
        </button>
      </div>
    </div>
  );
}
