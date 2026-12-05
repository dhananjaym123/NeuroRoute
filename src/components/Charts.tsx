import React from 'react';
import type { BenchmarkCaseResult, ComplexityDimensions, GraphNodeTrace } from '../../shared/types';

export const ComplexityBars: React.FC<{ dimensions: ComplexityDimensions }> = ({
  dimensions,
}) => {
  const axes = [
    { key: 'reasoningDepth', label: 'Reasoning Depth', value: dimensions.reasoningDepth, color: '#E5C07B' },
    { key: 'domainRisk', label: 'Domain Risk', value: dimensions.domainRisk, color: '#D19A66' },
    { key: 'knowledgeDependency', label: 'Knowledge / RAG', value: dimensions.knowledgeDependency, color: '#7EC699' },
    { key: 'toolNecessity', label: 'Tool Necessity', value: dimensions.toolNecessity, color: '#7EC699' },
    { key: 'modalityComplexity', label: 'Multimodal Load', value: dimensions.modalityComplexity, color: '#E06C75' },
  ];

  return (
    <div className="space-y-2.5">
      {axes.map((axis) => {
        const pct = Math.round(axis.value * 100);
        return (
          <div key={axis.key} className="space-y-1">
            <div className="flex items-center justify-between text-[11.5px]">
              <span className="text-[#A8A095]">{axis.label}</span>
              <span className="font-mono text-[#F5F2EB] tabular-nums">{pct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#080706]">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${Math.max(3, pct)}%`, backgroundColor: axis.color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const LatencyWaterfall: React.FC<{
  nodes: GraphNodeTrace[];
  totalLatencyMs: number;
  fixedBaselineMs: number;
}> = ({ nodes, totalLatencyMs, fixedBaselineMs }) => {
  const executed = nodes.filter(
    (n) => n.status !== 'skipped' && n.metrics.latencyMs > 0 && n.id !== 'input' && n.id !== 'output'
  );
  const maxVal = Math.max(fixedBaselineMs, totalLatencyMs, 500);

  const colorForType = (type: string) => {
    if (type === 'complexity' || type === 'planner' || type === 'rag') return '#E5C07B';
    if (type === 'tool' || type === 'model_small' || type === 'confidence') return '#7EC699';
    if (type === 'vision' || type === 'audio') return '#E06C75';
    if (type === 'verifier' || type === 'model_heavy') return '#D19A66';
    return '#E5C07B';
  };

  return (
    <div className="rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className="text-[13px] font-semibold text-[#F5F2EB]">
            Execution Latency Breakdown vs Fixed Pipeline
          </h3>
          <p className="text-[11px] text-[#6B645C]">
            Per-node compute time compared against a non-adaptive heavy baseline
          </p>
        </div>
        <div className="text-right font-mono text-[11px] tabular-nums">
          <span className="text-[#7EC699]">{totalLatencyMs} ms</span>
          <span className="text-[#6B645C]"> vs {fixedBaselineMs} ms fixed</span>
        </div>
      </div>

      <div className="space-y-2">
        {executed.map((node) => {
          const widthPct = Math.max(2, (node.metrics.latencyMs / maxVal) * 100);
          return (
            <div key={node.id} className="grid grid-cols-[140px_1fr_64px] items-center gap-3 text-[11.5px]">
              <span className="truncate text-[#A8A095]">{node.label}</span>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#080706]">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${widthPct}%`,
                    backgroundColor: colorForType(node.type),
                  }}
                />
              </div>
              <span className="text-right font-mono text-[#A8A095] tabular-nums">
                {node.metrics.latencyMs}ms
              </span>
            </div>
          );
        })}

        {/* Reference Fixed Heavy Baseline */}
        <div className="mt-2 grid grid-cols-[140px_1fr_64px] items-center gap-3 border-t border-[rgba(255,245,230,0.07)] pt-2 text-[11.5px]">
          <span className="text-[#6B645C]">Fixed Heavy Baseline</span>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#080706]">
            <div
              className="baseline-hatch h-full rounded-full"
              style={{ width: `${(fixedBaselineMs / maxVal) * 100}%` }}
            />
          </div>
          <span className="text-right font-mono text-[#6B645C] tabular-nums">
            {fixedBaselineMs}ms
          </span>
        </div>
      </div>
    </div>
  );
};

export const BenchmarkComparisonCharts: React.FC<{ results: BenchmarkCaseResult[] }> = ({
  results,
}) => {
  if (!results.length) return null;

  const maxLatency = Math.max(
    ...results.flatMap((r) => [r.adaptive.latencyMs, r.fixed.latencyMs]),
    100
  );
  const maxCost = Math.max(
    ...results.flatMap((r) => [r.adaptive.costUsd, r.fixed.costUsd]),
    0.0001
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Latency Comparison Chart */}
      <div className="rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-[13.5px] font-semibold text-[#F5F2EB]">Latency Comparison (ms)</h3>
            <p className="text-[11px] text-[#6B645C]">Lower is faster · Live measured API wall time</p>
          </div>
          <div className="flex items-center gap-3 text-[11px]">
            <span className="flex items-center gap-1.5 text-[#E5C07B]">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#E5C07B]" /> NeuroRoute
            </span>
            <span className="flex items-center gap-1.5 text-[#A8A095]">
              <span className="baseline-hatch h-2.5 w-2.5 rounded-sm" /> Fixed Heavy
            </span>
          </div>
        </div>

        <div className="space-y-3.5">
          {results.map((r) => (
            <div key={r.id} className="space-y-1.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-[#F5F2EB]">{r.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    r.latencyReductionPct >= 0 ? 'text-[#7EC699]' : 'text-[#D19A66]'
                  }`}
                >
                  {r.latencyReductionPct >= 0
                    ? `-${r.latencyReductionPct}% faster`
                    : `+${Math.abs(r.latencyReductionPct)}%`}
                </span>
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#080706]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#E5C07B] to-[#7EC699]"
                      style={{ width: `${Math.max(4, (r.adaptive.latencyMs / maxLatency) * 100)}%` }}
                    />
                  </div>
                  <span className="w-16 text-right font-mono text-[11px] text-[#E5C07B] tabular-nums">
                    {r.adaptive.latencyMs}ms
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#080706]">
                    <div
                      className="baseline-hatch h-full rounded-full"
                      style={{ width: `${Math.max(4, (r.fixed.latencyMs / maxLatency) * 100)}%` }}
                    />
                  </div>
                  <span className="w-16 text-right font-mono text-[11px] text-[#6B645C] tabular-nums">
                    {r.fixed.latencyMs}ms
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Cost Comparison Chart */}
      <div className="rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-[13.5px] font-semibold text-[#F5F2EB]">Inference Cost (USD)</h3>
            <p className="text-[11px] text-[#6B645C]">Lower is cheaper · Real input/output/thinking tokens</p>
          </div>
          <div className="flex items-center gap-3 text-[11px]">
            <span className="flex items-center gap-1.5 text-[#7EC699]">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#7EC699]" /> NeuroRoute
            </span>
            <span className="flex items-center gap-1.5 text-[#A8A095]">
              <span className="baseline-hatch h-2.5 w-2.5 rounded-sm" /> Fixed Heavy
            </span>
          </div>
        </div>

        <div className="space-y-3.5">
          {results.map((r) => (
            <div key={r.id} className="space-y-1.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-[#F5F2EB]">{r.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    r.costReductionPct >= 0 ? 'text-[#7EC699]' : 'text-[#D19A66]'
                  }`}
                >
                  {r.costReductionPct >= 0
                    ? `-${r.costReductionPct}% cost`
                    : `+${Math.abs(r.costReductionPct)}%`}
                </span>
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#080706]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#E5C07B] to-[#7EC699]"
                      style={{ width: `${Math.max(4, (r.adaptive.costUsd / maxCost) * 100)}%` }}
                    />
                  </div>
                  <span className="w-20 text-right font-mono text-[11px] text-[#7EC699] tabular-nums">
                    ${r.adaptive.costUsd.toFixed(5)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#080706]">
                    <div
                      className="baseline-hatch h-full rounded-full"
                      style={{ width: `${Math.max(4, (r.fixed.costUsd / maxCost) * 100)}%` }}
                    />
                  </div>
                  <span className="w-20 text-right font-mono text-[11px] text-[#6B645C] tabular-nums">
                    ${r.fixed.costUsd.toFixed(5)}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
