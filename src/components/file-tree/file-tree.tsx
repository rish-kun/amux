"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { readDir } from "@tauri-apps/plugin-fs";
import { useProjectsStore } from "@/stores/projects-store";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Folder,
  FolderOpen,
  File,
  FileCode,
  FileText,
  FileJson,
  FileImage,
  ChevronRight,
  Copy,
  MoreHorizontal,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface DirEntry {
  name: string;
  isDirectory: boolean;
  isFile: boolean;
  isSymlink: boolean;
}

const IGNORE_PATTERNS = new Set([
  "node_modules",
  ".git",
  "dist",
  "target",
  "__pycache__",
  ".DS_Store",
]);

const CODE_EXTENSIONS = new Set([
  "ts",
  "tsx",
  "js",
  "jsx",
  "py",
  "rs",
  "go",
  "java",
  "c",
  "cpp",
  "h",
  "hpp",
  "css",
  "scss",
  "html",
  "vue",
  "svelte",
]);

const TEXT_EXTENSIONS = new Set(["md", "txt", "mdx", "rst", "log"]);
const JSON_EXTENSIONS = new Set(["json", "yaml", "yml", "toml"]);
const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "gif", "svg", "webp", "ico"]);

function getFileIcon(name: string, isDirectory: boolean) {
  if (isDirectory) return { Icon: Folder, IconOpen: FolderOpen };

  const ext = name.split(".").pop()?.toLowerCase() || "";

  if (CODE_EXTENSIONS.has(ext)) return { Icon: FileCode, IconOpen: FileCode };
  if (TEXT_EXTENSIONS.has(ext)) return { Icon: FileText, IconOpen: FileText };
  if (JSON_EXTENSIONS.has(ext)) return { Icon: FileJson, IconOpen: FileJson };
  if (IMAGE_EXTENSIONS.has(ext)) return { Icon: FileImage, IconOpen: FileImage };

  return { Icon: File, IconOpen: File };
}

interface TreeNodeProps {
  entry: DirEntry & { path: string };
  depth: number;
  expandedDirs: Set<string>;
  onToggle: (path: string) => void;
  childrenCache: Record<string, DirEntry[]>;
  loading: Set<string>;
  search: string;
  projectPath: string;
}

