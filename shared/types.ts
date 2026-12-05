export type ModelTierId = 'small' | 'medium' | 'heavy';

export type NodeType =
  | 'input'
  | 'complexity'
  | 'planner'
  | 'rag'
  | 'vision'
  | 'audio'
  | 'tool'
  | 'model_small'
  | 'model_medium'
  | 'model_heavy'
  | 'confidence'
  | 'verifier'
  | 'output';

export type NodeStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'skipped'
  | 'escalated'
  | 'error';

export interface RoutingPolicy {
  confidenceThreshold: number; // e.g. 0.78 - escalate below this
  highRiskThreshold: number; // e.g. 0.72 - auto-include verifier or heavy tier above this
  enableRag: boolean;
  enableTools: boolean;
  enableEscalation: boolean;
  maxThinkingBudget: number; // e.g. 4096
  costSensitivity: 'balanced' | 'ultra_lean' | 'max_accuracy';
}

export interface ComplexityDimensions {
  reasoningDepth: number; // 0..1
  domainRisk: number; // 0..1
  knowledgeDependency: number; // 0..1
  toolNecessity: number; // 0..1
  modalityComplexity: number; // 0..1
}

export interface ComplexityProfile {
  overallScore: number; // 0..1
  tier: 'trivial' | 'moderate' | 'complex' | 'critical';
  dimensions: ComplexityDimensions;
  needsRag: boolean;
  ragQuery?: string;
  needsVision: boolean;
  needsAudio: boolean;
  toolsNeeded: Array<{
    name:
      | 'math_evaluator'
      | 'system_telemetry'
      | 'policy_checker'
      | 'code_static_check'
      | 'web_knowledge_lookup';
    reason: string;
    input: string;
  }>;
  recommendedTier: ModelTierId;
  allocatedThinkingBudget: number;
  requiresVerifier: boolean;
  rationale: string;
  intentCategory: string;
}

export interface NodeMetrics {
  latencyMs: number;
  promptTokens: number;
  candidatesTokens: number;
  thinkingTokens: number;
  costUsd: number;
  computeBudget?: number;
}

export interface RetrievedChunk {
  id: string;
  docId: string;
  docTitle: string;
  category: string;
  content: string;
  similarity: number;
}

export interface GraphNodeTrace {
  id: string;
  type: NodeType;
  label: string;
  subtitle: string;
  componentName: string;
  status: NodeStatus;
  decisionReason: string;
  inputPreview?: string;
  outputPreview?: string;
  metrics: NodeMetrics;
  startedAt?: number;
  completedAt?: number;
  position: { x: number; y: number };
  metadata?: {
    complexity?: ComplexityProfile;
    chunks?: RetrievedChunk[];
    toolName?: string;
    toolResult?: Record<string, unknown>;
    confidence?: ConfidenceReport;
    verifierCritique?: string;
    modelId?: string;
  };
}

export interface GraphEdgeTrace {
  id: string;
  source: string;
  target: string;
  label?: string;
  active: boolean;
  animated: boolean;
  isEscalation?: boolean;
  isSkipped?: boolean;
}

export interface ConfidenceReport {
  overall: number; // 0..1
  grounding: number; // 0..1
  consistency: number; // 0..1
  completeness: number; // 0..1
  uncertaintyFlags: string[];
  shouldEscalate: boolean;
  decisionReason: string;
}

export interface TraceTotals {
  totalLatencyMs: number;
  totalCostUsd: number;
  totalPromptTokens: number;
  totalCandidatesTokens: number;
  totalThinkingTokens: number;
  totalTokens: number;
  nodesExecuted: number;
  nodesPruned: number;
  escalated: boolean;
  selectedModelTier: ModelTierId;
  estimatedFixedLatencyMs: number;
  estimatedFixedCostUsd: number;
  latencySavedPct: number;
  costSavedPct: number;
}

export interface TraceRecord {
  id: string;
  timestamp: string;
  prompt: string;
  hasImage: boolean;
  hasAudio: boolean;
  policy: RoutingPolicy;
  complexity?: ComplexityProfile;
  nodes: GraphNodeTrace[];
  edges: GraphEdgeTrace[];
  confidence?: ConfidenceReport;
  finalAnswer: string;
  draftAnswer?: string;
  totals: TraceTotals;
  status: 'running' | 'completed' | 'error';
  error?: string;
}

export interface KnowledgeDoc {
  id: string;
  title: string;
  category: string;
  content: string;
  updatedAt: string;
  embedded: boolean;
  sourceType?: 'text' | 'pdf';
  chunkCount?: number;
}

export interface BenchmarkCaseResult {
  id: string;
  label: string;
  category: 'easy' | 'rag' | 'tool' | 'high_risk';
  prompt: string;
  adaptive: {
    latencyMs: number;
    costUsd: number;
    tokens: number;
    confidence: number;
    path: string[];
    modelTier: ModelTierId;
    escalated: boolean;
    answerPreview: string;
  };
  fixed: {
    latencyMs: number;
    costUsd: number;
    tokens: number;
    confidence: number;
    path: string[];
    answerPreview: string;
  };
  latencyReductionPct: number;
  costReductionPct: number;
}

export interface StreamEvent {
  type:
    | 'trace_start'
    | 'graph_init'
    | 'node_update'
    | 'edge_update'
    | 'escalation_triggered'
    | 'trace_complete'
    | 'trace_error';
  traceId: string;
  payload: unknown;
}
