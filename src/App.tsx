import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  Image as ImageIcon,
  Layers,
  Mic,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import type {
  GraphEdgeTrace,
  GraphNodeTrace,
  KnowledgeDoc,
  RoutingPolicy,
  StreamEvent,
  TraceRecord,
} from '../shared/types';
import { Sidebar, type NavTab } from './components/Sidebar';
import { DagGraph } from './components/DagGraph';
import { NodeInspector } from './components/NodeInspector';
import { LatencyWaterfall } from './components/Charts';
import { BenchmarkView } from './components/BenchmarkView';
import { KnowledgeView } from './components/KnowledgeView';
import { TracesView } from './components/TracesView';
import { PolicyView } from './components/PolicyView';

const DEFAULT_POLICY: RoutingPolicy = {
  confidenceThreshold: 0.78,
  highRiskThreshold: 0.72,
  enableRag: true,
  enableTools: true,
  enableEscalation: true,
  maxThinkingBudget: 4096,
  costSensitivity: 'balanced',
};

interface PresetScenario {
  id: string;
  badge: string;
  title: string;
  prompt: string;
  attachSampleDiagram?: boolean;
  forceVerify?: boolean;
}

const PRESETS: PresetScenario[] = [
  {
    id: 'easy',
    badge: 'EASY · ~250ms',
    title: 'Direct Lookup',
    prompt: 'What is the capital of Japan and what does HTTP 429 mean in one concise sentence?',
  },
  {
    id: 'rag',
    badge: 'MODERATE · RAG',
    title: 'SNH 26 Judging Rubric',
    prompt:
      'According to our internal SNH 26 SpectoV Hackathon doc, what are the exact judging criteria weights and required NeuroRoute outputs?',
  },
  {
    id: 'tool',
    badge: 'TOOL · MATH SANDBOX',
    title: 'ARR CAGR & Burn',
    prompt:
      'Calculate the exact 3-year CAGR if ARR grows from $1.4M to $4.8M, and compute annual burn if monthly burn is $85,000.',
  },
  {
    id: 'multimodal',
    badge: 'VISION · MULTIMODAL',
    title: 'Diagram Audit',
    prompt:
      'Inspect this attached system diagram, identify the single point of failure, and recommend how to eliminate the latency bottleneck.',
    attachSampleDiagram: true,
  },
  {
    id: 'high_risk',
    badge: 'CRITICAL · ESCALATION',
    title: 'FinTech DB Deadlock',
    prompt:
      'A production fintech settlement service hits intermittent PostgreSQL advisory lock deadlocks under PgBouncer transaction pooling. Specify the exact lock-ordering, timeout, and retry protocol.',
  },
];

