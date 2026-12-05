import React, { useEffect, useMemo, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
} from 'lucide-react';
import type { GraphEdgeTrace, GraphNodeTrace, NodeStatus } from '../../shared/types';

interface DagGraphProps {
  nodes: GraphNodeTrace[];
  edges: GraphEdgeTrace[];
  selectedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  isLiveStreaming?: boolean;
}

const NODE_W = 166;
const NODE_H = 84;

function mapPosition(pos: { x: number; y: number }) {
  return {
    x: Math.round(pos.x * 1.07 + 16),
    y: Math.round(pos.y * 1.08 + 14),
  };
}

function statusPalette(status: NodeStatus) {
  switch (status) {
    case 'running':
      return {
        fill: '#1E1B18',
        stroke: '#E5C07B',
        badgeBg: 'rgba(229,192,123,0.22)',
        badgeText: '#F5F2EB',
        dot: '#E5C07B',
        label: 'RUNNING',
        opacity: 1,
      };
    case 'escalated':
      return {
        fill: '#1A1410',
        stroke: '#D19A66',
        badgeBg: 'rgba(209,154,102,0.24)',
        badgeText: '#F5F2EB',
        dot: '#D19A66',
        label: 'ESCALATED',
        opacity: 1,
      };
    case 'completed':
      return {
        fill: '#141210',
        stroke: '#E5C07B',
        badgeBg: 'rgba(126,198,153,0.2)',
        badgeText: '#7EC699',
        dot: '#7EC699',
        label: 'DONE',
        opacity: 1,
      };
    case 'pending':
      return {
        fill: '#141210',
        stroke: 'rgba(255,245,230,0.22)',
        badgeBg: 'rgba(255,245,230,0.08)',
        badgeText: '#A8A095',
        dot: '#6B645C',
        label: 'QUEUED',
        opacity: 0.94,
      };
    case 'error':
      return {
        fill: '#1A1213',
        stroke: '#E06C75',
        badgeBg: 'rgba(224,108,117,0.22)',
        badgeText: '#F5F2EB',
        dot: '#E06C75',
        label: 'ERROR',
        opacity: 1,
      };
    case 'skipped':
    default:
      return {
        fill: '#0E0D0B',
        stroke: 'rgba(255,245,230,0.1)',
        badgeBg: 'rgba(255,245,230,0.04)',
        badgeText: '#6B645C',
        dot: '#4A453F',
        label: 'PRUNED',
        opacity: 0.44,
      };
  }
}

function truncate(str: string, max: number) {
  return str.length > max ? str.slice(0, max - 1) + '…' : str;
}

interface ReplayStage {
  title: string;
  description: string;
  nodeIds: string[];
  focusNodeId: string;
}

