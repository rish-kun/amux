import { useState, useEffect } from 'react';
import {
  Sun,
  Moon,
  Monitor,
  Eye,
  EyeOff,
  Check,
  X,
  RefreshCw,
  Trash2,
  Download,
  ExternalLink,
  Bot,
  FileText,
  Database,
  Info,
  Key,
  Bell,
  Mic,
  Wifi,
  Copy,
  Plus,
  Glasses,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  listApiKeys,
  setApiKey,
  deleteApiKey,
  listAgents,
  detectAgents,
  setSetting,
  getSetting,
  getNotificationSettings,
  setNotificationSetting,
  startVoiceService,
  stopVoiceService,
  voiceServiceStatus,
  startWsServer,
  stopWsServer,
  wsServerStatus,
  generateWsToken,
  revokeWsToken,
  exportDebugInfo,
  getLogDir,
} from '@/lib/commands';
import { useAppStore } from '@/stores/app-store';
import type { ApiKey, Agent, ThemeMode, PanelMode, NotificationSettings, VoiceServiceStatus, WsServerStatus } from '@/lib/types';

const API_PROVIDERS = [
  { id: 'anthropic', name: 'Anthropic', icon: '🔮' },
  { id: 'openai', name: 'OpenAI', icon: '🤖' },
  { id: 'google', name: 'Google (Gemini)', icon: '🔵' },
  { id: 'github', name: 'GitHub', icon: '🐙' },
];

const FONT_SIZES = [
  { id: 'small', label: 'Small', value: '14px' },
  { id: 'medium', label: 'Medium', value: '16px' },
  { id: 'large', label: 'Large', value: '18px' },
];

