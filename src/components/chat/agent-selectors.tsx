import { useState } from 'react';
import {
  Bot,
  Cpu,
  Brain,
  ChevronDown,
  RefreshCw,
  Circle,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuGroup,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useAgentsStore } from '@/stores/agents-store';
import { switchAgent } from '@/lib/commands';

const MODELS = [
  { provider: 'Anthropic', models: ['claude-sonnet-4-20250514', 'claude-opus-4-20250514'] },
  { provider: 'OpenAI', models: ['gpt-4o', 'o3'] },
  { provider: 'Google', models: ['gemini-2.5-pro', 'gemini-2.5-flash'] },
];

const REASONING_MODES = [
  { value: 'none', label: 'None' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

interface AgentSelectorsProps {
  currentSessionId?: string;
  currentAgentId?: string;
  currentProjectPath?: string;
  onAgentSwitched?: (newAgentId: string) => void;
}

export function AgentSelectors({
  currentSessionId,
  currentAgentId,
  currentProjectPath,
  onAgentSwitched,
}: AgentSelectorsProps) {
  const { agents, selectedAgentId, connectedAgentIds, setSelectedAgent, detectAgents } =
    useAgentsStore();
  const [selectedModel, setSelectedModel] = useState<string>('Default Model');
  const [reasoningMode, setReasoningMode] = useState<string>('Standard');

  const selectedAgent = agents.find((a) => a.id === selectedAgentId);
  const isAgentConnected = selectedAgentId
    ? connectedAgentIds.includes(selectedAgentId)
    : false;

  return (
    <div className="flex items-center gap-2">
      {/* Agent Selector */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 rounded-lg text-xs"
            aria-label={`Select AI agent. Current: ${selectedAgent ? selectedAgent.display_name : 'none'}`}
          >
            <Bot className="h-3.5 w-3.5" />
            {selectedAgent ? selectedAgent.display_name : 'Select Agent'}
            {isAgentConnected && (
              <Circle className="h-2 w-2 fill-green-500 text-green-500" />
            )}
            <ChevronDown className="h-3 w-3 opacity-50" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>AI Agents</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            {agents.length === 0 ? (
              <DropdownMenuItem disabled className="text-muted-foreground">
                No agents detected
              </DropdownMenuItem>
            ) : (
              agents.map((agent) => {
                const isConnected = connectedAgentIds.includes(agent.id);
                return (
                  <DropdownMenuItem
                    key={agent.id}
                    onSelect={async () => {
                      if (
                        currentSessionId &&
                        currentAgentId &&
                        agent.id !== currentAgentId &&
                        currentProjectPath
                      ) {
                        // Mid-conversation switch
                        const confirmed = window.confirm(
                          `Switch agent? The new agent won't have context from the previous agent's conversation.`,
                        );
                        if (!confirmed) return;

                        try {
                          await switchAgent(
                            currentSessionId,
                            currentAgentId,
                            agent.id,
                            currentProjectPath,
                          );
                          setSelectedAgent(agent.id);
                          onAgentSwitched?.(agent.id);
                        } catch (err) {
                          console.error('Failed to switch agent:', err);
                        }
                      } else {
                        setSelectedAgent(agent.id);
                      }
                    }}
                    className="flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <Circle
                        className={`h-2 w-2 ${
                          agent.is_available
                            ? 'fill-green-500 text-green-500'
                            : 'fill-red-500 text-red-500'
                        }`}
                      />
                      {agent.display_name}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {agent.version && (
                        <Badge variant="secondary" className="text-[10px] h-5">
                          v{agent.version}
                        </Badge>
                      )}
                      {isConnected && (
                        <Badge className="bg-green-500/20 text-green-600 dark:text-green-400 text-[10px] h-5">
                          connected
                        </Badge>
                      )}
                    </div>
                  </DropdownMenuItem>
                );
              })
            )}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => detectAgents()}
            className="flex items-center gap-2"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Detect Agents
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Model Selector */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 rounded-lg text-xs"
            disabled={!selectedAgentId}
            aria-label={`Select model. Current: ${selectedModel}`}
          >
            <Cpu className="h-3.5 w-3.5" />
            {selectedModel}
            <ChevronDown className="h-3 w-3 opacity-50" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuLabel>Model</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {MODELS.map((group) => (
            <DropdownMenuGroup key={group.provider}>
              <DropdownMenuLabel className="text-[10px] text-muted-foreground">
                {group.provider}
              </DropdownMenuLabel>
              {group.models.map((model) => (
                <DropdownMenuItem
                  key={model}
                  onSelect={() => setSelectedModel(model)}
                >
                  {model}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Reasoning Mode Selector */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 rounded-lg text-xs"
            disabled={!selectedAgentId}
            aria-label={`Select reasoning mode. Current: ${reasoningMode}`}
          >
            <Brain className="h-3.5 w-3.5" />
            {reasoningMode === 'Standard' ? 'Standard' : reasoningMode}
            <ChevronDown className="h-3 w-3 opacity-50" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-40">
          <DropdownMenuLabel>Reasoning Mode</DropdownMenuLabel>
          <DropdownMenuSeparator />
          {REASONING_MODES.map((mode) => (
            <DropdownMenuItem
              key={mode.value}
              onSelect={() => setReasoningMode(mode.label)}
            >
              {mode.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