export const DagGraph: React.FC<DagGraphProps> = ({
  nodes,
  edges,
  selectedNodeId,
  onSelectNode,
  isLiveStreaming = false,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [replayMode, setReplayMode] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [replayStageIdx, setReplayStageIdx] = useState<number>(99);
  const [speed, setSpeed] = useState<1 | 2>(1);

  const stages = useMemo<ReplayStage[]>(() => {
    const hasEscalated = nodes.some(
      (n) => n.id === 'verifier' && n.status !== 'skipped'
    );
    const activeModel =
      nodes.find((n) => n.type.startsWith('model_') && n.status !== 'skipped')?.id ??
      'model_small';
    const activePreBranches = nodes
      .filter((n) => ['rag', 'vision', 'tool'].includes(n.id) && n.status !== 'skipped')
      .map((n) => n.label);

    const list: ReplayStage[] = [
      {
        title: '1. Ingress Gateway',
        description: 'Capturing prompt, attachments, and active routing policy.',
        nodeIds: ['input'],
        focusNodeId: 'input',
      },
      {
        title: '2. Complexity Estimator',
        description: 'Scoring 5 complexity axes (Reasoning, Risk, Knowledge, Tools, Modality).',
        nodeIds: ['input', 'complexity'],
        focusNodeId: 'complexity',
      },
      {
        title: '3. DAG Graph Planner',
        description: 'Synthesizing minimal computational graph and pruning unneeded branches.',
        nodeIds: ['input', 'complexity', 'planner'],
        focusNodeId: 'planner',
      },
      {
        title: '4. Context & Tool Branches',
        description: activePreBranches.length
          ? `Executing ${activePreBranches.join(' + ')} while bypassing unneeded nodes.`
          : 'All pre-inference branches (RAG, Vision, Tools) pruned to save latency & cost.',
        nodeIds: ['input', 'complexity', 'planner', 'rag', 'vision', 'tool'],
        focusNodeId:
          nodes.find((n) => ['rag', 'vision', 'tool'].includes(n.id) && n.status !== 'skipped')
            ?.id ?? 'rag',
      },
      {
        title: '5. Tiered Model Execution',
        description: `Routing to ${
          activeModel === 'model_small'
            ? 'Small Tier (Flash-Lite)'
            : activeModel === 'model_medium'
              ? 'Medium Tier (3.5 Flash)'
              : 'Deep Reasoning (Thinking Budget)'
        }; other model tiers pruned.`,
        nodeIds: [
          'input',
          'complexity',
          'planner',
          'rag',
          'vision',
          'tool',
          'model_small',
          'model_medium',
          'model_heavy',
        ],
        focusNodeId: activeModel,
      },
      {
        title: '6. Confidence Gate',
        description: 'Scoring grounding, consistency, and completeness against threshold.',
        nodeIds: [
          'input',
          'complexity',
          'planner',
          'rag',
          'vision',
          'tool',
          'model_small',
          'model_medium',
          'model_heavy',
          'confidence',
        ],
        focusNodeId: 'confidence',
      },
    ];

    if (hasEscalated) {
      list.push({
        title: '7. Verifier Escalation',
        description: 'Confidence/Risk gate triggered Independent Verifier deep-thinking audit.',
        nodeIds: [
          'input',
          'complexity',
          'planner',
          'rag',
          'vision',
          'tool',
          'model_small',
          'model_medium',
          'model_heavy',
          'confidence',
          'verifier',
        ],
        focusNodeId: 'verifier',
      });
    }

    list.push({
      title: hasEscalated ? '8. Verified Output' : '7. Early Termination Output',
      description: hasEscalated
        ? 'Delivering verifier-audited final answer and complete trace telemetry.'
        : 'Confidence met — verifier pruned and final output delivered early.',
      nodeIds: nodes.map((n) => n.id),
      focusNodeId: 'output',
    });

    return list;
  }, [nodes]);

  useEffect(() => {
    if (isLiveStreaming) {
      setReplayMode(false);
      setIsPlaying(false);
      setReplayStageIdx(99);
    }
  }, [isLiveStreaming]);

  useEffect(() => {
    if (!replayMode || !isPlaying) return;
    if (replayStageIdx >= stages.length - 1) {
      setIsPlaying(false);
      return;
    }

    const delayMs = speed === 2 ? 650 : 1250;
    const timer = window.setTimeout(() => {
      const nextIdx = replayStageIdx + 1;
      setReplayStageIdx(nextIdx);
      const nextStage = stages[nextIdx];
      if (nextStage) {
        onSelectNode(nextStage.focusNodeId);
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [replayMode, isPlaying, replayStageIdx, stages, speed, onSelectNode]);

  const startReplay = () => {
    setReplayMode(true);
    setReplayStageIdx(0);
    setIsPlaying(true);
    if (stages[0]) {
      onSelectNode(stages[0].focusNodeId);
    }
  };

  const togglePlayPause = () => {
    if (!replayMode) {
      startReplay();
      return;
    }
    if (replayStageIdx >= stages.length - 1) {
      startReplay();
      return;
    }
    setIsPlaying((p) => !p);
  };

  const stepForward = () => {
    if (!replayMode) {
      setReplayMode(true);
      setReplayStageIdx(0);
      setIsPlaying(false);
      if (stages[0]) onSelectNode(stages[0].focusNodeId);
      return;
    }
    const next = Math.min(stages.length - 1, replayStageIdx + 1);
    setIsPlaying(false);
    setReplayStageIdx(next);
    if (stages[next]) onSelectNode(stages[next].focusNodeId);
  };

  const exitReplay = () => {
    setReplayMode(false);
    setIsPlaying(false);
    setReplayStageIdx(stages.length - 1);
  };

  const currentStage = replayMode
    ? stages[Math.min(replayStageIdx, stages.length - 1)]
    : null;
  const visibleSet = useMemo(() => {
    if (!replayMode || !currentStage) return null;
    return new Set(currentStage.nodeIds);
  }, [replayMode, currentStage]);

  const previousStageSet = useMemo(() => {
    if (!replayMode || replayStageIdx <= 0) return new Set<string>();
    return new Set(stages[replayStageIdx - 1]?.nodeIds ?? []);
  }, [replayMode, replayStageIdx, stages]);

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#090807] shadow-[0_14px_36px_-14px_rgba(0,0,0,0.72)]">
      {/* Header Legend & Playback Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(255,245,230,0.08)] bg-[#141210] px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#E5C07B] shadow-[0_0_10px_#E5C07B]" />
          <span className="text-[13.5px] font-semibold text-[#F5F2EB]">
            Dynamic Computational Pathway (Live DAG)
          </span>
          <span className="hidden text-[11.5px] text-[#6B645C] xl:inline">
            · Click any active or pruned node to inspect routing rationale
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Video-Style Replay Controls */}
          <div className="flex items-center gap-1 rounded-full border border-[#E5C07B]/35 bg-[#1E1B18] p-1">
            <button
              type="button"
              onClick={togglePlayPause}
              disabled={isLiveStreaming}
              className="btn-champagne inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] transition disabled:opacity-40"
              title="Play step-by-step animated graph build"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3 w-3 fill-current" /> Pause
                </>
              ) : (
                <>
                  <Play className="h-3 w-3 fill-current" />{' '}
                  {replayMode && replayStageIdx < stages.length - 1 ? 'Resume' : 'Play Graph'}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={stepForward}
              disabled={isLiveStreaming}
              className="rounded-full p-1.5 text-[#A8A095] transition hover:bg-white/10 hover:text-[#F5F2EB] disabled:opacity-40"
              title="Step to next node stage"
            >
              <SkipForward className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}
              className="rounded-full px-2 py-0.5 font-mono text-[10.5px] text-[#E5C07B] transition hover:bg-white/10"
              title="Toggle animation speed"
            >
              {speed}x
            </button>

            {replayMode && (
              <button
                type="button"
                onClick={exitReplay}
                className="rounded-full p-1.5 text-[#A8A095] transition hover:bg-white/10 hover:text-[#F5F2EB]"
                title="Show full completed graph"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="inline-flex items-center gap-1 rounded-full border border-[rgba(255,245,230,0.08)] bg-[#080706] px-2.5 py-1 text-[11px] text-[#A8A095] transition hover:border-[#E5C07B]/35 hover:text-[#F5F2EB]"
            title={expanded ? 'Compact graph' : 'Expand graph'}
          >
            {expanded ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" /> Compact
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" /> Expand
              </>
            )}
          </button>

          <div className="hidden items-center gap-3 pl-2 text-[11px] text-[#A8A095] md:flex">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#7EC699]" /> Executed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#E5C07B]" /> Active
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#D19A66]" /> Escalated
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#6B645C]" /> Pruned
            </span>
          </div>
        </div>
      </div>

      {/* Live Replay Narrator Ticker */}
      {replayMode && currentStage && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5C07B]/20 bg-[#1E1B18] px-4 py-2 text-[12px]">
          <div className="flex items-center gap-2.5">
            <span className="rounded-full bg-[#E5C07B]/20 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[#E5C07B]">
              STAGE {replayStageIdx + 1}/{stages.length}
            </span>
            <span className="font-semibold text-[#F5F2EB]">{currentStage.title}</span>
            <span className="text-[#A8A095]">— {currentStage.description}</span>
          </div>
          <div className="flex items-center gap-1">
            {stages.map((s, idx) => (
              <button
                key={s.title}
                onClick={() => {
                  setIsPlaying(false);
                  setReplayStageIdx(idx);
                  onSelectNode(s.focusNodeId);
                }}
                className={`h-1.5 rounded-full transition-all ${
                  idx === replayStageIdx
                    ? 'w-6 bg-[#E5C07B]'
                    : idx < replayStageIdx
                      ? 'w-2.5 bg-[#E5C07B]/50'
                      : 'w-2.5 bg-[#2B2722]'
                }`}
                title={s.title}
              />
            ))}
          </div>
        </div>
      )}

      {/* SVG Canvas */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox="0 0 1440 565"
          className={`w-full min-w-[1040px] select-none transition-all duration-300 ${
            expanded ? 'h-[600px]' : 'h-[470px]'
          }`}
          role="img"
          aria-label="NeuroRoute Dynamic Inference Graph"
        >
          <defs>
            <pattern id="nr-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="1.5" cy="1.5" r="1" fill="rgba(255,245,230,0.06)" />
            </pattern>
            <filter id="violet-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#E5C07B" floodOpacity="0.45" />
            </filter>
            <filter id="amber-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#D19A66" floodOpacity="0.5" />
            </filter>
            <marker
              id="arrow-active"
              markerWidth="7"
              markerHeight="7"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <path d="M0,0 L7,3.5 L0,7 z" fill="#E5C07B" />
            </marker>
            <marker
              id="arrow-esc"
              markerWidth="7"
              markerHeight="7"
              refX="6"
              refY="3.5"
              orient="auto"
            >
              <path d="M0,0 L7,3.5 L0,7 z" fill="#D19A66" />
            </marker>
            <marker
              id="arrow-skip"
              markerWidth="6"
              markerHeight="6"
              refX="5"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L6,3 L0,6 z" fill="#3B352F" />
            </marker>
          </defs>

          <rect width="1440" height="540" fill="url(#nr-grid)" />

          {/* Column Stage Headers */}
          {[
            { x: 65, text: '1. INGRESS' },
            { x: 245, text: '2. ESTIMATE' },
            { x: 425, text: '3. GRAPH PLAN' },
            { x: 625, text: '4. CONTEXT & TOOLS' },
            { x: 840, text: '5. MODEL TIER' },
            { x: 1045, text: '6. CONFIDENCE / AUDIT' },
            { x: 1235, text: '7. OUTPUT' },
          ].map((col) => (
            <text
              key={col.text}
              x={mapPosition({ x: col.x, y: 0 }).x}
              y={28}
              textAnchor="middle"
              fill="#6B645C"
              fontSize="10.5"
              fontWeight="600"
              letterSpacing="0.08em"
              fontFamily="JetBrains Mono, monospace"
            >
              {col.text}
            </text>
          ))}

          {/* Edges */}
          {edges.map((edge) => {
            const src = nodeMap.get(edge.source);
            const tgt = nodeMap.get(edge.target);
            if (!src || !tgt) return null;

            if (visibleSet && (!visibleSet.has(src.id) || !visibleSet.has(tgt.id))) {
              return null;
            }

            const p1 = mapPosition(src.position);
            const p2 = mapPosition(tgt.position);
            const x1 = p1.x + NODE_W / 2;
            const y1 = p1.y;
            const x2 = p2.x - NODE_W / 2;
            const y2 = p2.y;
            const dx = Math.max(40, Math.abs(x2 - x1) * 0.46);
            const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;

            const isEsc = Boolean(edge.isEscalation && edge.active);
            const isSkipped = Boolean(edge.isSkipped || !edge.active);
            const isNewlyConnected =
              replayMode && !previousStageSet.has(tgt.id) && !isSkipped;

            const stroke = isEsc
              ? '#D19A66'
              : isSkipped
                ? '#282420'
                : edge.animated || isNewlyConnected
                  ? '#EDD097'
                  : '#E5C07B';

            const midX = (x1 + x2) / 2;
            const midY = (y1 + y2) / 2;

            return (
              <g key={edge.id}>
                <path
                  d={d}
                  fill="none"
                  stroke={stroke}
                  strokeWidth={isSkipped ? 1.2 : isEsc ? 2.6 : isNewlyConnected ? 2.4 : 2}
                  strokeDasharray={isSkipped ? '4 4' : undefined}
                  className={edge.animated || isNewlyConnected ? 'edge-animated' : undefined}
                  markerEnd={
                    isEsc
                      ? 'url(#arrow-esc)'
                      : isSkipped
                        ? 'url(#arrow-skip)'
                        : 'url(#arrow-active)'
                  }
                  opacity={isSkipped ? 0.5 : 0.96}
                />

                {!isSkipped && (edge.animated || isNewlyConnected) && (
                  <circle r="4" fill={isEsc ? '#D19A66' : '#E5C07B'}>
                    <animateMotion
                      dur={speed === 2 ? '0.55s' : '0.95s'}
                      repeatCount="indefinite"
                      path={d}
                    />
                  </circle>
                )}

                {edge.label && (
                  <g transform={`translate(${midX}, ${midY})`}>
                    <rect
                      x={-32}
                      y={-10}
                      width={64}
                      height={19}
                      rx={9}
                      fill="#0B0A09"
                      stroke={isEsc ? '#D19A66' : isSkipped ? '#282420' : '#E5C07B'}
                      strokeWidth={1}
                    />
                    <text
                      x={0}
                      y={3.2}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="500"
                      fontFamily="JetBrains Mono, monospace"
                      fill={isEsc ? '#D19A66' : isSkipped ? '#6B645C' : '#F5F2EB'}
                    >
                      {truncate(edge.label, 10)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {nodes.map((node) => {
            if (visibleSet && !visibleSet.has(node.id)) {
              return null;
            }

            const isNewlyRevealed = replayMode && !previousStageSet.has(node.id);
            const effectiveStatus: NodeStatus =
              isNewlyRevealed && node.status === 'completed' ? 'running' : node.status;

            const pal = statusPalette(effectiveStatus);
            const isSelected = selectedNodeId === node.id;
            const pos = mapPosition(node.position);
            const x = pos.x - NODE_W / 2;
            const y = pos.y - NODE_H / 2;
            const hasLatency = node.metrics.latencyMs > 0 && node.status !== 'skipped';
            const hasCost = node.metrics.costUsd > 0 && node.status !== 'skipped';

            return (
              <g
                key={node.id}
                transform={`translate(${x}, ${y})`}
                onClick={() => onSelectNode(node.id)}
                className="cursor-pointer transition-all duration-300"
                opacity={pal.opacity}
                filter={
                  effectiveStatus === 'running' || isSelected
                    ? 'url(#violet-glow)'
                    : effectiveStatus === 'escalated'
                      ? 'url(#amber-glow)'
                      : undefined
                }
              >
                {isSelected && (
                  <rect
                    x={-4.5}
                    y={-4.5}
                    width={NODE_W + 9}
                    height={NODE_H + 9}
                    rx={17}
                    fill="none"
                    stroke="#F5F2EB"
                    strokeWidth={1.7}
                    opacity={0.9}
                  />
                )}

                <rect
                  width={NODE_W}
                  height={NODE_H}
                  rx={14}
                  fill={pal.fill}
                  stroke={isSelected ? '#F5F2EB' : pal.stroke}
                  strokeWidth={isSelected ? 1.8 : 1.2}
                  strokeDasharray={node.status === 'skipped' ? '4 3' : undefined}
                />

                <circle cx={15} cy={17} r={4} fill={pal.dot} />
                <text
                  x={25}
                  y={20}
                  fontSize="9"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                  fill={pal.badgeText}
                >
                  {pal.label}
                </text>

                {hasLatency && (
                  <text
                    x={NODE_W - 12}
                    y={20}
                    textAnchor="end"
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                    fill="#F5F2EB"
                  >
                    {node.metrics.latencyMs}ms
                  </text>
                )}

                <text
                  x={13}
                  y={42}
                  fontSize="13.5"
                  fontWeight="600"
                  fill={node.status === 'skipped' ? '#6B645C' : '#F5F2EB'}
                >
                  {truncate(node.label, 19)}
                </text>

                <text
                  x={13}
                  y={59}
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                  fill={node.status === 'skipped' ? '#524C45' : '#A8A095'}
                >
                  {truncate(node.subtitle, 22)}
                </text>

                <text
                  x={13}
                  y={74}
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                  fill={hasCost ? '#7EC699' : '#6B645C'}
                >
                  {node.status === 'skipped'
                    ? '0 tokens · $0.00'
                    : hasCost
                      ? `${
                          node.metrics.promptTokens +
                          node.metrics.candidatesTokens +
                          node.metrics.thinkingTokens
                        } tok · $${node.metrics.costUsd.toFixed(5)}`
                      : truncate(node.componentName, 22)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};
