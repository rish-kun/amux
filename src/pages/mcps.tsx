import { useEffect, useState, useCallback } from 'react';
import {
  Plus,
  Trash2,
  Pencil,
  Download,
  MoreVertical,
  Server,
  Power,
  PowerOff,
  RefreshCw,
} from 'lucide-react';
import type { McpServer, CreateMcpServer, Agent } from '@/lib/types';
import {
  listMcpServers,
  addMcpServer,
  removeMcpServer,
  toggleMcpServer,
  syncMcpToAgent,
  readAgentMcpConfig,
  listAgents,
} from '@/lib/commands';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from '@/components/ui/dropdown-menu';

type TransportType = 'stdio' | 'sse' | 'http';

const TRANSPORT_COLORS: Record<TransportType, string> = {
  stdio: 'bg-blue-500/15 text-blue-700 dark:text-blue-400',
  sse: 'bg-purple-500/15 text-purple-700 dark:text-purple-400',
  http: 'bg-green-500/15 text-green-700 dark:text-green-400',
};

const EMPTY_FORM: CreateMcpServer = {
  name: '',
  agent_id: null,
  transport: 'stdio',
  command: null,
  args: null,
  env: null,
  url: null,
};

export default function McpsPage() {
  const [servers, setServers] = useState<McpServer[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [filter, setFilter] = useState('all');

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingServer, setEditingServer] = useState<McpServer | null>(null);
  const [form, setForm] = useState<CreateMcpServer>({ ...EMPTY_FORM });

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<McpServer | null>(null);

  // Loading states
  const [importing, setImporting] = useState(false);

  const fetchServers = useCallback(async () => {
    try {
      const data = await listMcpServers();
      setServers(data);
    } catch (err) {
      console.error('Failed to list MCP servers:', err);
    }
  }, []);

  const fetchAgents = useCallback(async () => {
    try {
      const data = await listAgents();
      setAgents(data);
    } catch (err) {
      console.error('Failed to list agents:', err);
    }
  }, []);

  useEffect(() => {
    fetchServers();
    fetchAgents();
  }, [fetchServers, fetchAgents]);

  // ---------- Filtered servers ----------

  const filteredServers =
    filter === 'all'
      ? servers
      : filter === 'unassigned'
        ? servers.filter((s) => !s.agent_id)
        : servers.filter((s) => s.agent_id === filter);

  // ---------- Helpers ----------

  function agentName(agentId: string | null): string {
    if (!agentId) return 'Global';
    const agent = agents.find((a) => a.id === agentId);
    return agent?.display_name ?? agentId;
  }

  function openAddDialog() {
    setEditingServer(null);
    setForm({ ...EMPTY_FORM });
    setDialogOpen(true);
  }

  function openEditDialog(server: McpServer) {
    setEditingServer(server);
    setForm({
      name: server.name,
      agent_id: server.agent_id,
      transport: server.transport,
      command: server.command,
      args: server.args,
      env: server.env,
      url: server.url,
    });
    setDialogOpen(true);
  }

  async function handleSave() {
    try {
      if (editingServer) {
        // Remove old, then add updated (no updateMcpServer command available)
        await removeMcpServer(editingServer.id);
      }
      await addMcpServer(form);
      setDialogOpen(false);
      await fetchServers();
    } catch (err) {
      console.error('Failed to save MCP server:', err);
    }
  }

  async function handleDelete(server: McpServer) {
    try {
      await removeMcpServer(server.id);
      setDeleteTarget(null);
      await fetchServers();
    } catch (err) {
      console.error('Failed to remove MCP server:', err);
    }
  }

  async function handleToggle(server: McpServer) {
    try {
      await toggleMcpServer(server.id, !server.is_enabled);
      await fetchServers();
    } catch (err) {
      console.error('Failed to toggle MCP server:', err);
    }
  }

  async function handleSync(serverId: string, agentId: string) {
    try {
      await syncMcpToAgent(serverId, agentId);
      await fetchServers();
    } catch (err) {
      console.error('Failed to sync MCP server to agent:', err);
    }
  }

  async function handleImportFromAgent(agentId: string) {
    setImporting(true);
    try {
      const imported = await readAgentMcpConfig(agentId);
      for (const s of imported) {
        await addMcpServer({
          name: s.name,
          agent_id: s.agent_id,
          transport: s.transport,
          command: s.command,
          args: s.args,
          env: s.env,
          url: s.url,
        });
      }
      await fetchServers();
    } catch (err) {
      console.error('Failed to import MCP config from agent:', err);
    } finally {
      setImporting(false);
    }
  }

  // ---------- Render ----------

  const transport = form.transport as TransportType;
  const isStdio = transport === 'stdio';

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-4xl p-6 space-y-6">
        {/* ---- Header ---- */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">MCP Servers</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Manage Model Context Protocol servers for your agents
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {/* Import from Agent */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" disabled={importing || agents.length === 0}>
                  <Download className="size-4" />
                  {importing ? 'Importing...' : 'Import from Agent'}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Select an agent</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {agents.map((agent) => (
                  <DropdownMenuItem
                    key={agent.id}
                    onClick={() => handleImportFromAgent(agent.id)}
                  >
                    {agent.display_name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Add Server */}
            <Button size="sm" onClick={openAddDialog}>
              <Plus className="size-4" />
              Add Server
            </Button>
          </div>
        </div>

        <Separator />

        {/* ---- Filter Tabs ---- */}
        <Tabs value={filter} onValueChange={setFilter}>
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="unassigned">Unassigned</TabsTrigger>
            {agents.map((agent) => (
              <TabsTrigger key={agent.id} value={agent.id}>
                {agent.display_name}
              </TabsTrigger>
            ))}
          </TabsList>

          {/* All tab contents share the same filtered list */}
          <TabsContent value={filter} forceMount>
            {filteredServers.length === 0 ? (
              /* ---- Empty State ---- */
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <div className="rounded-full bg-muted p-4 mb-4">
                  <Server className="size-8 text-muted-foreground" />
                </div>
                <h3 className="text-lg font-medium mb-1">No MCP servers configured</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Add a server to get started with Model Context Protocol.
                </p>
                <Button size="sm" onClick={openAddDialog}>
                  <Plus className="size-4" />
                  Add Server
                </Button>
              </div>
            ) : (
              /* ---- Server List ---- */
              <div className="space-y-3">
                {filteredServers.map((server) => (
                  <Card key={server.id} className="py-4">
                    <CardContent className="flex items-center gap-4">
                      {/* Left: info */}
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm">{server.name}</span>
                          <Badge
                            variant="secondary"
                            className={TRANSPORT_COLORS[server.transport as TransportType] ?? ''}
                          >
                            {server.transport}
                          </Badge>
                          <Badge variant="outline">
                            {agentName(server.agent_id)}
                          </Badge>
                          {!server.is_enabled && (
                            <Badge variant="secondary" className="opacity-60">
                              Disabled
                            </Badge>
                          )}
                        </div>

                        {/* Command / URL */}
                        {server.command && (
                          <p className="text-xs text-muted-foreground font-mono truncate max-w-md">
                            {server.command}
                            {server.args ? ` ${server.args}` : ''}
                          </p>
                        )}
                        {server.url && (
                          <p className="text-xs text-muted-foreground font-mono truncate max-w-md">
                            {server.url}
                          </p>
                        )}
                      </div>

                      {/* Right: actions */}
                      <div className="flex items-center gap-1 shrink-0">
                        {/* Toggle */}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => handleToggle(server)}
                          title={server.is_enabled ? 'Disable' : 'Enable'}
                        >
                          {server.is_enabled ? (
                            <Power className="size-4 text-green-600 dark:text-green-400" />
                          ) : (
                            <PowerOff className="size-4 text-muted-foreground" />
                          )}
                        </Button>

                        {/* More actions */}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm">
                              <MoreVertical className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openEditDialog(server)}>
                              <Pencil className="size-4" />
                              Edit
                            </DropdownMenuItem>

                            {agents.length > 0 && (
                              <DropdownMenuSub>
                                <DropdownMenuSubTrigger>
                                  <RefreshCw className="size-4" />
                                  Sync to Agent
                                </DropdownMenuSubTrigger>
                                <DropdownMenuSubContent>
                                  {agents.map((agent) => (
                                    <DropdownMenuItem
                                      key={agent.id}
                                      onClick={() => handleSync(server.id, agent.id)}
                                    >
                                      {agent.display_name}
                                    </DropdownMenuItem>
                                  ))}
                                </DropdownMenuSubContent>
                              </DropdownMenuSub>
                            )}

                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() => setDeleteTarget(server)}
                            >
                              <Trash2 className="size-4" />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* ---- Add / Edit Dialog ---- */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingServer ? 'Edit Server' : 'Add Server'}</DialogTitle>
            <DialogDescription>
              {editingServer
                ? 'Update the MCP server configuration.'
                : 'Configure a new MCP server connection.'}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Name */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Name</label>
              <Input
                placeholder="my-server"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>

            {/* Transport */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Transport</label>
              <div className="flex gap-2">
                {(['stdio', 'sse', 'http'] as TransportType[]).map((t) => (
                  <Button
                    key={t}
                    type="button"
                    variant={form.transport === t ? 'default' : 'outline'}
                    size="sm"
                    onClick={() =>
                      setForm({
                        ...form,
                        transport: t,
                        // Clear irrelevant fields on transport switch
                        command: t === 'stdio' ? form.command : null,
                        args: t === 'stdio' ? form.args : null,
                        env: t === 'stdio' ? form.env : null,
                        url: t !== 'stdio' ? form.url : null,
                      })
                    }
                  >
                    {t}
                  </Button>
                ))}
              </div>
            </div>

            {/* Transport-specific fields */}
            {isStdio ? (
              <>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Command</label>
                  <Input
                    placeholder="npx -y @modelcontextprotocol/server"
                    value={form.command ?? ''}
                    onChange={(e) =>
                      setForm({ ...form, command: e.target.value || null })
                    }
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Arguments</label>
                  <Input
                    placeholder="--port,3000,--verbose"
                    value={form.args ?? ''}
                    onChange={(e) =>
                      setForm({ ...form, args: e.target.value || null })
                    }
                  />
                  <p className="text-xs text-muted-foreground">Comma-separated</p>
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Environment Variables</label>
                  <Textarea
                    placeholder={'API_KEY=abc123\nDEBUG=true'}
                    rows={3}
                    value={form.env ?? ''}
                    onChange={(e) =>
                      setForm({ ...form, env: e.target.value || null })
                    }
                  />
                  <p className="text-xs text-muted-foreground">One KEY=VALUE per line</p>
                </div>
              </>
            ) : (
              <div className="space-y-1.5">
                <label className="text-sm font-medium">URL</label>
                <Input
                  placeholder="http://localhost:3000/sse"
                  value={form.url ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, url: e.target.value || null })
                  }
                />
              </div>
            )}

            {/* Agent */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Agent (optional)</label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:border-ring dark:bg-input/30"
                value={form.agent_id ?? ''}
                onChange={(e) =>
                  setForm({ ...form, agent_id: e.target.value || null })
                }
              >
                <option value="">Global (no agent)</option>
                {agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.display_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={!form.name.trim()}>
              {editingServer ? 'Save Changes' : 'Add Server'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ---- Delete Confirmation Dialog ---- */}
      <Dialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Server</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{' '}
              <span className="font-semibold">{deleteTarget?.name}</span>? This
              action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteTarget && handleDelete(deleteTarget)}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