export default function SettingsPage() {
  const { theme, setTheme, panelMode, togglePanelMode } = useAppStore();
  
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [keyValues, setKeyValues] = useState<Record<string, string>>({});
  const [showKeys, setShowKeys] = useState<Record<string, boolean>>({});
  const [keyStatus, setKeyStatus] = useState<Record<string, 'saved' | 'deleted' | null>>({});
  
  const [agents, setAgents] = useState<Agent[]>([]);
  const [autoDetectAgents, setAutoDetectAgents] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  
  const [fontSize, setFontSize] = useState<string>('medium');
  const [dbLocation] = useState('~/.cloudcode/data.db');
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>({
    enabled: true,
    prompt_complete: true,
    permission_request: true,
    error: true,
    agent_switch: false,
  });

  const [voiceStatus, setVoiceStatus] = useState<VoiceServiceStatus | null>(null);
  const [isStartingVoice, setIsStartingVoice] = useState(false);

  const [wsStatus, setWsStatus] = useState<WsServerStatus | null>(null);
  const [isStartingWs, setIsStartingWs] = useState(false);
  const [wsPort, setWsPort] = useState('9877');
  const [wsTokens, setWsTokens] = useState<string[]>([]);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [isExportingDebug, setIsExportingDebug] = useState(false);
  const [logDir, setLogDir] = useState<string | null>(null);

  useEffect(() => {
    loadApiKeys();
    loadAgents();
    loadSettings();
    loadVoiceStatus();
    loadWsStatus();
  }, []);

  const loadApiKeys = async () => {
    try {
      const keys = await listApiKeys();
      setApiKeys(keys);
      const initialValues: Record<string, string> = {};
      const initialStatus: Record<string, 'saved' | 'deleted' | null> = {};
      keys.forEach((key) => {
        initialValues[key.provider] = '••••••••••••';
        initialStatus[key.provider] = 'saved';
      });
      setKeyValues(initialValues);
      setKeyStatus(initialStatus);
    } catch (error) {
      console.error('Failed to load API keys:', error);
    }
  };

  const loadAgents = async () => {
    try {
      const agentList = await listAgents();
      setAgents(agentList);
    } catch (error) {
      console.error('Failed to load agents:', error);
    }
  };

  const loadSettings = async () => {
    try {
      const fontSizeSetting = await getSetting('fontSize');
      if (fontSizeSetting?.value) {
        setFontSize(fontSizeSetting.value);
      }
      const autoDetectSetting = await getSetting('autoDetectAgents');
      if (autoDetectSetting?.value) {
        setAutoDetectAgents(autoDetectSetting.value === 'true');
      }
      const notifSettings = await getNotificationSettings();
      setNotificationSettings(notifSettings);
    } catch (error) {
      console.error('Failed to load settings:', error);
    }
  };

  const loadVoiceStatus = async () => {
    try {
      const status = await voiceServiceStatus();
      setVoiceStatus(status);
    } catch (error) {
      console.error('Failed to load voice status:', error);
    }
  };

  const handleStartVoice = async () => {
    setIsStartingVoice(true);
    try {
      await startVoiceService();
      for (let i = 0; i < 20; i++) {
        await new Promise(r => setTimeout(r, 500));
        const status = await voiceServiceStatus();
        setVoiceStatus(status);
        if (status.status === 'ready') break;
      }
    } catch (error) {
      console.error('Failed to start voice service:', error);
    } finally {
      setIsStartingVoice(false);
    }
  };

  const handleStopVoice = async () => {
    try {
      await stopVoiceService();
      const status = await voiceServiceStatus();
      setVoiceStatus(status);
    } catch (error) {
      console.error('Failed to stop voice service:', error);
    }
  };

  // WebSocket Remote Access handlers
  const loadWsStatus = async () => {
    try {
      const status = await wsServerStatus();
      setWsStatus(status);
    } catch (error) {
      console.error('Failed to load WS status:', error);
    }
  };

  const handleStartWs = async () => {
    setIsStartingWs(true);
    try {
      const port = parseInt(wsPort, 10);
      await startWsServer(isNaN(port) ? undefined : port);
      await loadWsStatus();
    } catch (error) {
      console.error('Failed to start WS server:', error);
    } finally {
      setIsStartingWs(false);
    }
  };

  const handleStopWs = async () => {
    try {
      await stopWsServer();
      setWsTokens([]);
      await loadWsStatus();
    } catch (error) {
      console.error('Failed to stop WS server:', error);
    }
  };

  const handleGenerateToken = async () => {
    try {
      const token = await generateWsToken();
      setWsTokens((prev) => [...prev, token]);
    } catch (error) {
      console.error('Failed to generate token:', error);
    }
  };

  const handleRevokeToken = async (token: string) => {
    try {
      await revokeWsToken(token);
      setWsTokens((prev) => prev.filter((t) => t !== token));
    } catch (error) {
      console.error('Failed to revoke token:', error);
    }
  };

  const handleCopyToken = (token: string) => {
    navigator.clipboard.writeText(token);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2000);
  };

  const handleSaveApiKey = async (provider: string) => {
    const value = keyValues[provider];
    if (!value || value === '••••••••••••') return;
    
    try {
      await setApiKey(provider, value);
      setKeyStatus((prev) => ({ ...prev, [provider]: 'saved' }));
      setTimeout(() => {
        setKeyStatus((prev) => ({ ...prev, [provider]: null }));
      }, 2000);
    } catch (error) {
      console.error('Failed to save API key:', error);
    }
  };

  const handleDeleteApiKey = async (provider: string) => {
    try {
      await deleteApiKey(provider);
      setKeyValues((prev) => ({ ...prev, [provider]: '' }));
      setKeyStatus((prev) => ({ ...prev, [provider]: 'deleted' }));
      setTimeout(() => {
        setKeyStatus((prev) => ({ ...prev, [provider]: null }));
      }, 2000);
    } catch (error) {
      console.error('Failed to delete API key:', error);
    }
  };

  const handleScanAgents = async () => {
    setIsScanning(true);
    try {
      const detected = await detectAgents();
      setAgents(detected);
    } catch (error) {
      console.error('Failed to detect agents:', error);
    } finally {
      setIsScanning(false);
    }
  };

  const handleThemeChange = async (newTheme: ThemeMode) => {
    setTheme(newTheme);
    try {
      await setSetting('theme', newTheme);
    } catch (error) {
      console.error('Failed to persist theme:', error);
    }
  };

  const handlePanelModeToggle = async () => {
    togglePanelMode();
    try {
      const newMode: PanelMode = panelMode === 'two-panel' ? 'three-panel' : 'two-panel';
      await setSetting('panelMode', newMode);
    } catch (error) {
      console.error('Failed to persist panel mode:', error);
    }
  };

  const handleFontSizeChange = async (size: string) => {
    setFontSize(size);
    try {
      await setSetting('fontSize', size);
    } catch (error) {
      console.error('Failed to persist font size:', error);
    }
  };

  const handleAutoDetectChange = async (enabled: boolean) => {
    setAutoDetectAgents(enabled);
    try {
      await setSetting('autoDetectAgents', String(enabled));
    } catch (error) {
      console.error('Failed to persist auto-detect setting:', error);
    }
  };

  const handleNotificationToggle = async (key: string, value: boolean) => {
    const fieldMap: Record<string, keyof NotificationSettings> = {
      notifications_enabled: 'enabled',
      notify_prompt_complete: 'prompt_complete',
      notify_permission_request: 'permission_request',
      notify_error: 'error',
      notify_agent_switch: 'agent_switch',
    };
    const field = fieldMap[key];
    if (field) {
      setNotificationSettings((prev) => ({ ...prev, [field]: value }));
    }
    try {
      await setNotificationSetting(key, value);
    } catch (error) {
      console.error('Failed to save notification setting:', error);
      // Revert on failure
      if (field) {
        setNotificationSettings((prev) => ({ ...prev, [field]: !value }));
      }
    }
  };

  const handleClearHistory = async () => {
    const confirmed = window.confirm('Are you sure you want to clear all chat history? This action cannot be undone.');
    if (!confirmed) return;
    
    try {
      await setSetting('clearChatHistory', 'true');
      alert('Chat history cleared.');
    } catch (error) {
      console.error('Failed to clear chat history:', error);
    }
  };

  const handleExportSettings = () => {
    alert('Export settings feature coming soon.');
  };

  const handleExportDebugInfo = async () => {
    setIsExportingDebug(true);
    try {
      const info = await exportDebugInfo();
      await navigator.clipboard.writeText(info);
      alert('Debug info copied to clipboard.');
    } catch (error) {
      console.error('Failed to export debug info:', error);
      alert('Failed to export debug info. See console for details.');
    } finally {
      setIsExportingDebug(false);
    }
  };

  const handleOpenLogDir = async () => {
    try {
      const dir = await getLogDir();
      setLogDir(dir);
    } catch (error) {
      console.error('Failed to get log dir:', error);
    }
  };

  return (
    <div className="flex flex-col h-full p-6 overflow-auto">
      <h1 className="text-2xl font-semibold mb-6">Settings</h1>
      
      <Tabs defaultValue="api-keys" className="w-full max-w-3xl mx-auto">
        <TabsList className="grid w-full grid-cols-7">
          <TabsTrigger value="api-keys" className="flex items-center gap-2">
            <Key className="h-4 w-4" />
            <span className="hidden sm:inline">API Keys</span>
          </TabsTrigger>
          <TabsTrigger value="appearance" className="flex items-center gap-2">
            <Sun className="h-4 w-4" />
            <span className="hidden sm:inline">Appearance</span>
          </TabsTrigger>
          <TabsTrigger value="agents" className="flex items-center gap-2">
            <Bot className="h-4 w-4" />
            <span className="hidden sm:inline">Agents</span>
          </TabsTrigger>
          <TabsTrigger value="remote" className="flex items-center gap-2">
            <Wifi className="h-4 w-4" />
            <span className="hidden sm:inline">Remote</span>
          </TabsTrigger>
          <TabsTrigger value="data" className="flex items-center gap-2">
            <Database className="h-4 w-4" />
            <span className="hidden sm:inline">Data</span>
          </TabsTrigger>
          <TabsTrigger value="notifications" className="flex items-center gap-2">
            <Bell className="h-4 w-4" />
            <span className="hidden sm:inline">Notifications</span>
          </TabsTrigger>
          <TabsTrigger value="about" className="flex items-center gap-2">
            <Info className="h-4 w-4" />
            <span className="hidden sm:inline">About</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="api-keys" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Key className="h-5 w-5" />
                API Keys
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {API_PROVIDERS.map((provider) => {
                const existingKey = apiKeys.find((k) => k.provider === provider.id);
                const status = keyStatus[provider.id];
                
                return (
                  <div key={provider.id} className="flex items-center gap-4 p-3 border rounded-lg">
                    <span className="text-2xl">{provider.icon}</span>
                    <span className="font-medium w-32">{provider.name}</span>
                    <div className="flex-1 relative">
                      <Input
                        type={showKeys[provider.id] ? 'text' : 'password'}
                        value={keyValues[provider.id] || ''}
                        onChange={(e) =>
                          setKeyValues((prev) => ({ ...prev, [provider.id]: e.target.value }))
                        }
                        placeholder="Enter API key..."
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowKeys((prev) => ({ ...prev, [provider.id]: !prev[provider.id] }))}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        {showKeys[provider.id] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      {status === 'saved' && (
                        <Badge variant="secondary" className="bg-green-100 text-green-800">
                          <Check className="h-3 w-3 mr-1" /> Saved
                        </Badge>
                      )}
                      {status === 'deleted' && (
                        <Badge variant="secondary" className="bg-red-100 text-red-800">
                          <X className="h-3 w-3 mr-1" /> Deleted
                        </Badge>
                      )}
                      {existingKey && !status && (
                        <Button variant="outline" size="sm" onClick={() => handleDeleteApiKey(provider.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                      <Button size="sm" onClick={() => handleSaveApiKey(provider.id)}>
                        Save
                      </Button>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="appearance" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sun className="h-5 w-5" />
                Theme
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant={theme === 'light' ? 'default' : 'outline'}
                  onClick={() => handleThemeChange('light')}
                >
                  <Sun className="h-4 w-4 mr-2" />
                  Light
                </Button>
                <Button
                  variant={theme === 'dark' ? 'default' : 'outline'}
                  onClick={() => handleThemeChange('dark')}
                >
                  <Moon className="h-4 w-4 mr-2" />
                  Dark
                </Button>
                <Button
                  variant={theme === 'glass' ? 'default' : 'outline'}
                  onClick={() => handleThemeChange('glass')}
                >
                  <Glasses className="h-4 w-4 mr-2" />
                  Glass
                </Button>
                <Button
                  variant={theme === 'system' ? 'default' : 'outline'}
                  onClick={() => handleThemeChange('system')}
                >
                  <Monitor className="h-4 w-4 mr-2" />
                  System
                </Button>
              </div>
            </CardContent>
          </Card>

          <Separator className="my-6" />

          <Card>
            <CardHeader>
              <CardTitle>Layout</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex gap-2">
                <Button
                  variant={panelMode === 'two-panel' ? 'default' : 'outline'}
                  onClick={handlePanelModeToggle}
                  className="flex-1"
                >
                  Two Panel
                </Button>
                <Button
                  variant={panelMode === 'three-panel' ? 'default' : 'outline'}
                  onClick={handlePanelModeToggle}
                  className="flex-1"
                >
                  Three Panel
                </Button>
              </div>
            </CardContent>
          </Card>

          <Separator className="my-6" />

          <Card>
            <CardHeader>
              <CardTitle>Font Size</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex gap-2">
                {FONT_SIZES.map((size) => (
                  <Button
                    key={size.id}
                    variant={fontSize === size.id ? 'default' : 'outline'}
                    onClick={() => handleFontSizeChange(size.id)}
                    className="flex-1"
                  >
                    {size.label}
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="agents" className="mt-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Bot className="h-5 w-5" />
                Detected Agents
              </CardTitle>
              <Button variant="outline" size="sm" onClick={handleScanAgents} disabled={isScanning}>
                <RefreshCw className={`h-4 w-4 mr-2 ${isScanning ? 'animate-spin' : ''}`} />
                Re-scan
              </Button>
            </CardHeader>
            <CardContent>
              {agents.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">No agents detected</p>
              ) : (
                <div className="space-y-3">
                  {agents.map((agent) => (
                    <div key={agent.id} className="flex items-center justify-between p-3 border rounded-lg">
                      <div className="flex items-center gap-3">
                        <Bot className="h-5 w-5 text-muted-foreground" />
                        <div>
                          <p className="font-medium">{agent.display_name}</p>
                          <p className="text-sm text-muted-foreground">{agent.cli_path}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        {agent.version && (
                          <Badge variant="secondary">v{agent.version}</Badge>
                        )}
                        <Badge variant={agent.is_available ? 'default' : 'destructive'}>
                          {agent.is_available ? 'Available' : 'Unavailable'}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Separator className="my-6" />

          <Card>
            <CardHeader>
              <CardTitle>Agent Settings</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Auto-detect on startup</p>
                  <p className="text-sm text-muted-foreground">Automatically detect agents when the app starts</p>
                </div>
                <Button
                  variant={autoDetectAgents ? 'default' : 'outline'}
                  onClick={() => handleAutoDetectChange(!autoDetectAgents)}
                >
                  {autoDetectAgents ? 'Enabled' : 'Disabled'}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Separator className="my-6" />

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Mic className="h-5 w-5" />
                Voice Transcription
              </CardTitle>
              <Badge variant={voiceStatus?.status === 'ready' ? 'default' : 'secondary'}>
                {voiceStatus?.status || 'stopped'}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Voice service</p>
                  <p className="text-sm text-muted-foreground">
                    Local Whisper transcription for voice input
                  </p>
                </div>
                <div className="flex gap-2">
                  {voiceStatus?.running ? (
                    <Button variant="outline" size="sm" onClick={handleStopVoice}>
                      Stop
                    </Button>
                  ) : (
                    <Button size="sm" onClick={handleStartVoice} disabled={isStartingVoice}>
                      {isStartingVoice ? 'Starting...' : 'Start'}
                    </Button>
                  )}
                </div>
              </div>

              {voiceStatus?.running && voiceStatus.model_size && (
                <>
                  <Separator />
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-muted-foreground">Model</p>
                      <p className="font-medium">{voiceStatus.model_size}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Device</p>
                      <p className="font-medium">{voiceStatus.device || 'cpu'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Compute Type</p>
                      <p className="font-medium">{voiceStatus.compute_type || 'int8'}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Port</p>
                      <p className="font-medium">{voiceStatus.port}</p>
                    </div>
                  </div>
                </>
              )}

              {voiceStatus?.error && (
                <>
                  <Separator />
                  <p className="text-sm text-destructive">{voiceStatus.error}</p>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="remote" className="mt-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Wifi className="h-5 w-5" />
                Remote Access (WebSocket)
              </CardTitle>
              <Badge variant={wsStatus?.running ? 'default' : 'secondary'}>
                {wsStatus?.running ? 'Running' : 'Stopped'}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Enable a WebSocket server so external tools, scripts, or mobile apps can interact with
                CloudCode remotely on your local network.
              </p>

              <div className="flex items-center gap-4">
                <div className="flex-1">
                  <label className="text-sm font-medium">Port</label>
                  <Input
                    type="number"
                    value={wsPort}
                    onChange={(e) => setWsPort(e.target.value)}
                    className="mt-1 w-32"
                    disabled={wsStatus?.running}
                  />
                </div>
                <div className="pt-6">
                  {wsStatus?.running ? (
                    <Button variant="outline" onClick={handleStopWs}>
                      Stop Server
                    </Button>
                  ) : (
                    <Button onClick={handleStartWs} disabled={isStartingWs}>
                      {isStartingWs ? 'Starting...' : 'Start Server'}
                    </Button>
                  )}
                </div>
              </div>

              {wsStatus?.running && (
                <>
                  <Separator />
                  <div className="grid grid-cols-3 gap-4 text-sm">
                    <div>
                      <p className="text-muted-foreground">Port</p>
                      <p className="font-medium">{wsStatus.port}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Connected Clients</p>
                      <p className="font-medium">{wsStatus.connected_clients}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Active Tokens</p>
                      <p className="font-medium">{wsStatus.auth_tokens}</p>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {wsStatus?.running && (
            <>
              <Separator className="my-6" />

              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <Key className="h-5 w-5" />
                    Authentication Tokens
                  </CardTitle>
                  <Button size="sm" onClick={handleGenerateToken}>
                    <Plus className="h-4 w-4 mr-2" />
                    Generate Token
                  </Button>
                </CardHeader>
                <CardContent className="space-y-3">
                  {wsTokens.length === 0 ? (
                    <p className="text-muted-foreground text-center py-4 text-sm">
                      No tokens generated. Generate a token to allow external clients to connect.
                    </p>
                  ) : (
                    wsTokens.map((token) => (
                      <div key={token} className="flex items-center gap-3 p-3 border rounded-lg">
                        <code className="flex-1 text-xs font-mono truncate bg-muted px-2 py-1 rounded">
                          {token}
                        </code>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleCopyToken(token)}
                          >
                            {copiedToken === token ? (
                              <Check className="h-4 w-4" />
                            ) : (
                              <Copy className="h-4 w-4" />
                            )}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleRevokeToken(token)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        <TabsContent value="data" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                Data Management
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Clear all chat history</p>
                  <p className="text-sm text-muted-foreground">Remove all chat sessions and messages</p>
                </div>
                <Button variant="destructive" onClick={handleClearHistory}>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Clear
                </Button>
              </div>

              <Separator />

              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Export settings</p>
                  <p className="text-sm text-muted-foreground">Download your settings as a JSON file</p>
                </div>
                <Button variant="outline" onClick={handleExportSettings}>
                  <Download className="h-4 w-4 mr-2" />
                  Export
                </Button>
              </div>

              <Separator />

              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Database location</p>
                  <p className="text-sm text-muted-foreground">Where your data is stored</p>
                </div>
                <Input value={dbLocation} readOnly className="w-64 bg-muted" />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Bell className="h-5 w-5" />
                Notifications
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Enable Notifications</p>
                  <p className="text-sm text-muted-foreground">Master toggle for all notifications</p>
                </div>
                <Button
                  variant={notificationSettings.enabled ? 'default' : 'outline'}
                  onClick={() => handleNotificationToggle('notifications_enabled', !notificationSettings.enabled)}
                >
                  {notificationSettings.enabled ? 'Enabled' : 'Disabled'}
                </Button>
              </div>

              <Separator />

              <div className={`flex items-center justify-between ${!notificationSettings.enabled ? 'opacity-50' : ''}`}>
                <div>
                  <p className="font-medium">Prompt complete</p>
                  <p className="text-sm text-muted-foreground">Notify when an agent finishes responding</p>
                </div>
                <Button
                  variant={notificationSettings.prompt_complete ? 'default' : 'outline'}
                  disabled={!notificationSettings.enabled}
                  onClick={() => handleNotificationToggle('notify_prompt_complete', !notificationSettings.prompt_complete)}
                >
                  {notificationSettings.prompt_complete ? 'Enabled' : 'Disabled'}
                </Button>
              </div>

              <Separator />

              <div className={`flex items-center justify-between ${!notificationSettings.enabled ? 'opacity-50' : ''}`}>
                <div>
                  <p className="font-medium">Permission requests</p>
                  <p className="text-sm text-muted-foreground">Notify when an agent needs approval</p>
                </div>
                <Button
                  variant={notificationSettings.permission_request ? 'default' : 'outline'}
                  disabled={!notificationSettings.enabled}
                  onClick={() => handleNotificationToggle('notify_permission_request', !notificationSettings.permission_request)}
                >
                  {notificationSettings.permission_request ? 'Enabled' : 'Disabled'}
                </Button>
              </div>

              <Separator />

              <div className={`flex items-center justify-between ${!notificationSettings.enabled ? 'opacity-50' : ''}`}>
                <div>
                  <p className="font-medium">Agent errors</p>
                  <p className="text-sm text-muted-foreground">Notify when a prompt encounters an error</p>
                </div>
                <Button
                  variant={notificationSettings.error ? 'default' : 'outline'}
                  disabled={!notificationSettings.enabled}
                  onClick={() => handleNotificationToggle('notify_error', !notificationSettings.error)}
                >
                  {notificationSettings.error ? 'Enabled' : 'Disabled'}
                </Button>
              </div>

              <Separator />

              <div className={`flex items-center justify-between ${!notificationSettings.enabled ? 'opacity-50' : ''}`}>
                <div>
                  <p className="font-medium">Agent switch</p>
                  <p className="text-sm text-muted-foreground">Notify when switching between agents</p>
                </div>
                <Button
                  variant={notificationSettings.agent_switch ? 'default' : 'outline'}
                  disabled={!notificationSettings.enabled}
                  onClick={() => handleNotificationToggle('notify_agent_switch', !notificationSettings.agent_switch)}
                >
                  {notificationSettings.agent_switch ? 'Enabled' : 'Disabled'}
                </Button>
              </div>

              <Separator />

              <p className="text-sm text-muted-foreground">
                Notifications are only shown when CloudCode is not in focus.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="about" className="mt-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Info className="h-5 w-5" />
                About CloudCode
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center justify-between">
                <p className="font-medium">Version</p>
                <Badge variant="secondary">CloudCode v0.1.0</Badge>
              </div>

              <Separator />

              <div className="space-y-3">
                <p className="font-medium">Links</p>
                <div className="flex gap-2">
                  <Button variant="outline" className="flex-1" onClick={() => alert('GitHub link coming soon')}>
                    <ExternalLink className="h-4 w-4 mr-2" />
                    GitHub Repository
                  </Button>
                  <Button variant="outline" className="flex-1" onClick={() => alert('Documentation link coming soon')}>
                    <ExternalLink className="h-4 w-4 mr-2" />
                    Documentation
                  </Button>
                </div>
              </div>

              <Separator />

              <div className="space-y-3">
                <p className="font-medium">Diagnostics</p>
                <p className="text-sm text-muted-foreground">
                  Export debug logs to help troubleshoot issues. The export includes version info,
                  OS details, and recent log file content.
                </p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={handleExportDebugInfo}
                    disabled={isExportingDebug}
                  >
                    <Copy className="h-4 w-4 mr-2" />
                    {isExportingDebug ? 'Exporting...' : 'Copy Debug Info to Clipboard'}
                  </Button>
                  <Button variant="outline" className="flex-1" onClick={handleOpenLogDir}>
                    <FileText className="h-4 w-4 mr-2" />
                    Show Log Directory
                  </Button>
                </div>
                {logDir && (
                  <p className="text-xs text-muted-foreground font-mono bg-muted px-3 py-2 rounded">
                    {logDir}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
