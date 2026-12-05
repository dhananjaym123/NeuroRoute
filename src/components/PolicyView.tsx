import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import type { RoutingPolicy } from '../../shared/types';

interface PolicyViewProps {
  policy: RoutingPolicy;
  onUpdatePolicy: (patch: Partial<RoutingPolicy>) => void;
}

export const PolicyView: React.FC<PolicyViewProps> = ({ policy, onUpdatePolicy }) => {
  return (
    <div className="max-w-3xl space-y-5">
      <div className="rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-5">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[#E5C07B]" />
          <h2 className="text-[16px] font-semibold text-[#F5F2EB]">
            Adaptive Routing Policy &amp; Escalation Guardrails
          </h2>
        </div>
        <p className="mt-1 text-[12.5px] text-[#A8A095]">
          Tune confidence termination thresholds, compute budgets, and dynamic node permissions in
          real time.
        </p>
      </div>

      <div className="space-y-5 rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-5">
        {/* Confidence Threshold */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[13px]">
            <span className="font-medium text-[#F5F2EB]">
              Confidence Gate Escalation Threshold
            </span>
            <span className="font-mono text-[#E5C07B] tabular-nums">
              {(policy.confidenceThreshold * 100).toFixed(0)}%
            </span>
          </div>
          <input
            type="range"
            min={0.5}
            max={0.96}
            step={0.02}
            value={policy.confidenceThreshold}
            onChange={(e) => onUpdatePolicy({ confidenceThreshold: Number(e.target.value) })}
            className="w-full"
          />
          <p className="text-[11.5px] text-[#6B645C]">
            Drafts scoring below this confidence automatically escalate to the Independent Verifier
            with 4K thinking budget. Raise to 92%+ to demonstrate escalation easily.
          </p>
        </div>

        {/* High Risk Threshold */}
        <div className="space-y-2 border-t border-[rgba(255,245,230,0.07)] pt-4">
          <div className="flex items-center justify-between text-[13px]">
            <span className="font-medium text-[#F5F2EB]">High-Risk Domain Gate</span>
            <span className="font-mono text-[#D19A66] tabular-nums">
              {(policy.highRiskThreshold * 100).toFixed(0)}%
            </span>
          </div>
          <input
            type="range"
            min={0.45}
            max={0.95}
            step={0.05}
            value={policy.highRiskThreshold}
            onChange={(e) => onUpdatePolicy({ highRiskThreshold: Number(e.target.value) })}
            className="w-full"
          />
          <p className="text-[11.5px] text-[#6B645C]">
            Queries whose Domain Risk exceeds this threshold are routed to Deep Reasoning + Policy
            Checker + Verifier Audit.
          </p>
        </div>

        {/* Thinking Budget */}
        <div className="space-y-2 border-t border-[rgba(255,245,230,0.07)] pt-4">
          <div className="flex items-center justify-between text-[13px]">
            <span className="font-medium text-[#F5F2EB]">Max Thinking Token Budget</span>
            <span className="font-mono text-[#A8A095] tabular-nums">
              {policy.maxThinkingBudget} tokens
            </span>
          </div>
          <div className="flex gap-2">
            {[1024, 2048, 4096].map((budget) => (
              <button
                key={budget}
                onClick={() => onUpdatePolicy({ maxThinkingBudget: budget })}
                className={`rounded-xl border px-3.5 py-1.5 font-mono text-[12px] transition tabular-nums ${policy.maxThinkingBudget === budget
                  ? 'border-[#E5C07B]/45 bg-[#1E1B18] text-[#E5C07B]'
                  : 'border-[rgba(255,245,230,0.08)] bg-[#080706] text-[#A8A095] hover:text-[#F5F2EB]'
                  }`}
              >
                {budget}t
              </button>
            ))}
          </div>
        </div>

        {/* Cost Sensitivity */}
        <div className="space-y-2 border-t border-[rgba(255,245,230,0.07)] pt-4">
          <span className="text-[13px] font-medium text-[#F5F2EB]">Optimization Mode</span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'ultra_lean', label: 'Ultra Lean', desc: 'Bias to Fast Tier' },
                { id: 'balanced', label: 'Balanced', desc: 'Pareto Optimal' },
                { id: 'max_accuracy', label: 'Max Accuracy', desc: 'Bias to Deep Tier' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => onUpdatePolicy({ costSensitivity: opt.id })}
                className={`rounded-xl border p-3 text-left transition ${policy.costSensitivity === opt.id
                  ? 'border-[#E5C07B]/45 bg-[#1E1B18] text-[#F5F2EB]'
                  : 'border-[rgba(255,245,230,0.08)] bg-[#080706] text-[#A8A095] hover:border-[rgba(255,245,230,0.16)]'
                  }`}
              >
                <div className="text-[12.5px] font-medium">{opt.label}</div>
                <div className="text-[11px] text-[#6B645C]">{opt.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Component Toggles */}
        <div className="grid grid-cols-1 gap-3 border-t border-[rgba(255,245,230,0.07)] pt-4 sm:grid-cols-3">
          {[
            { key: 'enableRag' as const, label: 'Semantic RAG' },
            { key: 'enableTools' as const, label: 'External Tools' },
            { key: 'enableEscalation' as const, label: 'Auto-Escalation' },
          ].map((item) => {
            const active = policy[item.key];
            return (
              <button
                key={item.key}
                onClick={() => onUpdatePolicy({ [item.key]: !active })}
                className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-[12.5px] transition ${active
                  ? 'border-[#7EC699]/35 bg-[#7EC699]/12 text-[#7EC699]'
                  : 'border-[rgba(255,245,230,0.08)] bg-[#080706] text-[#6B645C]'
                  }`}
              >
                <span>{item.label}</span>
                <span className="font-mono text-[10.5px]">{active ? 'ON' : 'OFF'}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