function createSampleDiagramPngBase64(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#0B0B10';
  ctx.fillRect(0, 0, 760, 360);

  ctx.strokeStyle = '#3F3F46';
  ctx.lineWidth = 2;

  const box = (x: number, y: number, w: number, h: number, title: string, sub: string, accent: string) => {
    ctx.fillStyle = '#141210';
    ctx.strokeStyle = accent;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F5F2EB';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(title, x + 14, y + 28);
    ctx.fillStyle = '#A8A095';
    ctx.font = '12px monospace';
    ctx.fillText(sub, x + 14, y + 50);
  };

  box(30, 140, 145, 70, 'API Clients', '12,000 req/s', '#E5C07B');
  box(235, 140, 165, 70, 'Single Auth GW', 'No Replica / 1vCPU', '#E06C75');
  box(470, 55, 220, 70, 'Primary Postgres', 'Sync Lock Wait 420ms', '#D19A66');
  box(470, 225, 220, 70, 'Redis Cache', 'Bypassed on /checkout', '#7EC699');

  ctx.strokeStyle = '#A1A1AA';
  ctx.beginPath();
  ctx.moveTo(175, 175);
  ctx.lineTo(235, 175);
  ctx.moveTo(400, 160);
  ctx.lineTo(470, 90);
  ctx.moveTo(400, 190);
  ctx.lineTo(470, 260);
  ctx.stroke();

  const dataUrl = canvas.toDataURL('image/png');
  return dataUrl.split(',')[1] || '';
}

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('router');
  const [apiHealthy, setApiHealthy] = useState<boolean | null>(null);
  const [policy, setPolicy] = useState<RoutingPolicy>(DEFAULT_POLICY);
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [traces, setTraces] = useState<TraceRecord[]>([]);

  // Composer state
  const [prompt, setPrompt] = useState(PRESETS[0].prompt);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string>('image/png');
  const [imageName, setImageName] = useState<string | null>(null);
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [audioMimeType, setAudioMimeType] = useState<string>('audio/mp3');
  const [audioName, setAudioName] = useState<string | null>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadedPdfs, setUploadedPdfs] = useState<
    Array<{ id: string; name: string; title: string }>
  >([]);
  const [pdfUploadError, setPdfUploadError] = useState<string | null>(null);
  const [forceVerify, setForceVerify] = useState(false);

  // Live trace state
  const [isRunning, setIsRunning] = useState(false);
  const [activeTrace, setActiveTrace] = useState<TraceRecord | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [escalationBanner, setEscalationBanner] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const refreshBootstrap = useCallback(async () => {
    try {
      const [h, p, d, t] = await Promise.all([
        fetch('/api/health').then((r) => r.json()),
        fetch('/api/policy').then((r) => r.json()),
        fetch('/api/knowledge').then((r) => r.json()),
        fetch('/api/traces').then((r) => r.json()),
      ]);
      setApiHealthy(Boolean(h?.ok));
      if (p?.confidenceThreshold) setPolicy(p);
      if (Array.isArray(d)) setDocs(d);
      if (Array.isArray(t)) setTraces(t);
    } catch {
      setApiHealthy(false);
    }
  }, []);

  useEffect(() => {
    refreshBootstrap();
  }, [refreshBootstrap]);

  const refreshKnowledge = async () => {
    const res = await fetch('/api/knowledge');
    if (res.ok) setDocs(await res.json());
  };

  const handleUpdatePolicy = async (patch: Partial<RoutingPolicy>) => {
    const next = { ...policy, ...patch };
    setPolicy(next);
    await fetch('/api/policy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(next),
    });
  };

  const handleFileUpload = (
    file: File,
    kind: 'image' | 'audio'
  ) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.split(',')[1] || '';
      if (kind === 'image') {
        setImageBase64(base64);
        setImageMimeType(file.type || 'image/png');
        setImageName(file.name);
      } else {
        setAudioBase64(base64);
        setAudioMimeType(file.type || 'audio/mp3');
        setAudioName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePdfUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingPdf(true);
    setPdfUploadError(null);
    try {
      const added: Array<{ id: string; name: string; title: string }> = [];
      for (const file of Array.from(files)) {
        const pdfBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const result = String(reader.result || '');
            resolve(result.split(',')[1] || '');
          };
          reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
          reader.readAsDataURL(file);
        });

        const res = await fetch('/api/knowledge/upload-pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename: file.name,
            pdfBase64,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || `Failed to upload ${file.name}`);
        }
        added.push({
          id: data.doc.id,
          name: file.name,
          title: data.doc.title,
        });
      }
      setUploadedPdfs((prev) => [...prev, ...added]);
      await refreshKnowledge();
    } catch (err) {
      setPdfUploadError(err instanceof Error ? err.message : String(err));
    } finally {
      setUploadingPdf(false);
      if (pdfInputRef.current) pdfInputRef.current.value = '';
    }
  };

  const applyPreset = (preset: PresetScenario) => {
    setPrompt(preset.prompt);
    setForceVerify(Boolean(preset.forceVerify));
    if (preset.attachSampleDiagram) {
      const b64 = createSampleDiagramPngBase64();
      setImageBase64(b64);
      setImageMimeType('image/png');
      setImageName('sample-architecture.png');
    } else {
      setImageBase64(null);
      setImageName(null);
    }
    setAudioBase64(null);
    setAudioName(null);
  };

  const executeRoute = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!prompt.trim() || isRunning) return;

    setIsRunning(true);
    setEscalationBanner(null);
    setSelectedNodeId('complexity');

    const placeholderTrace: TraceRecord = {
      id: 'streaming',
      timestamp: new Date().toISOString(),
      prompt,
      hasImage: Boolean(imageBase64),
      hasAudio: Boolean(audioBase64),
      policy,
      nodes: [],
      edges: [],
      finalAnswer: '',
      totals: {
        totalLatencyMs: 0,
        totalCostUsd: 0,
        totalPromptTokens: 0,
        totalCandidatesTokens: 0,
        totalThinkingTokens: 0,
        totalTokens: 0,
        nodesExecuted: 0,
        nodesPruned: 0,
        escalated: false,
        selectedModelTier: 'small',
        estimatedFixedLatencyMs: 3850,
        estimatedFixedCostUsd: 0.0058,
        latencySavedPct: 0,
        costSavedPct: 0,
      },
      status: 'running',
    };
    setActiveTrace(placeholderTrace);

    try {
      const response = await fetch('/api/route/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          imageBase64: imageBase64 ?? undefined,
          imageMimeType: imageBase64 ? imageMimeType : undefined,
          audioBase64: audioBase64 ?? undefined,
          audioMimeType: audioBase64 ? audioMimeType : undefined,
          policy,
          forceVerify,
        }),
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
        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() ?? '';

        for (const raw of chunks) {
          const line = raw.trim();
          if (!line.startsWith('data:')) continue;
          const evt = JSON.parse(line.slice(5).trim()) as StreamEvent;

          if (evt.type === 'graph_init') {
            const p = evt.payload as {
              complexity: TraceRecord['complexity'];
              nodes: GraphNodeTrace[];
              edges: GraphEdgeTrace[];
            };
            setActiveTrace((prev) =>
              prev
                ? {
                    ...prev,
                    id: evt.traceId,
                    complexity: p.complexity,
                    nodes: p.nodes,
                    edges: p.edges,
                  }
                : null
            );
            setSelectedNodeId('complexity');
          } else if (evt.type === 'node_update') {
            const updatedNode = evt.payload as GraphNodeTrace;
            setActiveTrace((prev) => {
              if (!prev) return null;
              return {
                ...prev,
                nodes: prev.nodes.map((n) => (n.id === updatedNode.id ? updatedNode : n)),
              };
            });
          } else if (evt.type === 'edge_update') {
            const updatedEdge = evt.payload as GraphEdgeTrace;
            setActiveTrace((prev) => {
              if (!prev) return null;
              return {
                ...prev,
                edges: prev.edges.map((ed) => (ed.id === updatedEdge.id ? updatedEdge : ed)),
              };
            });
          } else if (evt.type === 'escalation_triggered') {
            const p = evt.payload as { reason: string; score: number };
            setEscalationBanner(p.reason);
            setSelectedNodeId('verifier');
          } else if (evt.type === 'trace_complete') {
            const finalTrace = evt.payload as TraceRecord;
            setActiveTrace(finalTrace);
            setTraces((prev) => [finalTrace, ...prev.filter((t) => t.id !== finalTrace.id)]);
            if (!finalTrace.totals.escalated) {
              const modelNode = finalTrace.nodes.find(
                (n) => n.type.startsWith('model_') && n.status === 'completed'
              );
              if (modelNode) setSelectedNodeId(modelNode.id);
            }
          } else if (evt.type === 'trace_error') {
            const p = evt.payload as { error: string };
            setActiveTrace((prev) =>
              prev ? { ...prev, status: 'error', error: p.error } : null
            );
          }
        }
      }
    } catch (err) {
      setActiveTrace((prev) =>
        prev
          ? {
              ...prev,
              status: 'error',
              error: err instanceof Error ? err.message : String(err),
            }
          : null
      );
    } finally {
      setIsRunning(false);
    }
  };

  const selectedNode =
    activeTrace?.nodes.find((n) => n.id === selectedNodeId) ?? null;

  const copyAnswer = () => {
    if (!activeTrace?.finalAnswer) return;
    navigator.clipboard.writeText(activeTrace.finalAnswer);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#0B0A09] text-[#F5F2EB]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        traceCount={traces.length}
        docCount={docs.length}
        apiHealthy={apiHealthy}
      />

      <main className="flex-1 overflow-y-auto px-6 py-5">
        <div className="mx-auto max-w-[1440px] space-y-5">
          {activeTab === 'router' && (
            <>
              {/* Top Prompt & Presets Bar */}
              <div className="rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-4 shadow-[0_14px_36px_-14px_rgba(0,0,0,0.72)]">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-semibold text-[#F5F2EB]">
                      Adaptive Inference Console
                    </span>
                    <span className="font-mono text-[11px] text-[#6B645C] tabular-nums">
                      Threshold ≥ {(policy.confidenceThreshold * 100).toFixed(0)}% ·{' '}
                      {policy.costSensitivity}
                    </span>
                  </div>

                  {/* Demo Presets */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className="rounded-full border border-[rgba(255,245,230,0.08)] bg-[#080706] px-3 py-1 text-[11px] text-[#A8A095] transition hover:border-[#E5C07B]/40 hover:bg-[#1E1B18] hover:text-[#F5F2EB]"
                      >
                        <span className="mr-1.5 font-mono text-[9.5px] text-[#E5C07B]">
                          {preset.badge.split('·')[0].trim()}
                        </span>
                        {preset.title}
                      </button>
                    ))}
                  </div>
                </div>

                <form onSubmit={executeRoute} className="space-y-3">
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <textarea
                      rows={2}
                      value={prompt}
                      onChange={(e) => setPrompt(e.target.value)}
                      placeholder="Enter any query — NeuroRoute will estimate complexity, synthesize a dynamic DAG, prune unneeded components, and verify confidence..."
                      className="flex-1 resize-none rounded-xl border border-[rgba(255,245,230,0.09)] bg-[#080706] px-3.5 py-2.5 text-[13px] text-[#F5F2EB] placeholder:text-[#6B645C] outline-none focus:border-[#E5C07B]/55"
                    />
                    <button
                      type="submit"
                      disabled={isRunning || !prompt.trim()}
                      className="btn-champagne inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-6 py-2.5 text-[13px] disabled:opacity-50"
                    >
                      {isRunning ? (
                        <>
                          <Sparkles className="h-4 w-4 animate-spin" /> Routing...
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4 fill-current" /> Execute Route
                        </>
                      )}
                    </button>
                  </div>

                  {/* Attachments & Force Verify */}
                  <div className="flex flex-wrap items-center justify-between gap-3 text-[11.5px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleFileUpload(f, 'image');
                        }}
                      />
                      <input
                        ref={audioInputRef}
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleFileUpload(f, 'audio');
                        }}
                      />
                      <input
                        ref={pdfInputRef}
                        type="file"
                        accept="application/pdf,.pdf"
                        multiple
                        className="hidden"
                        onChange={(e) => handlePdfUpload(e.target.files)}
                      />

                      <button
                        type="button"
                        onClick={() => imageInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(255,245,230,0.08)] bg-[#080706] px-2.5 py-1 text-[#A8A095] transition hover:border-[#E5C07B]/35 hover:text-[#F5F2EB]"
                      >
                        <ImageIcon className="h-3.5 w-3.5 text-[#E06C75]" />
                        Attach Image
                      </button>

                      <button
                        type="button"
                        onClick={() => audioInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(255,245,230,0.08)] bg-[#080706] px-2.5 py-1 text-[#A8A095] transition hover:border-[#E5C07B]/35 hover:text-[#F5F2EB]"
                      >
                        <Mic className="h-3.5 w-3.5 text-[#7EC699]" />
                        Attach Audio
                      </button>

                      <button
                        type="button"
                        onClick={() => pdfInputRef.current?.click()}
                        disabled={uploadingPdf}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D19A66]/35 bg-[#D19A66]/10 px-2.5 py-1 text-[#D19A66] transition hover:border-[#E5C07B]/50 hover:bg-[#D19A66]/18 disabled:opacity-50"
                      >
                        <FileText className={`h-3.5 w-3.5 text-[#D19A66] ${uploadingPdf ? 'animate-pulse' : ''}`} />
                        {uploadingPdf ? 'Storing PDF...' : 'Upload PDF'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setImageBase64(createSampleDiagramPngBase64());
                          setImageMimeType('image/png');
                          setImageName('sample-architecture.png');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[rgba(255,245,230,0.08)] bg-[#080706] px-2.5 py-1 text-[#6B645C] transition hover:text-[#F5F2EB]"
                      >
                        <Upload className="h-3.5 w-3.5 text-[#E5C07B]" />
                        Use Sample Diagram
                      </button>

                      {imageName && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E06C75]/35 bg-[#E06C75]/10 px-2.5 py-0.5 font-mono text-[10.5px] text-[#E06C75]">
                          {imageName}
                          <button
                            type="button"
                            onClick={() => {
                              setImageBase64(null);
                              setImageName(null);
                            }}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      )}

                      {audioName && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#7EC699]/35 bg-[#7EC699]/10 px-2.5 py-0.5 font-mono text-[10.5px] text-[#7EC699]">
                          {audioName}
                          <button
                            type="button"
                            onClick={() => {
                              setAudioBase64(null);
                              setAudioName(null);
                            }}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      )}

                      {uploadedPdfs.map((pdf) => (
                        <span
                          key={pdf.id}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#D19A66]/35 bg-[#D19A66]/12 px-2.5 py-0.5 font-mono text-[10.5px] text-[#D19A66]"
                          title={`Stored in Knowledge as "${pdf.title}"`}
                        >
                          <FileText className="h-3 w-3 text-[#D19A66]" />
                          {pdf.name} · Stored in Knowledge
                          <button
                            type="button"
                            onClick={() =>
                              setUploadedPdfs((prev) => prev.filter((item) => item.id !== pdf.id))
                            }
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>

                    <label className="flex cursor-pointer items-center gap-2 text-[#A8A095] select-none">
                      <input
                        type="checkbox"
                        checked={forceVerify}
                        onChange={(e) => setForceVerify(e.target.checked)}
                        className="rounded border-[rgba(255,245,230,0.2)] bg-[#080706] accent-[#E5C07B]"
                      />
                      <span>Force Verifier Escalation (Demo)</span>
                    </label>
                  </div>

                  {pdfUploadError && (
                    <div className="rounded-xl border border-[#E06C75]/35 bg-[#E06C75]/10 px-3 py-2 text-[11.5px] text-[#E06C75]">
                      PDF upload failed: {pdfUploadError}
                    </div>
                  )}
                </form>
              </div>

              {/* Escalation Alert Banner */}
              {escalationBanner && (
                <div className="flex items-center gap-2.5 rounded-xl border border-[#D19A66]/40 bg-[#1E1B18] px-4 py-2.5 text-[12.5px] text-[#F5F2EB]">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-[#D19A66]" />
                  <span>
                    <strong className="font-semibold text-[#D19A66]">Automatic Escalation Triggered:</strong>{' '}
                    {escalationBanner}
                  </span>
                </div>
              )}

              {activeTrace?.error && (
                <div className="rounded-xl border border-[#E06C75]/35 bg-[#E06C75]/10 px-4 py-3 text-[12.5px] text-[#E06C75]">
                  Error: {activeTrace.error}
                </div>
              )}

              {/* Live KPI Telemetry Strip */}
              {activeTrace && activeTrace.nodes.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div className="rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-3.5">
                    <div className="font-mono text-[10.5px] uppercase text-[#6B645C]">
                      Selected Tier
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="font-mono text-[15px] font-semibold uppercase text-[#E5C07B]">
                        {activeTrace.complexity?.recommendedTier ?? activeTrace.totals.selectedModelTier}
                      </span>
                      <span className="rounded bg-[#1E1B18] px-1.5 py-0.5 font-mono text-[10px] text-[#A8A095]">
                        {activeTrace.complexity?.tier ?? '—'}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-3.5">
                    <div className="font-mono text-[10.5px] uppercase text-[#6B645C]">
                      Wall Latency
                    </div>
                    <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
                      <span className="text-[15px] font-semibold text-[#F5F2EB]">
                        {activeTrace.status === 'completed'
                          ? `${activeTrace.totals.totalLatencyMs} ms`
                          : 'Running…'}
                      </span>
                      {activeTrace.status === 'completed' && (
                        <span className="text-[11px] text-[#7EC699]">
                          -{activeTrace.totals.latencySavedPct}% vs fixed
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-3.5">
                    <div className="font-mono text-[10.5px] uppercase text-[#6B645C]">
                      Inference Cost
                    </div>
                    <div className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
                      <span className="text-[15px] font-semibold text-[#E5C07B]">
                        ${activeTrace.totals.totalCostUsd.toFixed(5)}
                      </span>
                      {activeTrace.status === 'completed' && (
                        <span className="text-[11px] text-[#7EC699]">
                          -{activeTrace.totals.costSavedPct}%
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-3.5">
                    <div className="font-mono text-[10.5px] uppercase text-[#6B645C]">
                      Graph Pruning
                    </div>
                    <div className="mt-1 font-mono text-[15px] font-semibold text-[#F5F2EB] tabular-nums">
                      {activeTrace.nodes.filter((n) => n.status !== 'skipped').length} active
                      <span className="ml-1.5 text-[11.5px] font-normal text-[#6B645C]">
                        / {activeTrace.nodes.filter((n) => n.status === 'skipped').length} pruned
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-3.5">
                    <div className="font-mono text-[10.5px] uppercase text-[#6B645C]">
                      Confidence Gate
                    </div>
                    <div className="mt-1 flex items-center gap-2 font-mono text-[15px] font-semibold tabular-nums">
                      {activeTrace.confidence ? (
                        <>
                          <span
                            className={
                              activeTrace.totals.escalated
                                ? 'text-[#D19A66]'
                                : 'text-[#7EC699]'
                            }
                          >
                            {(activeTrace.confidence.overall * 100).toFixed(0)}%
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[9.5px] ${
                              activeTrace.totals.escalated
                                ? 'bg-[#D19A66]/20 text-[#D19A66]'
                                : 'bg-[#7EC699]/15 text-[#7EC699]'
                            }`}
                          >
                            {activeTrace.totals.escalated ? (
                              <>
                                <ShieldAlert className="h-3 w-3" /> ESCALATED
                              </>
                            ) : (
                              <>
                                <Zap className="h-3 w-3" /> EARLY STOP
                              </>
                            )}
                          </span>
                        </>
                      ) : (
                        <span className="text-[#6B645C]">Pending…</span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Interactive Live DAG */}
              {activeTrace && activeTrace.nodes.length > 0 ? (
                <DagGraph
                  nodes={activeTrace.nodes}
                  edges={activeTrace.edges}
                  selectedNodeId={selectedNodeId}
                  onSelectNode={setSelectedNodeId}
                  isLiveStreaming={isRunning}
                />
              ) : (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[rgba(255,245,230,0.12)] bg-[#141210] px-6 py-14 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E5C07B]/30 bg-[#1E1B18]">
                    <Layers className="h-6 w-6 text-[#E5C07B]" />
                  </div>
                  <h3 className="text-[15px] font-semibold text-[#F5F2EB]">
                    Self-Optimizing AI Inference Graph Ready
                  </h3>
                  <p className="mt-1.5 max-w-lg text-[12.5px] leading-relaxed text-[#A8A095]">
                    Pick a preset above or enter your own prompt to watch NeuroRoute estimate
                    complexity, dynamically synthesize its computational DAG, prune unnecessary
                    models/tools, and run calibrated confidence verification in real time.
                  </p>
                </div>
              )}

              {/* Bottom Split: Glass-Box Inspector + Final Answer & Latency Waterfall */}
              {activeTrace && activeTrace.nodes.length > 0 && (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.05fr_1fr]">
                  <NodeInspector node={selectedNode} />

                  <div className="space-y-4">
                    {/* Final Output Panel */}
                    <div className="rounded-2xl border border-[rgba(255,245,230,0.08)] bg-[#141210] p-4">
                      <div className="mb-3 flex items-center justify-between border-b border-[rgba(255,245,230,0.07)] pb-2.5">
                        <div className="flex items-center gap-2">
                          <ShieldCheck
                            className={`h-4 w-4 ${
                              activeTrace.totals.escalated ? 'text-[#D19A66]' : 'text-[#7EC699]'
                            }`}
                          />
                          <h3 className="text-[13.5px] font-semibold text-[#F5F2EB]">
                            Final Response
                          </h3>
                          {activeTrace.status === 'completed' && (
                            <span className="rounded-full bg-[#1E1B18] px-2 py-0.5 font-mono text-[10px] text-[#A8A095] tabular-nums">
                              {activeTrace.totals.totalTokens} total tokens
                            </span>
                          )}
                        </div>
                        {activeTrace.finalAnswer && (
                          <button
                            onClick={copyAnswer}
                            className="inline-flex items-center gap-1 rounded-lg border border-[rgba(255,245,230,0.08)] bg-[#080706] px-2.5 py-1 text-[11px] text-[#A8A095] hover:text-[#F5F2EB]"
                          >
                            {copied ? (
                              <>
                                <Check className="h-3 w-3 text-[#7EC699]" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" /> Copy
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {activeTrace.finalAnswer ? (
                        <div className="max-h-[300px] overflow-y-auto whitespace-pre-wrap text-[13px] leading-relaxed text-[#F5F2EB]">
                          {activeTrace.finalAnswer}
                        </div>
                      ) : (
                        <div className="py-10 text-center text-[12px] text-[#6B645C]">
                          Synthesizing pathway output…
                        </div>
                      )}
                    </div>

                    {/* Latency Waterfall */}
                    {activeTrace.status === 'completed' && (
                      <LatencyWaterfall
                        nodes={activeTrace.nodes}
                        totalLatencyMs={activeTrace.totals.totalLatencyMs}
                        fixedBaselineMs={activeTrace.totals.estimatedFixedLatencyMs}
                      />
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {activeTab === 'benchmark' && <BenchmarkView policy={policy} />}

          {activeTab === 'knowledge' && (
            <KnowledgeView docs={docs} onRefresh={refreshKnowledge} />
          )}

          {activeTab === 'traces' && (
            <TracesView
              traces={traces}
              onInspectTrace={(t) => {
                setActiveTrace(t);
                setSelectedNodeId('complexity');
                setEscalationBanner(
                  t.totals.escalated && t.confidence ? t.confidence.decisionReason : null
                );
                setActiveTab('router');
              }}
            />
          )}

          {activeTab === 'policy' && (
            <PolicyView policy={policy} onUpdatePolicy={handleUpdatePolicy} />
          )}
        </div>
      </main>
    </div>
  );
}

export default App;
