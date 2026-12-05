import React, { useState } from 'react';
import { BarChart3, Play, Sparkles, TrendingDown, Zap } from 'lucide-react';
import type { BenchmarkCaseResult, RoutingPolicy } from '../../shared/types';
import { BenchmarkComparisonCharts } from './Charts';

interface BenchmarkViewProps {
  policy: RoutingPolicy;
}

export const BenchmarkView: React.FC<BenchmarkViewProps> = ({ policy }) => {
  const [running, setRunning] = useState(false);
  const [activeCaseLabel, setActiveCaseLabel] = useState<string | null>(null);
  const [results, setResults] = useState<BenchmarkCaseResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  const runLiveBenchmark = async () => {
    setRunning(true);
    setResults([]);
    setError(null);
    setActiveCaseLabel('Initializing Semantic Embeddings...');

    try {
      const response = await fetch('/api/benchmark/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ policy }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';

        for (const raw of parts) {
          const line = raw.trim();
          if (!line.startsWith('data:')) continue;
          const evt = JSON.parse(line.slice(5).trim()) as {
            type: string;
            payload: unknown;
          };
          if (evt.type === 'case_start') {
            const p = evt.payload as { label: string };
            setActiveCaseLabel(`Evaluating: ${p.label} (Adaptive vs Fixed Heavy)...`);
          } else if (evt.type === 'case_complete') {
            const p = evt.payload as BenchmarkCaseResult;
            setResults((prev) => [...prev, p]);
          } else if (evt.type === 'benchmark_error') {
            const p = evt.payload as { error: string };
            setError(p.error);
          } else if (evt.type === 'benchmark_complete') {
            setActiveCaseLabel(null);
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
      setActiveCaseLabel(null);
    }
  };

  const avgLatencySaved = results.length
    ? Math.round(results.reduce((acc, r) => acc + r.latencyReductionPct, 0) / results.length)
    : null;
  const avgCostSaved = results.length
    ? Math.round(results.reduce((acc, r) => acc + r.costReductionPct, 0) / results.length)
    : null;
  const totalAdaptiveTokens = results.reduce((acc, r) => acc + r.adaptive.tokens, 0);
  const totalFixedTokens = results.reduce((acc, r) => acc + r.fixed.tokens, 0);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#E5C07B]" />
            <h2 className="text-[16px] font-semibold text-[#F5F2EB]">
              Empirical Benchmark: NeuroRoute Adaptive vs Fixed Heavy Pipeline
            </h2>
          </div>
          <p className="text-[12.5px] text-[#A8A095]">
            Executes 4 representative workloads live against both NeuroRoute and a fixed heavy
            baseline (Mandatory RAG + 3K Thinking + Mandatory Verifier) to quantify real savings.
          </p>
        </div>

        <button
          onClick={runLiveBenchmark}
          disabled={running}
          className="btn-champagne inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-[13px] disabled:opacity-50"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          {running ? 'Running Live Benchmark...' : 'Run Live Comparison'}
        </button>
      </div>

      {activeCaseLabel && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#E5C07B]/35 bg-[#1E1B18] px-4 py-3 text-[12.5px] text-[#F5F2EB]">
          <Sparkles className="h-4 w-4 animate-spin text-[#E5C07B]" />
          <span>{activeCaseLabel}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-[#E06C75]/35 bg-[#E06C75]/10 px-4 py-3 text-[12.5px] text-[#E06C75]">
          Benchmark error: {error}
        </div>
      )}

      {/* KPI Summary Cards */}
      {results.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-4">
            <div className="flex items-center justify-between text-[11.5px] text-[#A8A095]">
              <span>Avg Latency Reduction</span>
              <Zap className="h-4 w-4 text-[#E5C07B]" />
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold text-[#F5F2EB] tabular-nums">
              {avgLatencySaved}%
            </div>
            <div className="mt-1 text-[11px] text-[#7EC699]">
              Measured wall-clock speedup across mixed queries
            </div>
          </div>

          <div className="rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-4">
            <div className="flex items-center justify-between text-[11.5px] text-[#A8A095]">
              <span>Avg Cost Reduction</span>
              <TrendingDown className="h-4 w-4 text-[#7EC699]" />
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold text-[#7EC699] tabular-nums">
              {avgCostSaved}%
            </div>
            <div className="mt-1 text-[11px] text-[#A8A095]">
              Adaptive pruning eliminates redundant heavy calls
            </div>
          </div>

          <div className="rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-4">
            <div className="flex items-center justify-between text-[11.5px] text-[#A8A095]">
              <span>Total Tokens Used</span>
              <Sparkles className="h-4 w-4 text-[#E5C07B]" />
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold text-[#F5F2EB] tabular-nums">
              {totalAdaptiveTokens.toLocaleString()}
              <span className="ml-2 text-sm font-normal text-[#6B645C]">
                vs {totalFixedTokens.toLocaleString()}
              </span>
            </div>
            <div className="mt-1 text-[11px] text-[#A8A095]">
              NeuroRoute vs Fixed Heavy total token footprint
            </div>
          </div>
        </div>
      )}

      {/* Visual Bar Charts */}
      <BenchmarkComparisonCharts results={results} />

      {/* Detailed Pathway Comparison Table */}
      {results.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210]">
          <div className="border-b border-[rgba(255,245,230,0.07)] px-5 py-3.5">
            <h3 className="text-[13.5px] font-semibold text-[#F5F2EB]">
              Per-Workload Dynamic Pathway Breakdown
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="border-b border-[rgba(255,245,230,0.07)] bg-[#080706] font-mono text-[10.5px] uppercase text-[#6B645C]">
                <tr>
                  <th className="px-4 py-3">Workload</th>
                  <th className="px-4 py-3">NeuroRoute Path Chosen</th>
                  <th className="px-4 py-3">Adaptive</th>
                  <th className="px-4 py-3">Fixed Heavy</th>
                  <th className="px-4 py-3 text-right">Savings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(255,245,230,0.06)]">
                {results.map((r) => (
                  <tr key={r.id} className="hover:bg-[#1E1B18]/50">
                    <td className="px-4 py-3.5 align-top">
                      <div className="font-medium text-[#F5F2EB]">{r.label}</div>
                      <div className="mt-0.5 max-w-xs text-[11px] text-[#6B645C]">{r.prompt}</div>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <div className="flex flex-wrap gap-1">
                        {r.adaptive.path.map((step, i) => (
                          <span
                            key={i}
                            className="rounded-md border border-[#E5C07B]/30 bg-[#1E1B18] px-2 py-0.5 font-mono text-[10px] text-[#E5C07B]"
                          >
                            {step}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-top font-mono text-[11.5px] tabular-nums">
                      <div className="text-[#F5F2EB]">{r.adaptive.latencyMs} ms</div>
                      <div className="text-[#7EC699]">${r.adaptive.costUsd.toFixed(5)}</div>
                      <div className="text-[10.5px] text-[#6B645C]">{r.adaptive.tokens} tok</div>
                    </td>
                    <td className="px-4 py-3.5 align-top font-mono text-[11.5px] tabular-nums">
                      <div className="text-[#A8A095]">{r.fixed.latencyMs} ms</div>
                      <div className="text-[#A8A095]">${r.fixed.costUsd.toFixed(5)}</div>
                      <div className="text-[10.5px] text-[#6B645C]">{r.fixed.tokens} tok</div>
                    </td>
                    <td className="px-4 py-3.5 align-top text-right font-mono text-[11.5px] tabular-nums">
                      <div className="text-[#7EC699]">-{r.latencyReductionPct}% time</div>
                      <div className="text-[#7EC699]">-{r.costReductionPct}% cost</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!running && results.length === 0 && (
        <div className="rounded-2xl border border-dashed border-[rgba(255,245,230,0.12)] bg-[#141210] p-10 text-center">
          <BarChart3 className="mx-auto mb-3 h-8 w-8 text-[#6B645C]" />
          <p className="text-[13.5px] font-medium text-[#F5F2EB]">
            Click &ldquo;Run Live Comparison&rdquo; to execute real Gemini API benchmarks
          </p>
          <p className="mt-1 text-[12px] text-[#6B645C]">
            Measures actual latency, token consumption, and USD cost across Easy, RAG, Tool, and
            High-Risk queries.
          </p>
        </div>
      )}
    </div>
  );
};
