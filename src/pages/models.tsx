import { useState, useMemo } from "react";
import { Search, Calculator } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import type { Model } from "@/lib/types";

const MODELS: Model[] = [
  { id: "claude-sonnet-4-20250514", provider: "anthropic", display_name: "Claude Sonnet 4", input_price: 3.0, output_price: 15.0, cache_read_price: 0.3, cache_write_price: 3.75, context_window: 200000, max_output: 64000, supports_vision: true, supports_audio: false, updated_at: null },
  { id: "claude-opus-4-20250514", provider: "anthropic", display_name: "Claude Opus 4", input_price: 15.0, output_price: 75.0, cache_read_price: 1.5, cache_write_price: 18.75, context_window: 200000, max_output: 32000, supports_vision: true, supports_audio: false, updated_at: null },
  { id: "claude-haiku-3.5", provider: "anthropic", display_name: "Claude 3.5 Haiku", input_price: 0.80, output_price: 4.0, cache_read_price: 0.08, cache_write_price: 1.0, context_window: 200000, max_output: 8192, supports_vision: true, supports_audio: false, updated_at: null },
  { id: "gpt-4o", provider: "openai", display_name: "GPT-4o", input_price: 2.5, output_price: 10.0, cache_read_price: 1.25, cache_write_price: null, context_window: 128000, max_output: 16384, supports_vision: true, supports_audio: true, updated_at: null },
  { id: "o3", provider: "openai", display_name: "o3", input_price: 2.0, output_price: 8.0, cache_read_price: 0.5, cache_write_price: null, context_window: 200000, max_output: 100000, supports_vision: true, supports_audio: false, updated_at: null },
  { id: "o4-mini", provider: "openai", display_name: "o4-mini", input_price: 1.10, output_price: 4.40, cache_read_price: 0.275, cache_write_price: null, context_window: 200000, max_output: 100000, supports_vision: true, supports_audio: false, updated_at: null },
  { id: "gemini-2.5-pro", provider: "google", display_name: "Gemini 2.5 Pro", input_price: 1.25, output_price: 10.0, cache_read_price: 0.315, cache_write_price: null, context_window: 1048576, max_output: 65536, supports_vision: true, supports_audio: true, updated_at: null },
  { id: "gemini-2.5-flash", provider: "google", display_name: "Gemini 2.5 Flash", input_price: 0.15, output_price: 0.60, cache_read_price: 0.0375, cache_write_price: null, context_window: 1048576, max_output: 65536, supports_vision: true, supports_audio: true, updated_at: null },
];

const PROVIDER_COLORS: Record<string, string> = {
  anthropic: "bg-orange-500",
  openai: "bg-green-500",
  google: "bg-blue-500",
};

const PROVIDER_LABELS: Record<string, string> = {
  anthropic: "Anthropic",
  openai: "OpenAI",
  google: "Google",
};

function formatNumber(num: number | null): string {
  if (num === null) return "-";
  if (num >= 1000000) return `${num / 1000000}M`;
  if (num >= 1000) return `${num / 1000}K`;
  return num.toString();
}

function formatPrice(price: number | null): string {
  if (price === null) return "-";
  return `$${price.toFixed(2)}`;
}

export default function ModelsPage() {
  const [search, setSearch] = useState("");
  const [provider, setProvider] = useState<string>("all");
  const [calcInputTokens, setCalcInputTokens] = useState<number>(1000);
  const [calcOutputTokens, setCalcOutputTokens] = useState<number>(500);
  const [calcModel, setCalcModel] = useState<string>(MODELS[0].id);

  const filteredModels = useMemo(() => {
    return MODELS.filter((m) => {
      const matchesSearch = m.display_name.toLowerCase().includes(search.toLowerCase());
      const matchesProvider = provider === "all" || m.provider === provider;
      return matchesSearch && matchesProvider;
    });
  }, [search, provider]);

  const selectedModel = useMemo(() => {
    return MODELS.find((m) => m.id === calcModel);
  }, [calcModel]);

  const estimatedCost = useMemo(() => {
    if (!selectedModel) return 0;
    const inputCost = (calcInputTokens / 1000000) * (selectedModel.input_price || 0);
    const outputCost = (calcOutputTokens / 1000000) * (selectedModel.output_price || 0);
    return inputCost + outputCost;
  }, [selectedModel, calcInputTokens, calcOutputTokens]);

  return (
    <div className="flex flex-col h-full p-6 gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Models</h1>
        <p className="text-muted-foreground text-sm">AI model pricing and capabilities reference</p>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <Tabs value={provider} onValueChange={setProvider}>
          <TabsList>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="anthropic">Anthropic</TabsTrigger>
            <TabsTrigger value="openai">OpenAI</TabsTrigger>
            <TabsTrigger value="google">Google</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search models..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredModels.map((model) => (
          <Card key={model.id} className="flex flex-col">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold">{model.display_name}</CardTitle>
                <Badge className={`${PROVIDER_COLORS[model.provider]} text-white`}>
                  {PROVIDER_LABELS[model.provider]}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="text-muted-foreground text-xs">Input</p>
                  <p className="font-medium">{formatPrice(model.input_price)} / 1M</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Output</p>
                  <p className="font-medium">{formatPrice(model.output_price)} / 1M</p>
                </div>
              </div>
              {model.cache_read_price !== null && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="text-muted-foreground text-xs">Cache Read</p>
                    <p className="font-medium">{formatPrice(model.cache_read_price)} / 1M</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground text-xs">Cache Write</p>
                    <p className="font-medium">{formatPrice(model.cache_write_price)} / 1M</p>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="text-muted-foreground text-xs">Context Window</p>
                  <p className="font-medium">{formatNumber(model.context_window)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Max Output</p>
                  <p className="font-medium">{formatNumber(model.max_output)}</p>
                </div>
              </div>
              <div className="flex gap-2 pt-1">
                {model.supports_vision && (
                  <Badge variant="outline" className="text-xs">Vision</Badge>
                )}
                {model.supports_audio && (
                  <Badge variant="outline" className="text-xs">Audio</Badge>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Separator />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Calculator className="h-4 w-4" />
            Cost Calculator
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row gap-4 items-end">
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Model</label>
              <select
                value={calcModel}
                onChange={(e) => setCalcModel(e.target.value)}
                className="h-9 px-3 rounded-md border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {MODELS.map((m) => (
                  <option key={m.id} value={m.id}>{m.display_name}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Input Tokens</label>
              <Input
                type="number"
                value={calcInputTokens}
                onChange={(e) => setCalcInputTokens(Number(e.target.value))}
                className="w-32"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Output Tokens</label>
              <Input
                type="number"
                value={calcOutputTokens}
                onChange={(e) => setCalcOutputTokens(Number(e.target.value))}
                className="w-32"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Estimated Cost</label>
              <p className="text-lg font-semibold h-9 flex items-center">
                ${estimatedCost.toFixed(4)}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
