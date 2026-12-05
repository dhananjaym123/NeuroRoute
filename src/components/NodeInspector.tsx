import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  FileCode2,
  GitFork,
  ShieldCheck,
  SkipForward,
  Wrench,
} from 'lucide-react';
import type { GraphNodeTrace } from '../../shared/types';
import { ComplexityBars } from './Charts';

interface NodeInspectorProps {
  node: GraphNodeTrace | null;
}

export const NodeInspector: React.FC<NodeInspectorProps> = ({ node }) => {
  if (!node) {
    return (
      <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-6 text-center">
        <GitFork className="mb-3 h-7 w-7 text-[#6B645C]" />
        <p className="text-[13px] font-medium text-[#F5F2EB]">Glass-Box Node Inspector</p>
        <p className="mt-1 max-w-xs text-[11.5px] text-[#6B645C]">
          Click any node in the DAG above (active or pruned) to inspect its routing rationale,
          token metrics, similarity scores, and intermediate payload.
        </p>
      </div>
    );
  }

  const totalTokens =
    node.metrics.promptTokens + node.metrics.candidatesTokens + node.metrics.thinkingTokens;

  const badgeStyle =
    node.status === 'completed'
      ? 'bg-[#7EC699]/15 text-[#7EC699] border-[#7EC699]/30'
      : node.status === 'escalated'
        ? 'bg-[#D19A66]/15 text-[#D19A66] border-[#D19A66]/35'
        : node.status === 'running'
          ? 'bg-[#E5C07B]/20 text-[#E5C07B] border-[#E5C07B]/35'
          : node.status === 'skipped'
            ? 'bg-[#1E1B18] text-[#6B645C] border-[rgba(255,245,230,0.08)]'
            : 'bg-[#1E1B18] text-[#A8A095] border-[rgba(255,245,230,0.1)]';

  return (
    <div className="flex h-full flex-col gap-3.5 rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-4">
      {/* Node Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[rgba(255,245,230,0.07)] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-[14px] font-semibold text-[#F5F2EB]">{node.label}</h3>
            <span
              className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${badgeStyle}`}
            >
              {node.status === 'skipped' ? 'PRUNED' : node.status}
            </span>
          </div>
          <p className="mt-0.5 font-mono text-[11px] text-[#A8A095]">
            Component: <span className="text-[#E5C07B]">{node.componentName}</span>
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 text-right font-mono text-[11px] tabular-nums">
          <div className="rounded-lg border border-[rgba(255,245,230,0.07)] bg-[#080706] px-2.5 py-1.5">
            <div className="text-[9.5px] text-[#6B645C]">LATENCY</div>
            <div className="text-[#F5F2EB]">{node.metrics.latencyMs}ms</div>
          </div>
          <div className="rounded-lg border border-[rgba(255,245,230,0.07)] bg-[#080706] px-2.5 py-1.5">
            <div className="text-[9.5px] text-[#6B645C]">TOKENS</div>
            <div className="text-[#F5F2EB]">{totalTokens}</div>
          </div>
          <div className="rounded-lg border border-[rgba(255,245,230,0.07)] bg-[#080706] px-2.5 py-1.5">
            <div className="text-[9.5px] text-[#6B645C]">COST</div>
            <div className="text-[#7EC699]">${node.metrics.costUsd.toFixed(5)}</div>
          </div>
        </div>
      </div>

      {/* Why Selected or Pruned */}
      <div
        className={`rounded-xl border p-3 text-[12px] ${
          node.status === 'skipped'
            ? 'border-[rgba(255,245,230,0.08)] bg-[#080706] text-[#A8A095]'
            : node.status === 'escalated'
              ? 'border-[#D19A66]/35 bg-[#D19A66]/10 text-[#F5F2EB]'
              : 'border-[#E5C07B]/30 bg-[#1E1B18] text-[#F5F2EB]'
        }`}
      >
        <div className="mb-1 flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#E5C07B]">
          {node.status === 'skipped' ? (
            <>
              <SkipForward className="h-3.5 w-3.5 text-[#6B645C]" /> Pruning Decision
            </>
          ) : (
            <>
              <Cpu className="h-3.5 w-3.5" /> Routing Rationale
            </>
          )}
        </div>
        <p className="leading-relaxed text-[#A8A095]">{node.decisionReason}</p>
      </div>

      {/* Rich Structured Metadata */}
      {node.metadata?.complexity && (
        <div className="space-y-3 rounded-xl border border-[rgba(255,245,230,0.07)] bg-[#080706] p-3.5">
          <div className="flex items-center justify-between">
            <span className="text-[11.5px] font-semibold text-[#F5F2EB]">
              5-Axis Complexity Decomposition
            </span>
            <span className="rounded-full border border-[#E5C07B]/30 bg-[#1E1B18] px-2 py-0.5 font-mono text-[10.5px] text-[#E5C07B] tabular-nums">
              {node.metadata.complexity.intentCategory} · Score{' '}
              {(node.metadata.complexity.overallScore * 100).toFixed(0)}%
            </span>
          </div>
          <ComplexityBars dimensions={node.metadata.complexity.dimensions} />
        </div>
      )}

      {node.metadata?.chunks && node.metadata.chunks.length > 0 && (
        <div className="space-y-2.5 rounded-xl border border-[rgba(255,245,230,0.07)] bg-[#080706] p-3.5">
          <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#E5C07B]">
            <Database className="h-3.5 w-3.5" />
            Retrieved Semantic Evidence (gemini-embedding-001)
          </div>
          <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
            {node.metadata.chunks.map((chunk) => (
              <div
                key={chunk.id}
                className="rounded-lg border border-[rgba(255,245,230,0.07)] bg-[#141210] p-2.5"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-[#F5F2EB]">{chunk.docTitle}</span>
                  <span className="font-mono text-[#7EC699] tabular-nums">
                    {(chunk.similarity * 100).toFixed(1)}% match
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#A8A095]">
                  {chunk.content}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {node.metadata?.toolResult && (
        <div className="space-y-2 rounded-xl border border-[rgba(255,245,230,0.07)] bg-[#080706] p-3.5">
          <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#7EC699]">
            <Wrench className="h-3.5 w-3.5" />
            Deterministic Tool Output ({node.metadata.toolName})
          </div>
          <pre className="max-h-44 overflow-auto rounded-lg border border-[rgba(255,245,230,0.06)] bg-[#0B0A09] p-2.5 font-mono text-[10.5px] text-[#A8A095]">
            {JSON.stringify(node.metadata.toolResult, null, 2)}
          </pre>
        </div>
      )}

      {node.metadata?.confidence && (
        <div className="space-y-2.5 rounded-xl border border-[rgba(255,245,230,0.07)] bg-[#080706] p-3.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#F5F2EB]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#E5C07B]" />
              Confidence Calibration Report
            </span>
            <span
              className={`font-mono text-[12px] font-semibold tabular-nums ${
                node.metadata.confidence.shouldEscalate ? 'text-[#D19A66]' : 'text-[#7EC699]'
              }`}
            >
              {(node.metadata.confidence.overall * 100).toFixed(1)}%
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 font-mono text-[10.5px] tabular-nums">
            <div className="rounded-lg border border-[rgba(255,245,230,0.06)] bg-[#141210] p-2">
              <div className="text-[#6B645C]">Grounding</div>
              <div className="text-[#F5F2EB]">
                {(node.metadata.confidence.grounding * 100).toFixed(0)}%
              </div>
            </div>
            <div className="rounded-lg border border-[rgba(255,245,230,0.06)] bg-[#141210] p-2">
              <div className="text-[#6B645C]">Consistency</div>
              <div className="text-[#F5F2EB]">
                {(node.metadata.confidence.consistency * 100).toFixed(0)}%
              </div>
            </div>
            <div className="rounded-lg border border-[rgba(255,245,230,0.06)] bg-[#141210] p-2">
              <div className="text-[#6B645C]">Complete</div>
              <div className="text-[#F5F2EB]">
                {(node.metadata.confidence.completeness * 100).toFixed(0)}%
              </div>
            </div>
          </div>
          {node.metadata.confidence.uncertaintyFlags.length > 0 && (
            <div className="space-y-1">
              {node.metadata.confidence.uncertaintyFlags.map((flag, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-1.5 text-[11px] text-[#D19A66]"
                >
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                  <span>{flag}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {node.metadata?.verifierCritique && (
        <div className="space-y-1.5 rounded-xl border border-[#D19A66]/30 bg-[#D19A66]/10 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#D19A66]">
            <FileCode2 className="h-3.5 w-3.5" />
            Internal Thinking / Verification Trace
            {node.metrics.thinkingTokens > 0 && (
              <span className="ml-auto font-mono text-[10px] text-[#E5C07B] tabular-nums">
                {node.metrics.thinkingTokens} thinking tokens
              </span>
            )}
          </div>
          <p className="max-h-36 overflow-y-auto whitespace-pre-wrap text-[11px] leading-relaxed text-[#F5F2EB]/90">
            {node.metadata.verifierCritique}
          </p>
        </div>
      )}

      {/* Input / Output Payload Previews */}
      {(node.inputPreview || node.outputPreview) && (
        <div className="grid grid-cols-1 gap-2.5 pt-1">
          {node.inputPreview && (
            <div className="rounded-xl border border-[rgba(255,245,230,0.06)] bg-[#080706] p-2.5">
              <div className="mb-1 font-mono text-[9.5px] uppercase tracking-wider text-[#6B645C]">
                Node Input Payload
              </div>
              <p className="max-h-20 overflow-y-auto whitespace-pre-wrap font-mono text-[10.5px] text-[#A8A095]">
                {node.inputPreview}
              </p>
            </div>
          )}
          {node.outputPreview && (
            <div className="rounded-xl border border-[rgba(255,245,230,0.06)] bg-[#080706] p-2.5">
              <div className="mb-1 flex items-center gap-1 font-mono text-[9.5px] uppercase tracking-wider text-[#6B645C]">
                <CheckCircle2 className="h-3 w-3 text-[#7EC699]" />
                Node Output
              </div>
              <p className="max-h-28 overflow-y-auto whitespace-pre-wrap font-mono text-[10.5px] text-[#F5F2EB]">
                {node.outputPreview}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
