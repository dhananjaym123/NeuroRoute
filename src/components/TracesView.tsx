import React from 'react';
import { ArrowUpRight, History, ShieldAlert, Zap } from 'lucide-react';
import type { TraceRecord } from '../../shared/types';

interface TracesViewProps {
  traces: TraceRecord[];
  onInspectTrace: (trace: TraceRecord) => void;
}

export const TracesView: React.FC<TracesViewProps> = ({ traces, onInspectTrace }) => {
  const completed = traces.filter((t) => t.status === 'completed');
  const avgLatency = completed.length
    ? Math.round(completed.reduce((s, t) => s + t.totals.totalLatencyMs, 0) / completed.length)
    : 0;
  const avgCostSaved = completed.length
    ? Math.round(completed.reduce((s, t) => s + t.totals.costSavedPct, 0) / completed.length)
    : 0;
  const escalatedCount = completed.filter((t) => t.totals.escalated).length;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-5">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-[#E5C07B]" />
          <h2 className="text-[16px] font-semibold text-[#F5F2EB]">
            Session Inference Telemetry &amp; Audit Log
          </h2>
        </div>
        <p className="mt-1 text-[12.5px] text-[#A8A095]">
          Every routed request is logged with its full DAG execution state, pruned nodes, confidence
          score, and savings. Click any trace to reload it into the Live Router.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[rgba(255,245,230,0.07)] bg-[#080706] p-3.5">
            <div className="text-[11px] text-[#6B645C]">Total Queries</div>
            <div className="mt-1 font-mono text-xl font-semibold text-[#F5F2EB] tabular-nums">
              {completed.length}
            </div>
          </div>
          <div className="rounded-xl border border-[rgba(255,245,230,0.07)] bg-[#080706] p-3.5">
            <div className="text-[11px] text-[#6B645C]">Avg Latency</div>
            <div className="mt-1 font-mono text-xl font-semibold text-[#E5C07B] tabular-nums">
              {avgLatency} ms
            </div>
          </div>
          <div className="rounded-xl border border-[rgba(255,245,230,0.07)] bg-[#080706] p-3.5">
            <div className="text-[11px] text-[#6B645C]">Avg Cost Saved</div>
            <div className="mt-1 font-mono text-xl font-semibold text-[#7EC699] tabular-nums">
              {avgCostSaved}%
            </div>
          </div>
          <div className="rounded-xl border border-[rgba(255,245,230,0.07)] bg-[#080706] p-3.5">
            <div className="text-[11px] text-[#6B645C]">Escalations</div>
            <div className="mt-1 font-mono text-xl font-semibold text-[#D19A66] tabular-nums">
              {escalatedCount}
            </div>
          </div>
        </div>
      </div>

      {/* Trace List */}
      {completed.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[rgba(255,245,230,0.12)] bg-[#141210] p-10 text-center text-[13px] text-[#6B645C]">
          No traces recorded yet. Run a query in the Live Router to capture full DAG telemetry.
        </div>
      ) : (
        <div className="space-y-2.5">
          {completed.map((t) => (
            <button
              key={t.id}
              onClick={() => onInspectTrace(t)}
              className="group flex w-full flex-wrap items-center justify-between gap-4 rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-4 text-left transition hover:border-[#E5C07B]/40 hover:bg-[#1E1B18]"
            >
              <div className="min-w-[240px] flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10.5px] text-[#6B645C] tabular-nums">{t.id}</span>
                  <span className="rounded-full border border-[#E5C07B]/30 bg-[#1E1B18] px-2 py-0.5 font-mono text-[10px] uppercase text-[#E5C07B]">
                    {t.totals.selectedModelTier}
                  </span>
                  {t.totals.escalated ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#D19A66]/35 bg-[#D19A66]/15 px-2 py-0.5 font-mono text-[10px] text-[#D19A66]">
                      <ShieldAlert className="h-3 w-3" /> Escalated
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#7EC699]/30 bg-[#7EC699]/15 px-2 py-0.5 font-mono text-[10px] text-[#7EC699]">
                      <Zap className="h-3 w-3" /> Early Stop
                    </span>
                  )}
                </div>
                <p className="line-clamp-1 text-[13px] font-medium text-[#F5F2EB]">{t.prompt}</p>
              </div>

              <div className="flex items-center gap-5 font-mono text-[11.5px] tabular-nums">
                <div className="text-right">
                  <div className="text-[10px] text-[#6B645C]">COMPLEXITY</div>
                  <div className="text-[#A8A095]">
                    {t.complexity ? `${(t.complexity.overallScore * 100).toFixed(0)}%` : '—'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-[#6B645C]">CONFIDENCE</div>
                  <div className="text-[#A8A095]">
                    {t.confidence ? `${(t.confidence.overall * 100).toFixed(0)}%` : '—'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-[#6B645C]">LATENCY</div>
                  <div className="text-[#F5F2EB]">{t.totals.totalLatencyMs}ms</div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] text-[#6B645C]">COST</div>
                  <div className="text-[#7EC699]">${t.totals.totalCostUsd.toFixed(5)}</div>
                </div>
                <ArrowUpRight className="h-4 w-4 text-[#6B645C] transition group-hover:text-[#E5C07B]" />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
