import { embedText, generateContent, MODEL_IDS } from './gemini.js';
import type { KnowledgeDoc, RetrievedChunk } from '../shared/types.js';

interface InternalChunk {
  id: string;
  content: string;
  embedding: number[];
}

interface InternalDoc extends KnowledgeDoc {
  embedding?: number[];
  chunks?: InternalChunk[];
}

const SEED_DOCS: Omit<InternalDoc, 'embedded' | 'embedding'>[] = [
  {
    id: 'doc-sla-policy',
    title: 'NeuroRoute Production SLA & Escalation Policy',
    category: 'Architecture & SLA',
    updatedAt: '2026-12-01T10:00:00Z',
    content:
      'NeuroRoute production SLA policy: Tier-1 Fast (gemini-3.5-flash-lite) targets P95 <= 450ms for low-complexity queries. When P95 latency exceeds 1,200ms on Tier-2 (gemini-3.5-flash) or confidence drops below 0.78, the Confidence Gate must trigger automatic escalation to the Independent Verifier with a 4,096-token thinking budget. Maximum per-request compute budget is capped at $0.025 unless override POL-BUD-03 is active.',
  },
  {
    id: 'doc-fintech-deadlock',
    title: 'FinTech Ledger PostgreSQL Advisory Lock Runbook',
    category: 'Distributed Systems',
    updatedAt: '2026-11-28T14:30:00Z',
    content:
      'In concurrent settlement microservices using PostgreSQL advisory locks, always enforce canonical ascending resource ordering (account_id_min -> account_id_max) before calling pg_try_advisory_xact_lock(). Never mix session-level pg_advisory_lock() with PgBouncer transaction pooling. Set lock_timeout = 150ms and statement_timeout = 2000ms, and use bounded exponential backoff with full jitter plus idempotency keys during partial network partitions.',
  },
  {
    id: 'doc-cost-matrix',
    title: 'Enterprise AI Model Tier Cost & Carbon Matrix',
    category: 'FinOps',
    updatedAt: '2026-11-25T09:15:00Z',
    content:
      'Enterprise FinOps routing standard: Small tier (Flash-Lite) costs $0.075/1M input and $0.30/1M output tokens; Balanced tier (Flash) costs $0.15/1M input and $0.60/1M output; Deep Thinking tier allocates up to 4,096 reasoning tokens billed at $3.50/1M thinking tokens. Adaptive pruning typically saves 60-85% of cost and 55-80% of latency on mixed traffic compared to a fixed heavy pipeline.',
  },
  {
    id: 'doc-snh-rubric',
    title: 'SNH 26 SpectoV National Hackathon Judging Rubric',
    category: 'Hackathon Spec',
    updatedAt: '2026-12-01T08:00:00Z',
    content:
      'SNH 26 AI Track evaluation weights: Technical Implementation 25%, Innovation & Originality 20%, Problem Solving & Impact 20%, User Experience 15%, Scalability & Feasibility 10%, Presentation & Demo 10%. For SNH-AI-02 (NeuroRoute), teams must demonstrate at least 3 computational components/models, dynamic routing, confidence estimation, cost/latency tracking, automatic escalation, and measurable improvement over a fixed pipeline.',
  },
  {
    id: 'doc-medical-triage',
    title: 'Clinical Decision Support & Safety Verification Standard',
    category: 'Safety & Compliance',
    updatedAt: '2026-11-20T16:45:00Z',
    content:
      'Any query involving medication dosing, drug interactions, acute symptoms, or clinical protocols has Domain Risk >= 0.85. The router must bypass single-shot fast inference, attach grounding context if available, invoke the High-Reasoning tier, and mandate Independent Verifier review before emitting guidance, accompanied by explicit uncertainty flags.',
  },
];

const SEED_DOC_IDS = new Set(SEED_DOCS.map((d) => d.id));

const docs: InternalDoc[] = SEED_DOCS.map((d) => ({
  ...d,
  embedded: false,
  sourceType: 'text',
}));

