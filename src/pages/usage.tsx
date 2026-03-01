import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BarChart3,
  Download,
  Upload,
  RefreshCw,
  DollarSign,
  Zap,
  Hash,
  Percent,
  AlertTriangle,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import type { PieLabelRenderProps } from 'recharts';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  getUsageSummary,
  getDailyUsage,
  importUsageLogs,
  exportUsageCsv,
  getSetting,
  setSetting,
} from '@/lib/commands';
import type {
  UsageSummary,
  DailyUsage,
  ImportResult,
  AgentUsageSummary,
  ModelUsageSummary,
} from '@/lib/types';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PIE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

const TIME_RANGES = [
  { label: 'Today', days: 0 },
  { label: '7 Days', days: 7 },
  { label: '30 Days', days: 30 },
  { label: '90 Days', days: 90 },
  { label: 'All Time', days: -1 },
] as const;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

function formatCost(n: number): string {
  return `$${n.toFixed(2)}`;
}

function formatTokensWithCommas(n: number): string {
  return n.toLocaleString();
}

function getFromDate(days: number): string | undefined {
  if (days < 0) return undefined;
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function formatShortDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// ---------------------------------------------------------------------------
// Grouped daily data for charts
// ---------------------------------------------------------------------------

interface DailyChartPoint {
  date: string;
  label: string;
  input: number;
  output: number;
  cost: number;
}

function groupByDate(rows: DailyUsage[]): DailyChartPoint[] {
  const map = new Map<string, DailyChartPoint>();
  for (const row of rows) {
    const existing = map.get(row.date);
    if (existing) {
      existing.input += row.total_input;
      existing.output += row.total_output;
      existing.cost += row.total_cost;
    } else {
      map.set(row.date, {
        date: row.date,
        label: formatShortDate(row.date),
        input: row.total_input,
        output: row.total_output,
        cost: row.total_cost,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function UsagePage() {
  // Data state
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [dailyUsage, setDailyUsage] = useState<DailyUsage[]>([]);
  const [loading, setLoading] = useState(true);

  // Time range
  const [selectedRange, setSelectedRange] = useState<string>('30 Days');

  // Import result banner
  const [importResult, setImportResult] = useState<ImportResult | null>(null);

  // Budget
  const [budget, setBudget] = useState<number | null>(null);

  // ------------------------------------------
  // Derived values
  // ------------------------------------------

  const currentDays = useMemo(
    () => TIME_RANGES.find((r) => r.label === selectedRange)?.days ?? 30,
    [selectedRange],
  );

  const fromDate = useMemo(() => getFromDate(currentDays), [currentDays]);

  const chartData = useMemo(() => groupByDate(dailyUsage), [dailyUsage]);

  const totalTokens = useMemo(
    () => (summary ? summary.total_input_tokens + summary.total_output_tokens : 0),
    [summary],
  );

  const cacheHitRate = useMemo(() => {
    if (!summary) return 0;
    const total = summary.total_input_tokens + summary.total_output_tokens;
    if (total === 0) return 0;
    return (summary.total_cache_read / total) * 100;
  }, [summary]);

  // Budget for current month
  const currentMonthCost = useMemo(() => {
    const now = new Date();
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    return dailyUsage
      .filter((d) => d.date >= monthStart)
      .reduce((sum, d) => sum + d.total_cost, 0);
  }, [dailyUsage]);

  const budgetPercent = useMemo(() => {
    if (!budget || budget <= 0) return 0;
    return (currentMonthCost / budget) * 100;
  }, [currentMonthCost, budget]);

  // ------------------------------------------
  // Data fetching
  // ------------------------------------------

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [summaryData, dailyData] = await Promise.all([
        getUsageSummary(fromDate),
        getDailyUsage(fromDate),
      ]);
      setSummary(summaryData);
      setDailyUsage(dailyData);
    } catch (err) {
      console.error('Failed to fetch usage data:', err);
    } finally {
      setLoading(false);
    }
  }, [fromDate]);

  const fetchBudget = useCallback(async () => {
    try {
      const setting = await getSetting('usage_monthly_budget');
      if (setting?.value) {
        const val = parseFloat(setting.value);
        if (!isNaN(val) && val > 0) {
          setBudget(val);
        }
      }
    } catch {
      // Ignore — budget is optional
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    fetchBudget();
  }, [fetchBudget]);

  // ------------------------------------------
  // Actions
  // ------------------------------------------

  async function handleImport() {
    try {
      const result = await importUsageLogs();
      setImportResult(result);
      await fetchData();
    } catch (err) {
      console.error('Import failed:', err);
    }
  }

  async function handleExport() {
    try {
      const csv = await exportUsageCsv(fromDate);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cloudcode-usage-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export failed:', err);
    }
  }

  async function handleSetBudget() {
    const input = window.prompt(
      'Enter monthly budget in dollars (e.g. 50.00):',
      budget?.toString() ?? '',
    );
    if (input === null) return;
    const val = parseFloat(input);
    if (isNaN(val) || val < 0) return;
    try {
      await setSetting('usage_monthly_budget', val.toString());
      setBudget(val > 0 ? val : null);
    } catch (err) {
      console.error('Failed to save budget:', err);
    }
  }

  // ------------------------------------------
  // Empty state
  // ------------------------------------------

  const isEmpty = !loading && summary && totalTokens === 0 && summary.total_requests === 0;

  // ------------------------------------------
  // Render
  // ------------------------------------------

  return (
    <div className="flex h-full flex-col">
      <ScrollArea className="flex-1">
        <div className="mx-auto max-w-7xl space-y-6 p-6">
          {/* Header */}
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-tight">Usage Dashboard</h1>
              <p className="text-muted-foreground mt-1">Track your AI usage and costs</p>
            </div>
            <div className="flex items-center gap-2">
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="outline" size="sm" onClick={handleImport}>
                      <Upload className="mr-1.5 h-4 w-4" />
                      Import Logs
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Import usage logs from agents</TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button variant="outline" size="sm" onClick={handleExport}>
                      <Download className="mr-1.5 h-4 w-4" />
                      Export CSV
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Export usage data as CSV</TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <Button variant="outline" size="sm" onClick={fetchData} disabled={loading}>
                <RefreshCw className={`mr-1.5 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
            </div>
          </div>

          {/* Import result banner */}
          {importResult && (
            <Card className="border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/30">
              <CardContent className="flex items-center justify-between py-3">
                <p className="text-sm">
                  Imported <strong>{importResult.imported}</strong> of{' '}
                  <strong>{importResult.total_parsed}</strong> records from{' '}
                  {importResult.sources.join(', ') || 'unknown sources'}.
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setImportResult(null)}
                  className="text-muted-foreground h-auto px-2 py-1 text-xs"
                >
                  Dismiss
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Time Range Tabs */}
          <Tabs value={selectedRange} onValueChange={setSelectedRange}>
            <TabsList>
              {TIME_RANGES.map((range) => (
                <TabsTrigger key={range.label} value={range.label}>
                  {range.label}
                </TabsTrigger>
              ))}
            </TabsList>

            {/* All tab contents share the same layout */}
            {TIME_RANGES.map((range) => (
              <TabsContent key={range.label} value={range.label} className="mt-0" />
            ))}
          </Tabs>

          {/* Empty state */}
          {isEmpty && (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-16">
                <BarChart3 className="text-muted-foreground mb-4 h-12 w-12" />
                <h3 className="text-lg font-semibold">No usage data yet</h3>
                <p className="text-muted-foreground mt-1 text-sm">
                  Start chatting with an agent or import logs to see your usage statistics.
                </p>
                <Button variant="outline" className="mt-4" onClick={handleImport}>
                  <Upload className="mr-1.5 h-4 w-4" />
                  Import Logs
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Dashboard content — only show when there is data */}
          {!isEmpty && (
            <>
              {/* Summary Cards */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total Tokens</CardTitle>
                    <Zap className="text-muted-foreground h-4 w-4" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{formatNumber(totalTokens)}</div>
                    <p className="text-muted-foreground text-xs">
                      {formatNumber(summary?.total_input_tokens ?? 0)} in /{' '}
                      {formatNumber(summary?.total_output_tokens ?? 0)} out
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total Cost</CardTitle>
                    <DollarSign className="text-muted-foreground h-4 w-4" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">
                      {formatCost(summary?.total_cost ?? 0)}
                    </div>
                    <p className="text-muted-foreground text-xs">
                      Across {summary?.total_requests ?? 0} requests
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Total Requests</CardTitle>
                    <Hash className="text-muted-foreground h-4 w-4" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">
                      {formatNumber(summary?.total_requests ?? 0)}
                    </div>
                    <p className="text-muted-foreground text-xs">
                      {summary?.by_model.length ?? 0} model
                      {(summary?.by_model.length ?? 0) !== 1 ? 's' : ''} used
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Cache Hit Rate</CardTitle>
                    <Percent className="text-muted-foreground h-4 w-4" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{cacheHitRate.toFixed(1)}%</div>
                    <p className="text-muted-foreground text-xs">
                      {formatNumber(summary?.total_cache_read ?? 0)} cached tokens read
                    </p>
                  </CardContent>
                </Card>
              </div>

              {/* Budget Alert */}
              {budget !== null && budget > 0 && (
                <Card>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CardTitle className="text-sm font-medium">Monthly Budget</CardTitle>
                        {budgetPercent >= 100 && (
                          <Badge variant="destructive" className="text-xs">
                            <AlertTriangle className="mr-1 h-3 w-3" />
                            Over budget
                          </Badge>
                        )}
                        {budgetPercent >= 80 && budgetPercent < 100 && (
                          <Badge variant="secondary" className="border-yellow-500/50 bg-yellow-100 text-xs text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300">
                            <AlertTriangle className="mr-1 h-3 w-3" />
                            Approaching limit
                          </Badge>
                        )}
                      </div>
                      <Button variant="ghost" size="sm" onClick={handleSetBudget}>
                        Set Budget
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center justify-between text-sm">
                      <span>
                        {formatCost(currentMonthCost)} of {formatCost(budget)}
                      </span>
                      <span className="text-muted-foreground">
                        {budgetPercent.toFixed(0)}%
                      </span>
                    </div>
                    <div className="bg-secondary mt-2 h-2 w-full overflow-hidden rounded-full">
                      <div
                        className={`h-full rounded-full transition-all ${
                          budgetPercent >= 100
                            ? 'bg-destructive'
                            : budgetPercent >= 80
                              ? 'bg-yellow-500'
                              : 'bg-primary'
                        }`}
                        style={{ width: `${Math.min(budgetPercent, 100)}%` }}
                      />
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* Budget setter when no budget is set */}
              {(budget === null || budget <= 0) && (
                <div className="flex items-center justify-end">
                  <Button variant="ghost" size="sm" onClick={handleSetBudget} className="text-muted-foreground text-xs">
                    <DollarSign className="mr-1 h-3 w-3" />
                    Set monthly budget
                  </Button>
                </div>
              )}

              {/* Charts Section */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Daily Token Usage */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Daily Token Usage</CardTitle>
                    <CardDescription>Input vs output tokens per day</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {chartData.length > 0 ? (
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                          <XAxis
                            dataKey="label"
                            tick={{ fontSize: 12 }}
                            className="fill-muted-foreground"
                          />
                          <YAxis
                            tick={{ fontSize: 12 }}
                            tickFormatter={(v: number) => formatNumber(v)}
                            className="fill-muted-foreground"
                          />
                          <RechartsTooltip
                            formatter={(value, name) => [
                              formatTokensWithCommas(Number(value ?? 0)),
                              String(name),
                            ]}
                            labelFormatter={(label) => String(label)}
                          />
                          <Legend />
                          <Bar
                            dataKey="input"
                            name="Input Tokens"
                            stackId="tokens"
                            fill="#3b82f6"
                            radius={[0, 0, 0, 0]}
                          />
                          <Bar
                            dataKey="output"
                            name="Output Tokens"
                            stackId="tokens"
                            fill="#10b981"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="text-muted-foreground flex h-[300px] items-center justify-center text-sm">
                        No daily data available
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Cost Over Time */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Cost Over Time</CardTitle>
                    <CardDescription>Daily spending trend</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {chartData.length > 0 ? (
                      <ResponsiveContainer width="100%" height={300}>
                        <LineChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                          <XAxis
                            dataKey="label"
                            tick={{ fontSize: 12 }}
                            className="fill-muted-foreground"
                          />
                          <YAxis
                            tick={{ fontSize: 12 }}
                            tickFormatter={(v: number) => `$${v.toFixed(2)}`}
                            className="fill-muted-foreground"
                          />
                          <RechartsTooltip
                            formatter={(value) => [formatCost(Number(value ?? 0)), 'Cost']}
                            labelFormatter={(label) => String(label)}
                          />
                          <Legend />
                          <Line
                            type="monotone"
                            dataKey="cost"
                            name="Daily Cost"
                            stroke="#f59e0b"
                            strokeWidth={2}
                            dot={{ r: 3 }}
                            activeDot={{ r: 5 }}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="text-muted-foreground flex h-[300px] items-center justify-center text-sm">
                        No daily data available
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Breakdown Section */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Usage by Agent */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Usage by Agent</CardTitle>
                    <CardDescription>Token and cost breakdown per agent</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {summary && summary.by_agent.length > 0 ? (
                      <div className="space-y-4">
                        <ResponsiveContainer width="100%" height={300}>
                          <PieChart>
                            <Pie
                              data={summary.by_agent}
                              dataKey="total_tokens"
                              nameKey="agent_id"
                              cx="50%"
                              cy="50%"
                              outerRadius={100}
                              label={(props: PieLabelRenderProps) => {
                                const payload = props.payload as Record<string, unknown> | undefined;
                                const id = String(payload?.agent_id ?? props.name ?? '');
                                const pct = Number(props.percent ?? 0);
                                return `${id} (${(pct * 100).toFixed(0)}%)`;
                              }}
                              labelLine
                            >
                              {summary.by_agent.map((_: AgentUsageSummary, index: number) => (
                                <Cell
                                  key={`agent-${index}`}
                                  fill={PIE_COLORS[index % PIE_COLORS.length]}
                                />
                              ))}
                            </Pie>
                            <RechartsTooltip
                              formatter={(value, name) => [
                                formatTokensWithCommas(Number(value ?? 0)),
                                String(name),
                              ]}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                        <Separator />
                        <div className="space-y-2">
                          {summary.by_agent.map((agent: AgentUsageSummary, index: number) => (
                            <div
                              key={agent.agent_id}
                              className="flex items-center justify-between text-sm"
                            >
                              <div className="flex items-center gap-2">
                                <div
                                  className="h-3 w-3 rounded-full"
                                  style={{
                                    backgroundColor: PIE_COLORS[index % PIE_COLORS.length],
                                  }}
                                />
                                <span className="font-medium">{agent.agent_id}</span>
                              </div>
                              <div className="text-muted-foreground flex items-center gap-4">
                                <span>{formatNumber(agent.total_tokens)} tokens</span>
                                <span>{formatCost(agent.total_cost)}</span>
                                <span>{agent.request_count} req</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="text-muted-foreground flex h-[300px] items-center justify-center text-sm">
                        No agent data available
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Usage by Model */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Usage by Model</CardTitle>
                    <CardDescription>Token and cost breakdown per model</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {summary && summary.by_model.length > 0 ? (
                      <div className="space-y-4">
                        <ResponsiveContainer width="100%" height={300}>
                          <PieChart>
                            <Pie
                              data={summary.by_model}
                              dataKey="total_cost"
                              nameKey="model"
                              cx="50%"
                              cy="50%"
                              outerRadius={100}
                              label={(props: PieLabelRenderProps) => {
                                const payload = props.payload as Record<string, unknown> | undefined;
                                const m = String(payload?.model ?? props.name ?? '');
                                const pct = Number(props.percent ?? 0);
                                return `${m} (${(pct * 100).toFixed(0)}%)`;
                              }}
                              labelLine
                            >
                              {summary.by_model.map((_: ModelUsageSummary, index: number) => (
                                <Cell
                                  key={`model-${index}`}
                                  fill={PIE_COLORS[index % PIE_COLORS.length]}
                                />
                              ))}
                            </Pie>
                            <RechartsTooltip
                              formatter={(value, name) => [
                                formatCost(Number(value ?? 0)),
                                String(name),
                              ]}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                        <Separator />
                        <div className="space-y-2">
                          {summary.by_model.map((model: ModelUsageSummary, index: number) => (
                            <div
                              key={model.model}
                              className="flex items-center justify-between text-sm"
                            >
                              <div className="flex items-center gap-2">
                                <div
                                  className="h-3 w-3 rounded-full"
                                  style={{
                                    backgroundColor: PIE_COLORS[index % PIE_COLORS.length],
                                  }}
                                />
                                <span className="max-w-[180px] truncate font-medium">
                                  {model.model}
                                </span>
                              </div>
                              <div className="text-muted-foreground flex items-center gap-4">
                                <span>{formatNumber(model.total_tokens)} tokens</span>
                                <span>{formatCost(model.total_cost)}</span>
                                <span>{model.request_count} req</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="text-muted-foreground flex h-[300px] items-center justify-center text-sm">
                        No model data available
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Breakdown Table */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Detailed Breakdown</CardTitle>
                  <CardDescription>
                    All daily usage records for the selected time range
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {dailyUsage.length > 0 ? (
                    <ScrollArea className="h-[400px]">
                      <table className="w-full text-sm">
                        <thead className="bg-muted/50 sticky top-0">
                          <tr className="border-b">
                            <th className="px-3 py-2 text-left font-medium">Date</th>
                            <th className="px-3 py-2 text-left font-medium">Agent</th>
                            <th className="px-3 py-2 text-left font-medium">Model</th>
                            <th className="px-3 py-2 text-right font-medium">Input Tokens</th>
                            <th className="px-3 py-2 text-right font-medium">Output Tokens</th>
                            <th className="px-3 py-2 text-right font-medium">Cache Read</th>
                            <th className="px-3 py-2 text-right font-medium">Cache Write</th>
                            <th className="px-3 py-2 text-right font-medium">Cost</th>
                            <th className="px-3 py-2 text-right font-medium">Requests</th>
                          </tr>
                        </thead>
                        <tbody>
                          {dailyUsage
                            .slice()
                            .sort((a, b) => b.date.localeCompare(a.date))
                            .map((row) => (
                              <tr
                                key={row.id}
                                className="hover:bg-muted/30 border-b transition-colors"
                              >
                                <td className="px-3 py-2 whitespace-nowrap">
                                  {formatShortDate(row.date)}
                                </td>
                                <td className="px-3 py-2">
                                  <span className="text-muted-foreground">
                                    {row.agent_id ?? '—'}
                                  </span>
                                </td>
                                <td className="max-w-[160px] truncate px-3 py-2">{row.model}</td>
                                <td className="px-3 py-2 text-right font-mono">
                                  {formatTokensWithCommas(row.total_input)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                  {formatTokensWithCommas(row.total_output)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                  {formatTokensWithCommas(row.total_cache_read)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                  {formatTokensWithCommas(row.total_cache_write)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                  {formatCost(row.total_cost)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono">
                                  {row.request_count}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </ScrollArea>
                  ) : (
                    <div className="text-muted-foreground flex h-32 items-center justify-center text-sm">
                      No records for the selected time range
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
