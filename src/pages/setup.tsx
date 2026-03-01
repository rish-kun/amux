import { useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { open } from "@tauri-apps/plugin-dialog";
import {
  listApiKeys,
  setApiKey,
  detectAgents,
  addAgent,
  addProject,
  setSetting,
} from "@/lib/commands";
import { useAppStore } from "@/stores/app-store";
import type { Agent, ApiKey, CreateAgent } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import {
  Sparkles,
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  Check,
  Loader2,
  Search,
  FolderOpen,
  Plus,
  ChevronDown,
  ChevronUp,
  Zap,
  Shield,
  Layers,
  CheckCircle2,
} from "lucide-react";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STEPS = ["Welcome", "API Keys", "Agents", "Project", "Complete"] as const;
const TOTAL_STEPS = STEPS.length;

const PROVIDERS = [
  { id: "anthropic", name: "Anthropic", placeholder: "sk-ant-..." },
  { id: "openai", name: "OpenAI", placeholder: "sk-..." },
  { id: "google", name: "Google (Gemini)", placeholder: "AIza..." },
  { id: "github", name: "GitHub", placeholder: "ghp_..." },
] as const;

// ---------------------------------------------------------------------------
// Step Indicator
// ---------------------------------------------------------------------------

function StepIndicator({ current, total }: { current: number; total: number }) {
  return (
    <div className="flex items-center justify-center gap-2 mb-8">
      {Array.from({ length: total }, (_, i) => (
        <div key={i} className="flex items-center gap-2">
          <div
            className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-medium transition-colors ${
              i === current
                ? "bg-primary text-primary-foreground"
                : i < current
                  ? "bg-primary/20 text-primary"
                  : "bg-muted text-muted-foreground"
            }`}
          >
            {i < current ? <Check className="size-3.5" /> : i + 1}
          </div>
          {i < total - 1 && (
            <div
              className={`h-px w-8 transition-colors ${
                i < current ? "bg-primary/40" : "bg-border"
              }`}
            />
          )}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 0 — Welcome
// ---------------------------------------------------------------------------

function WelcomeStep({
  onNext,
  onSkip,
}: {
  onNext: () => void;
  onSkip: () => void;
}) {
  return (
    <>
      <CardHeader className="items-center text-center">
        <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/10">
          <Sparkles className="size-10 text-primary" />
        </div>
        <CardTitle className="text-2xl">Welcome to CloudCode</CardTitle>
        <CardDescription className="text-base">
          Your universal AI coding agent manager
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="mx-auto max-w-sm space-y-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10">
              <Zap className="size-3.5 text-primary" />
            </div>
            <p className="text-sm text-muted-foreground">
              Manage multiple AI coding agents from a single interface
            </p>
          </div>
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10">
              <Shield className="size-3.5 text-primary" />
            </div>
            <p className="text-sm text-muted-foreground">
              Securely store API keys and control agent permissions
            </p>
          </div>
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10">
              <Layers className="size-3.5 text-primary" />
            </div>
            <p className="text-sm text-muted-foreground">
              Organize projects and track usage across providers
            </p>
          </div>
        </div>
      </CardContent>
      <CardFooter className="flex flex-col gap-3">
        <Button className="w-full" size="lg" onClick={onNext}>
          Get Started
          <ArrowRight />
        </Button>
        <button
          onClick={onSkip}
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          Skip Setup
        </button>
      </CardFooter>
    </>
  );
}

// ---------------------------------------------------------------------------
// Step 1 — API Keys
// ---------------------------------------------------------------------------

interface ApiKeyRowProps {
  provider: (typeof PROVIDERS)[number];
  saved: boolean;
  onSave: (provider: string, key: string) => Promise<void>;
}

function ApiKeyRow({ provider, saved, onSave }: ApiKeyRowProps) {
  const [value, setValue] = useState("");
  const [visible, setVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (!value.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(provider.id, value.trim());
      setValue("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save key");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-3">
        <span className="w-32 text-sm font-medium shrink-0">
          {provider.name}
        </span>
        <div className="relative flex-1">
          <Input
            type={visible ? "text" : "password"}
            placeholder={provider.placeholder}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSave();
            }}
            disabled={saving}
          />
          <button
            type="button"
            onClick={() => setVisible(!visible)}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
            tabIndex={-1}
          >
            {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        <Button
          size="sm"
          variant={saved ? "secondary" : "default"}
          onClick={handleSave}
          disabled={saving || !value.trim()}
        >
          {saving ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : saved ? (
            <Check className="size-3.5" />
          ) : (
            "Save"
          )}
        </Button>
        {saved && (
          <Badge
            variant="secondary"
            className="bg-green-500/10 text-green-600 dark:text-green-400"
          >
            <Check className="size-3" />
            Saved
          </Badge>
        )}
      </div>
      {error && <p className="text-xs text-destructive ml-35">{error}</p>}
    </div>
  );
}

function ApiKeysStep({
  savedProviders,
  onSaveKey,
  onBack,
  onNext,
  onSkip,
}: {
  savedProviders: Set<string>;
  onSaveKey: (provider: string, key: string) => Promise<void>;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
}) {
  return (
    <>
      <CardHeader>
        <CardTitle className="text-xl">Configure API Keys</CardTitle>
        <CardDescription>
          Add your API keys for the AI providers you use
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {PROVIDERS.map((provider) => (
          <ApiKeyRow
            key={provider.id}
            provider={provider}
            saved={savedProviders.has(provider.id)}
            onSave={onSaveKey}
          />
        ))}
      </CardContent>
      <Separator />
      <CardFooter className="flex justify-between">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft />
          Back
        </Button>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onSkip}>
            Skip
          </Button>
          <Button onClick={onNext}>
            Next
            <ArrowRight />
          </Button>
        </div>
      </CardFooter>
    </>
  );
}

// ---------------------------------------------------------------------------
// Step 2 — Agent Detection
// ---------------------------------------------------------------------------

function AgentDetectionStep({
  agents,
  onScan,
  scanning,
  scanned,
  onAddAgent,
  onBack,
  onNext,
}: {
  agents: Agent[];
  onScan: () => Promise<void>;
  scanning: boolean;
  scanned: boolean;
  onAddAgent: (agent: CreateAgent) => Promise<void>;
  onBack: () => void;
  onNext: () => void;
}) {
  const [showManual, setShowManual] = useState(false);
  const [manualName, setManualName] = useState("");
  const [manualPath, setManualPath] = useState("");
  const [addingAgent, setAddingAgent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAddManual = async () => {
    if (!manualName.trim() || !manualPath.trim()) return;
    setAddingAgent(true);
    setError(null);
    try {
      await onAddAgent({
        id: manualName.trim().toLowerCase().replace(/\s+/g, "-"),
        display_name: manualName.trim(),
        cli_path: manualPath.trim(),
        acp_command: null,
        config_path: null,
        config_format: null,
      });
      setManualName("");
      setManualPath("");
      setShowManual(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add agent");
    } finally {
      setAddingAgent(false);
    }
  };

  return (
    <>
      <CardHeader>
        <CardTitle className="text-xl">Detect AI Agents</CardTitle>
        <CardDescription>
          We'll scan your system for installed CLI agents
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Button
          onClick={onScan}
          disabled={scanning}
          variant={scanned ? "outline" : "default"}
          className="w-full"
        >
          {scanning ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Scanning...
            </>
          ) : scanned ? (
            <>
              <Search className="size-4" />
              Scan Again
            </>
          ) : (
            <>
              <Search className="size-4" />
              Scan for Agents
            </>
          )}
        </Button>

        {scanned && agents.length === 0 && (
          <p className="text-center text-sm text-muted-foreground py-4">
            No agents detected. You can add one manually below.
          </p>
        )}

        {agents.length > 0 && (
          <div className="space-y-2">
            {agents.map((agent) => (
              <div
                key={agent.id}
                className="flex items-center justify-between rounded-lg border p-3"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">{agent.display_name}</p>
                  <p className="text-xs text-muted-foreground font-mono">
                    {agent.cli_path}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {agent.version && (
                    <Badge variant="outline" className="font-mono text-xs">
                      v{agent.version}
                    </Badge>
                  )}
                  <Badge
                    variant="secondary"
                    className={
                      agent.is_available
                        ? "bg-green-500/10 text-green-600 dark:text-green-400"
                        : "bg-yellow-500/10 text-yellow-600 dark:text-yellow-400"
                    }
                  >
                    {agent.is_available ? "Available" : "Unavailable"}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}

        <Separator />

        <div>
          <button
            onClick={() => setShowManual(!showManual)}
            className="flex w-full items-center justify-between text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <span className="flex items-center gap-2">
              <Plus className="size-4" />
              Manually add an agent
            </span>
            {showManual ? (
              <ChevronUp className="size-4" />
            ) : (
              <ChevronDown className="size-4" />
            )}
          </button>

          {showManual && (
            <div className="mt-3 space-y-3">
              <Input
                placeholder="Agent name (e.g. Claude Code)"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
              />
              <Input
                placeholder="CLI path (e.g. /usr/local/bin/claude)"
                value={manualPath}
                onChange={(e) => setManualPath(e.target.value)}
              />
              {error && <p className="text-xs text-destructive">{error}</p>}
              <Button
                size="sm"
                onClick={handleAddManual}
                disabled={
                  addingAgent || !manualName.trim() || !manualPath.trim()
                }
              >
                {addingAgent ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Plus className="size-3.5" />
                )}
                Add Agent
              </Button>
            </div>
          )}
        </div>
      </CardContent>
      <Separator />
      <CardFooter className="flex justify-between">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft />
          Back
        </Button>
        <Button onClick={onNext}>
          Next
          <ArrowRight />
        </Button>
      </CardFooter>
    </>
  );
}

// ---------------------------------------------------------------------------
// Step 3 — Project Selection
// ---------------------------------------------------------------------------

function ProjectStep({
  selectedPath,
  selectedName,
  onBrowse: handleBrowse,
  projectAdded,
  onBack,
  onFinish,
  onSkip,
}: {
  selectedPath: string | null;
  selectedName: string | null;
  onBrowse: () => Promise<void>;
  projectAdded: boolean;
  onBack: () => void;
  onFinish: () => void;
  onSkip: () => void;
}) {
  return (
    <>
      <CardHeader>
        <CardTitle className="text-xl">Add Your First Project</CardTitle>
        <CardDescription>
          Select a project directory to get started
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <button
          onClick={handleBrowse}
          className="flex w-full flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-10 text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors"
        >
          <FolderOpen className="size-10" />
          <span className="text-sm font-medium">
            {selectedPath ? "Change folder" : "Browse for a project folder"}
          </span>
        </button>

        {selectedPath && (
          <div className="flex items-center justify-between rounded-lg border bg-muted/50 p-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-sm font-medium truncate">{selectedName}</p>
              <p className="text-xs text-muted-foreground font-mono truncate">
                {selectedPath}
              </p>
            </div>
            {projectAdded && (
              <Badge
                variant="secondary"
                className="bg-green-500/10 text-green-600 dark:text-green-400 shrink-0 ml-2"
              >
                <Check className="size-3" />
                Added
              </Badge>
            )}
          </div>
        )}
      </CardContent>
      <Separator />
      <CardFooter className="flex justify-between">
        <Button variant="ghost" onClick={onBack}>
          <ArrowLeft />
          Back
        </Button>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onSkip}>
            Skip
          </Button>
          <Button onClick={onFinish} disabled={!selectedPath}>
            Finish
            <ArrowRight />
          </Button>
        </div>
      </CardFooter>
    </>
  );
}

// ---------------------------------------------------------------------------
// Step 4 — Complete
// ---------------------------------------------------------------------------

function CompleteStep({
  apiKeyCount,
  agentCount,
  hasProject,
  onStart,
}: {
  apiKeyCount: number;
  agentCount: number;
  hasProject: boolean;
  onStart: () => void;
}) {
  return (
    <>
      <CardHeader className="items-center text-center">
        <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-green-500/10">
          <CheckCircle2 className="size-10 text-green-500" />
        </div>
        <CardTitle className="text-2xl">You're all set!</CardTitle>
        <CardDescription className="text-base">
          CloudCode is ready to use
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mx-auto max-w-xs space-y-3">
          <div className="flex items-center justify-between rounded-lg border p-3">
            <span className="text-sm text-muted-foreground">API Keys</span>
            <Badge variant="secondary">
              {apiKeyCount} configured
            </Badge>
          </div>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <span className="text-sm text-muted-foreground">Agents</span>
            <Badge variant="secondary">
              {agentCount} found
            </Badge>
          </div>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <span className="text-sm text-muted-foreground">Project</span>
            <Badge variant="secondary">
              {hasProject ? "Added" : "None"}
            </Badge>
          </div>
        </div>
      </CardContent>
      <CardFooter>
        <Button className="w-full" size="lg" onClick={onStart}>
          Start Using CloudCode
          <ArrowRight />
        </Button>
      </CardFooter>
    </>
  );
}

// ---------------------------------------------------------------------------
// Main Wizard
// ---------------------------------------------------------------------------

export default function SetupWizard() {
  const navigate = useNavigate();
  const setSetupComplete = useAppStore((s) => s.setSetupComplete);

  // Wizard step
  const [step, setStep] = useState(0);

  // Step 1 — API Keys
  const [savedProviders, setSavedProviders] = useState<Set<string>>(new Set());

  // Step 2 — Agents
  const [agents, setAgents] = useState<Agent[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState(false);

  // Step 3 — Project
  const [projectPath, setProjectPath] = useState<string | null>(null);
  const [projectName, setProjectName] = useState<string | null>(null);
  const [projectAdded, setProjectAdded] = useState(false);

  // Global error
  const [error, setError] = useState<string | null>(null);

  // ----- Navigation -----

  const goNext = useCallback(() => setStep((s) => Math.min(s + 1, TOTAL_STEPS - 1)), []);
  const goBack = useCallback(() => setStep((s) => Math.max(s - 1, 0)), []);

  const finishSetup = useCallback(async () => {
    try {
      await setSetting("setup_complete", "true");
      setSetupComplete(true);
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to complete setup");
    }
  }, [navigate, setSetupComplete]);

  const skipSetup = useCallback(async () => {
    await finishSetup();
  }, [finishSetup]);

  // ----- Step 1 handlers -----

  const handleLoadExistingKeys = useCallback(async () => {
    try {
      const keys: ApiKey[] = await listApiKeys();
      const providers = new Set(keys.map((k) => k.provider));
      setSavedProviders(providers);
    } catch {
      // Ignore — we'll start with empty
    }
  }, []);

  // Load existing keys when moving to step 1
  const goToApiKeys = useCallback(() => {
    handleLoadExistingKeys();
    goNext();
  }, [handleLoadExistingKeys, goNext]);

  const handleSaveKey = useCallback(
    async (provider: string, key: string) => {
      await setApiKey(provider, key);
      setSavedProviders((prev) => new Set(prev).add(provider));
    },
    [],
  );

  // ----- Step 2 handlers -----

  const handleScan = useCallback(async () => {
    setScanning(true);
    setError(null);
    try {
      const detected = await detectAgents();
      setAgents(detected);
      setScanned(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to detect agents");
    } finally {
      setScanning(false);
    }
  }, []);

  const handleAddAgent = useCallback(async (agent: CreateAgent) => {
    const created = await addAgent(agent);
    setAgents((prev) => [...prev, created]);
  }, []);

  // ----- Step 3 handlers -----

  const handleBrowse = useCallback(async () => {
    try {
      const selected = await open({ directory: true });
      if (selected) {
        const path = selected as string;
        const name = path.split(/[/\\]/).filter(Boolean).pop() || "project";
        setProjectPath(path);
        setProjectName(name);
        setProjectAdded(false);

        // Auto-add the project
        try {
          await addProject({
            name,
            path,
            default_agent_id: null,
          });
          setProjectAdded(true);
        } catch (err) {
          setError(
            err instanceof Error ? err.message : "Failed to add project",
          );
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to open folder dialog",
      );
    }
  }, []);

  const handleFinishProject = useCallback(() => {
    setStep(4);
  }, []);

  // ----- Render -----

  return (
    <div className="flex h-screen w-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-2xl">
        {step > 0 && step < TOTAL_STEPS - 1 && (
          <StepIndicator current={step} total={TOTAL_STEPS} />
        )}

        {error && (
          <div className="mb-4 rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
            {error}
            <button
              onClick={() => setError(null)}
              className="ml-2 underline hover:no-underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <Card>
          {step === 0 && (
            <WelcomeStep onNext={goToApiKeys} onSkip={skipSetup} />
          )}
          {step === 1 && (
            <ApiKeysStep
              savedProviders={savedProviders}
              onSaveKey={handleSaveKey}
              onBack={goBack}
              onNext={goNext}
              onSkip={goNext}
            />
          )}
          {step === 2 && (
            <AgentDetectionStep
              agents={agents}
              onScan={handleScan}
              scanning={scanning}
              scanned={scanned}
              onAddAgent={handleAddAgent}
              onBack={goBack}
              onNext={goNext}
            />
          )}
          {step === 3 && (
            <ProjectStep
              selectedPath={projectPath}
              selectedName={projectName}
              onBrowse={handleBrowse}
              projectAdded={projectAdded}
              onBack={goBack}
              onFinish={handleFinishProject}
              onSkip={handleFinishProject}
            />
          )}
          {step === 4 && (
            <CompleteStep
              apiKeyCount={savedProviders.size}
              agentCount={agents.length}
              hasProject={projectAdded}
              onStart={finishSetup}
            />
          )}
        </Card>
      </div>
    </div>
  );
}