function TreeNode({
  entry,
  depth,
  expandedDirs,
  onToggle,
  childrenCache,
  loading,
  search,
  projectPath,
}: TreeNodeProps) {
  const isExpanded = expandedDirs.has(entry.path);
  const isLoading = loading.has(entry.path);
  const { Icon, IconOpen } = getFileIcon(entry.name, entry.isDirectory);

  const childEntries = childrenCache[entry.path];

  const filteredChildren = useMemo(() => {
    if (!childEntries || !search) return childEntries;
    return childEntries.filter((child) =>
      child.name.toLowerCase().includes(search.toLowerCase())
    );
  }, [childEntries, search]);

  const handleClick = () => {
    if (entry.isDirectory) {
      onToggle(entry.path);
    }
  };

  const copyPath = (absolute: boolean) => {
    const path = absolute
      ? entry.path
      : entry.path.replace(projectPath, "").replace(/^[\\/]/, "");
    navigator.clipboard.writeText(path);
  };

  return (
    <div>
      <div
        className={`flex items-center gap-1 py-1 px-2 hover:bg-accent rounded-sm cursor-pointer group`}
        style={{ paddingLeft: `${depth * 16 + 8}px` }}
        onClick={handleClick}
      >
        {entry.isDirectory && (
          <ChevronRight
            className={`w-4 h-4 transition-transform ${
              isExpanded ? "rotate-90" : ""
            }`}
          />
        )}
        {!entry.isDirectory && <div className="w-4" />}
        {entry.isDirectory ? (
          isExpanded ? (
            <IconOpen className="w-4 h-4 text-yellow-500" />
          ) : (
            <Icon className="w-4 h-4 text-yellow-500" />
          )
        ) : (
          <Icon className="w-4 h-4 text-muted-foreground" />
        )}
        <span className="text-sm truncate flex-1">{entry.name}</span>
        {isLoading && (
          <span className="text-xs text-muted-foreground animate-pulse">
            loading...
          </span>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 opacity-0 group-hover:opacity-100"
              onClick={(e) => e.stopPropagation()}
            >
              <MoreHorizontal className="w-4 h-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onClick={() => copyPath(true)}>
              <Copy className="w-4 h-4 mr-2" />
              Copy Path
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => copyPath(false)}>
              <Copy className="w-4 h-4 mr-2" />
              Copy Relative Path
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {entry.isDirectory &&
        isExpanded &&
        filteredChildren &&
        filteredChildren.length > 0 &&
        filteredChildren.map((child) => {
          const childPath =
            entry.path + (entry.path.endsWith("/") ? "" : "/") + child.name;
          return (
            <TreeNode
              key={child.name}
              entry={{ ...child, path: childPath }}
              depth={depth + 1}
              expandedDirs={expandedDirs}
              onToggle={onToggle}
              childrenCache={childrenCache}
              loading={loading}
              search={search}
              projectPath={projectPath}
            />
          );
        })}
    </div>
  );
}

export function FileTree() {
  const { projects, activeProjectId } = useProjectsStore();
  const activeProject = projects.find((p) => p.id === activeProjectId);

  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(new Set());
  const [childrenCache, setChildrenCache] = useState<Record<string, DirEntry[]>>({});
  const [loading, setLoading] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");

  const loadDirectory = useCallback(
    async (path: string) => {
      if (childrenCache[path] || loading.has(path)) return;

      setLoading((prev) => new Set(prev).add(path));

      try {
        const entries = await readDir(path);
        const filtered = entries
          .filter((entry) => !IGNORE_PATTERNS.has(entry.name))
          .sort((a, b) => {
            if (a.isDirectory && !b.isDirectory) return -1;
            if (!a.isDirectory && b.isDirectory) return 1;
            return a.name.localeCompare(b.name);
          });

        setChildrenCache((prev) => ({ ...prev, [path]: filtered }));
      } catch (error) {
        console.error("Failed to read directory:", error);
      } finally {
        setLoading((prev) => {
          const next = new Set(prev);
          next.delete(path);
          return next;
        });
      }
    },
    [childrenCache, loading]
  );

  const handleToggle = useCallback(
    async (path: string) => {
      if (expandedDirs.has(path)) {
        setExpandedDirs((prev) => {
          const next = new Set(prev);
          next.delete(path);
          return next;
        });
      } else {
        setExpandedDirs((prev) => new Set(prev).add(path));
        await loadDirectory(path);
      }
    },
    [expandedDirs, loadDirectory]
  );

  useEffect(() => {
    if (activeProject?.path) {
      loadDirectory(activeProject.path);
      setExpandedDirs(new Set([activeProject.path]));
    }
  }, [activeProject?.path, loadDirectory]);

  if (!activeProject) {
    return (
      <div className="h-full bg-card p-4 text-sm text-muted-foreground">
        No project selected
      </div>
    );
  }

  const rootChildren = childrenCache[activeProject.path] || [];

  return (
    <div className="h-full bg-card flex flex-col">
      <div className="p-2">
        <Input
          placeholder="Filter files..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-8 text-sm"
        />
      </div>
      <ScrollArea className="flex-1">
        {rootChildren.map((entry) => {
          const entryPath =
            activeProject.path +
            (activeProject.path.endsWith("/") ? "" : "/") +
            entry.name;
          return (
            <TreeNode
              key={entry.name}
              entry={{ ...entry, path: entryPath }}
              depth={0}
              expandedDirs={expandedDirs}
              onToggle={handleToggle}
              childrenCache={childrenCache}
              loading={loading}
              search={search}
              projectPath={activeProject.path}
            />
          );
        })}
      </ScrollArea>
    </div>
  );
}
