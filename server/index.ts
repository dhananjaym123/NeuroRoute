import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import {
  DEFAULT_POLICY,
  getRecentTraces,
  getTraceById,
  runFixedHeavyPipeline,
  runNeuroRoute,
  type RouteRequestInput,
} from './router.js';
import {
  addKnowledgeDoc,
  addPdfKnowledgeDoc,
  deleteKnowledgeDoc,
  ensureEmbeddings,
  listKnowledgeDocs,
} from './rag.js';
import type { BenchmarkCaseResult, RoutingPolicy } from '../shared/types.js';

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '25mb' }));

let activePolicy: RoutingPolicy = { ...DEFAULT_POLICY };

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'NeuroRoute Adaptive Inference API',
    hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/policy', (_req, res) => {
  res.json(activePolicy);
});

app.post('/api/policy', (req, res) => {
  activePolicy = { ...activePolicy, ...(req.body ?? {}) };
  res.json(activePolicy);
});

app.get('/api/traces', (_req, res) => {
  res.json(getRecentTraces(30));
});

app.get('/api/traces/:id', (req, res) => {
  const trace = getTraceById(req.params.id);
  if (!trace) {
    res.status(404).json({ error: 'Trace not found' });
    return;
  }
  res.json(trace);
});

app.post('/api/route', async (req, res) => {
  const body = req.body as RouteRequestInput;
  if (!body?.prompt?.trim()) {
    res.status(400).json({ error: 'Prompt is required.' });
    return;
  }
  const trace = await runNeuroRoute({
    ...body,
    policy: { ...activePolicy, ...(body.policy ?? {}) },
  });
  res.json(trace);
});

