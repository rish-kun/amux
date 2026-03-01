import { Network, GitBranch, Users, Zap } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';

const STRATEGIES = [
  {
    icon: GitBranch,
    name: 'Sequential',
    description: 'Run agents one after another, passing context between steps.',
  },
  {
    icon: Users,
    name: 'Parallel',
    description: 'Run multiple agents simultaneously on independent sub-tasks.',
  },
  {
    icon: Zap,
    name: 'Pipeline',
    description: 'Chain agents in a pipeline where each processes the previous output.',
  },
  {
    icon: Network,
    name: 'Consensus',
    description: 'Have multiple agents solve the same problem, then pick the best result.',
  },
];

export default function OrchestratorPage() {
  return (
    <div className="flex flex-col h-full p-6 overflow-auto">
      <div className="flex items-center gap-3 mb-6">
        <h1 className="text-2xl font-semibold">Orchestrator</h1>
        <Badge variant="secondary">Coming Soon</Badge>
      </div>

      <div className="max-w-3xl mx-auto w-full space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Network className="h-5 w-5" />
              Multi-Agent Orchestration
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground">
              The Orchestrator will allow you to coordinate multiple AI coding agents to work
              together on complex tasks. Define task graphs, set execution strategies, and let
              agents collaborate automatically.
            </p>

            <Separator />

            <div className="space-y-2">
              <p className="text-sm font-medium">Planned Features</p>
              <ul className="list-disc list-inside text-sm text-muted-foreground space-y-1">
                <li>Visual task graph editor with drag-and-drop</li>
                <li>Automatic dependency resolution between tasks</li>
                <li>Agent selection per task (best agent for each job)</li>
                <li>Real-time execution monitoring and progress tracking</li>
                <li>Result aggregation and conflict resolution</li>
                <li>Saved workflow templates for common patterns</li>
                <li>Execution history and performance analytics</li>
              </ul>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Execution Strategies</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {STRATEGIES.map(({ icon: Icon, name, description }) => (
                <div
                  key={name}
                  className="flex gap-3 p-3 border rounded-lg opacity-60"
                >
                  <Icon className="h-5 w-5 mt-0.5 shrink-0 text-muted-foreground" />
                  <div>
                    <p className="font-medium text-sm">{name}</p>
                    <p className="text-xs text-muted-foreground">{description}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <p className="text-center text-sm text-muted-foreground">
          This feature is under development. Stay tuned for updates.
        </p>
      </div>
    </div>
  );
}