function chunkText(text: string, chunkSize = 1800, overlap = 200): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];
  if (cleaned.length <= chunkSize) return [cleaned];

  const chunks: string[] = [];
  let start = 0;
  while (start < cleaned.length) {
    let end = Math.min(start + chunkSize, cleaned.length);
    if (end < cleaned.length) {
      const breakAt = Math.max(
        cleaned.lastIndexOf('\n\n', end),
        cleaned.lastIndexOf('\n', end),
        cleaned.lastIndexOf('. ', end),
        cleaned.lastIndexOf(' ', end)
      );
      if (breakAt > start + Math.floor(chunkSize * 0.5)) {
        end = breakAt + 1;
      }
    }
    const slice = cleaned.slice(start, end).trim();
    if (slice) chunks.push(slice);
    if (end >= cleaned.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return chunks;
}

async function embedDocument(doc: InternalDoc): Promise<{ tokens: number; costUsd: number }> {
  const pieces = chunkText(doc.content);
  if (pieces.length <= 1) {
    const res = await embedText(`${doc.title}\n${doc.category}\n${doc.content}`);
    doc.embedding = res.embedding;
    doc.chunks = undefined;
    doc.chunkCount = 1;
    doc.embedded = true;
    return { tokens: res.tokens, costUsd: res.costUsd };
  }

  let tokens = 0;
  let costUsd = 0;
  const embeddedChunks: InternalChunk[] = await Promise.all(
    pieces.map(async (piece, idx) => {
      const res = await embedText(`${doc.title} (${doc.category}) [Part ${idx + 1}/${pieces.length}]\n${piece}`);
      tokens += res.tokens;
      costUsd += res.costUsd;
      return {
        id: `chunk-${doc.id}-${idx + 1}`,
        content: piece,
        embedding: res.embedding,
      };
    })
  );

  doc.chunks = embeddedChunks;
  doc.embedding = embeddedChunks[0]?.embedding;
  doc.chunkCount = embeddedChunks.length;
  doc.embedded = true;
  return { tokens, costUsd };
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export async function ensureEmbeddings(): Promise<{
  embeddedCount: number;
  latencyMs: number;
  tokens: number;
  costUsd: number;
}> {
  const t0 = performance.now();
  let embeddedCount = 0;
  let tokens = 0;
  let costUsd = 0;

  const missing = docs.filter((d) => !d.embedded);
  await Promise.all(
    missing.map(async (doc) => {
      const res = await embedDocument(doc);
      embeddedCount++;
      tokens += res.tokens;
      costUsd += res.costUsd;
    })
  );

  return {
    embeddedCount,
    latencyMs: Math.round(performance.now() - t0),
    tokens,
    costUsd,
  };
}

export async function retrieveSemanticContext(
  query: string,
  topK = 3,
  minSimilarity = 0.42
): Promise<{
  chunks: RetrievedChunk[];
  latencyMs: number;
  tokens: number;
  costUsd: number;
}> {
  const t0 = performance.now();
  const prep = await ensureEmbeddings();
  const qEmbed = await embedText(query);

  const scored: RetrievedChunk[] = [];
  for (const d of docs) {
    if (d.chunks && d.chunks.length > 0) {
      for (const ch of d.chunks) {
        if (!ch.embedding.length) continue;
        scored.push({
          id: ch.id,
          docId: d.id,
          docTitle: d.title,
          category: d.category,
          content: ch.content,
          similarity: Number(cosineSimilarity(qEmbed.embedding, ch.embedding).toFixed(4)),
        });
      }
    } else if (d.embedding && d.embedding.length > 0) {
      scored.push({
        id: `chunk-${d.id}`,
        docId: d.id,
        docTitle: d.title,
        category: d.category,
        content: d.content,
        similarity: Number(cosineSimilarity(qEmbed.embedding, d.embedding).toFixed(4)),
      });
    }
  }
  scored.sort((a, b) => b.similarity - a.similarity);

  const filtered = scored.filter((c) => c.similarity >= minSimilarity).slice(0, topK);
  const chunks = filtered.length > 0 ? filtered : scored.slice(0, Math.min(2, scored.length));

  return {
    chunks,
    latencyMs: Math.round(performance.now() - t0),
    tokens: prep.tokens + qEmbed.tokens,
    costUsd: Number((prep.costUsd + qEmbed.costUsd).toFixed(7)),
  };
}

export function listKnowledgeDocs(): KnowledgeDoc[] {
  return docs.map(({ embedding: _e, chunks: _c, ...rest }) => rest);
}

export function listCustomKnowledgeDocs(): KnowledgeDoc[] {
  return listKnowledgeDocs().filter((d) => !SEED_DOC_IDS.has(d.id));
}

export async function addKnowledgeDoc(input: {
  title: string;
  category: string;
  content: string;
  sourceType?: 'text' | 'pdf';
}): Promise<KnowledgeDoc> {
  const id = `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  const newDoc: InternalDoc = {
    id,
    title: input.title.trim(),
    category: input.category.trim() || 'Custom',
    content: input.content.trim(),
    updatedAt: new Date().toISOString(),
    embedded: false,
    sourceType: input.sourceType ?? 'text',
  };
  await embedDocument(newDoc);
  docs.unshift(newDoc);
  const { embedding: _e, chunks: _c, ...pub } = newDoc;
  return pub;
}

export async function extractTextFromPdfBase64(pdfBase64: string): Promise<string> {
  const cleanBase64 = pdfBase64.replace(/^data:application\/pdf;base64,/i, '').trim();
  if (!cleanBase64) {
    throw new Error('Empty PDF payload.');
  }

  const res = await generateContent({
    model: MODEL_IDS.medium,
    thinkingBudget: 0,
    temperature: 0.1,
    maxOutputTokens: 8192,
    parts: [
      {
        inlineData: {
          mimeType: 'application/pdf',
          data: cleanBase64,
        },
      },
      {
        text: 'Extract ALL readable text, headings, bullet points, tables, and key facts verbatim from this PDF document so it can be indexed in a semantic knowledge base. Preserve the document content accurately without summarizing or adding commentary. Output plain text only.',
      },
    ],
  });

  return res.text.trim();
}

export async function addPdfKnowledgeDoc(input: {
  filename: string;
  pdfBase64: string;
  title?: string;
  category?: string;
}): Promise<{ doc: KnowledgeDoc; extractedChars: number }> {
  const extractedText = await extractTextFromPdfBase64(input.pdfBase64);
  if (!extractedText) {
    throw new Error('Could not extract readable text from this PDF.');
  }

  const fallbackTitle = input.filename.replace(/\.pdf$/i, '').trim() || 'Uploaded PDF';
  const doc = await addKnowledgeDoc({
    title: input.title?.trim() || fallbackTitle,
    category: input.category?.trim() || 'PDF Document',
    content: extractedText,
    sourceType: 'pdf',
  });

  return { doc, extractedChars: extractedText.length };
}

export function deleteKnowledgeDoc(id: string): boolean {
  const idx = docs.findIndex((d) => d.id === id);
  if (idx === -1) return false;
  docs.splice(idx, 1);
  return true;
}