app.post('/api/route/stream', async (req, res) => {
  const body = req.body as RouteRequestInput;
  if (!body?.prompt?.trim()) {
    res.status(400).json({ error: 'Prompt is required.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const sendEvent = (event: unknown) => {
    res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  try {
    await runNeuroRoute(
      {
        ...body,
        policy: { ...activePolicy, ...(body.policy ?? {}) },
      },
      sendEvent
    );
  } catch (err) {
    sendEvent({
      type: 'trace_error',
      traceId: 'unknown',
      payload: { error: err instanceof Error ? err.message : String(err) },
    });
  } finally {
    res.end();
  }
});

// Knowledge Base (RAG) routes
app.get('/api/knowledge', (_req, res) => {
  res.json(listKnowledgeDocs());
});

app.post('/api/knowledge/embed-all', async (_req, res) => {
  try {
    const info = await ensureEmbeddings();
    res.json({ ok: true, ...info, docs: listKnowledgeDocs() });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/api/knowledge', async (req, res) => {
  const { title, category, content } = req.body as {
    title?: string;
    category?: string;
    content?: string;
  };
  if (!title?.trim() || !content?.trim()) {
    res.status(400).json({ error: 'title and content are required.' });
    return;
  }
  try {
    const doc = await addKnowledgeDoc({
      title,
      category: category || 'Custom',
      content,
    });
    res.status(201).json(doc);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.post('/api/knowledge/upload-pdf', async (req, res) => {
  const { filename, pdfBase64, title, category } = req.body as {
    filename?: string;
    pdfBase64?: string;
    title?: string;
    category?: string;
  };
  if (!pdfBase64?.trim()) {
    res.status(400).json({ error: 'pdfBase64 is required.' });
    return;
  }
  try {
    const result = await addPdfKnowledgeDoc({
      filename: filename || 'Uploaded Document.pdf',
      pdfBase64,
      title,
      category,
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

app.delete('/api/knowledge/:id', (req, res) => {
  const deleted = deleteKnowledgeDoc(req.params.id);
  if (!deleted) {
    res.status(404).json({ error: 'Document not found' });
    return;
  }
  res.json({ ok: true });
});

const BENCHMARK_CASES: Array<{
  id: string;
  label: string;
  category: BenchmarkCaseResult['category'];
  prompt: string;
}> = [
  {
    id: 'bench-easy',
    label: 'Simple Factual',
    category: 'easy',
    prompt: 'What is the capital of Japan and what does HTTP 429 mean in one sentence?',
  },
  {
    id: 'bench-rag',
    label: 'Internal Policy RAG',
    category: 'rag',
    prompt:
      'According to our NeuroRoute Production SLA Policy, when must the Confidence Gate trigger escalation and what is the cost cap?',
  },
  {
    id: 'bench-tool',
    label: 'Quantitative Tooling',
    category: 'tool',
    prompt:
      'Calculate the exact 3-year CAGR if ARR grows from $1.4M to $4.8M, and compute annual burn if monthly burn is $85,000.',
  },
  {
    id: 'bench-risk',
    label: 'High-Risk Architecture',
    category: 'high_risk',
    prompt:
      'A production fintech settlement service hits intermittent PostgreSQL advisory lock deadlocks under PgBouncer transaction pooling. Specify the exact lock-ordering, timeout, and retry protocol.',
  },
];

app.post('/api/benchmark/stream', async (req, res) => {
  const customPolicy = (req.body?.policy ?? {}) as Partial<RoutingPolicy>;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (type: string, payload: unknown) => {
    res.write(`data: ${JSON.stringify({ type, payload })}\n\n`);
  };

  try {
    await ensureEmbeddings();
    const results: BenchmarkCaseResult[] = [];

    for (let idx = 0; idx < BENCHMARK_CASES.length; idx++) {
      const item = BENCHMARK_CASES[idx];
      send('case_start', { id: item.id, label: item.label });

      const adaptiveTrace = await runNeuroRoute({
        prompt: item.prompt,
        policy: { ...activePolicy, ...customPolicy },
      });
      if (adaptiveTrace.status === 'error') {
        throw new Error(adaptiveTrace.error || `Adaptive run failed on ${item.label}`);
      }

      await new Promise((r) => setTimeout(r, 350));
      const fixedRes = await runFixedHeavyPipeline(item.prompt);

      const adaptivePath = adaptiveTrace.nodes
        .filter((n) => n.status !== 'skipped' && !['input', 'output'].includes(n.id))
        .map((n) => n.label);

      const latencyReductionPct = Math.round(
        ((fixedRes.latencyMs - adaptiveTrace.totals.totalLatencyMs) /
          Math.max(1, fixedRes.latencyMs)) *
          100
      );
      const costReductionPct = Math.round(
        ((fixedRes.costUsd - adaptiveTrace.totals.totalCostUsd) /
          Math.max(1e-9, fixedRes.costUsd)) *
          100
      );

      const caseResult: BenchmarkCaseResult = {
        id: item.id,
        label: item.label,
        category: item.category,
        prompt: item.prompt,
        adaptive: {
          latencyMs: adaptiveTrace.totals.totalLatencyMs,
          costUsd: adaptiveTrace.totals.totalCostUsd,
          tokens: adaptiveTrace.totals.totalTokens,
          confidence: adaptiveTrace.confidence?.overall ?? 0.9,
          path: adaptivePath,
          modelTier: adaptiveTrace.totals.selectedModelTier,
          escalated: adaptiveTrace.totals.escalated,
          answerPreview: adaptiveTrace.finalAnswer.slice(0, 260),
        },
        fixed: fixedRes,
        latencyReductionPct,
        costReductionPct,
      };

      results.push(caseResult);
      send('case_complete', caseResult);

      if (idx < BENCHMARK_CASES.length - 1) {
        await new Promise((r) => setTimeout(r, 500));
      }
    }

    send('benchmark_complete', { results });
  } catch (err) {
    send('benchmark_error', {
      error: err instanceof Error ? err.message : String(err),
    });
  } finally {
    res.end();
  }
});

app.listen(PORT, () => {
  console.log(`NeuroRoute API listening on http://localhost:${PORT}`);
  // Pre-warm Semantic RAG embeddings in the background so first RAG query is fast
  ensureEmbeddings()
    .then((info) => {
      if (info.embeddedCount > 0) {
        console.log(
          `[RAG Warmup] Embedded ${info.embeddedCount} docs in ${info.latencyMs}ms`
        );
      }
    })
    .catch((err) => {
      console.warn('[RAG Warmup] Deferred:', err instanceof Error ? err.message : err);
    });
});
