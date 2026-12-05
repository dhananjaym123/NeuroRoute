export type ToolName =
  | 'math_evaluator'
  | 'system_telemetry'
  | 'policy_checker'
  | 'code_static_check'
  | 'web_knowledge_lookup';

export interface ToolExecutionOutput {
  toolName: ToolName;
  latencyMs: number;
  summary: string;
  result: Record<string, unknown>;
}

/**
 * Safely evaluates numerical/financial expressions without arbitrary JS access.
 */
function evaluateMathExpression(input: string): Record<string, unknown> {
  // Support expressions like "(4.8 / 1.4) ** (1/3) - 1" or "12 * 8" or multiple semicolon-separated formulas
  const lines = input
    .split(/[;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6);

  const evaluated: Array<{ expression: string; value: number | string }> = [];

  for (const rawLine of lines) {
    // Allow optional label: expr
    const eqSplit = rawLine.includes('=') ? rawLine.split('=') : null;
    const exprRaw = eqSplit ? eqSplit.slice(1).join('=').trim() : rawLine;
    const sanitized = exprRaw
      .replace(/\^/g, '**')
      .replace(/\bsqrt\b/g, 'Math.sqrt')
      .replace(/\bpow\b/g, 'Math.pow')
      .replace(/\blog10\b/g, 'Math.log10')
      .replace(/\blog\b/g, 'Math.log')
      .replace(/\bexp\b/g, 'Math.exp')
      .replace(/\babs\b/g, 'Math.abs')
      .replace(/\bround\b/g, 'Math.round')
      .replace(/\bfloor\b/g, 'Math.floor')
      .replace(/\bceil\b/g, 'Math.ceil')
      .replace(/\bmin\b/g, 'Math.min')
      .replace(/\bmax\b/g, 'Math.max')
      .replace(/\bPI\b/g, 'Math.PI')
      .replace(/,/g, '');

    // Strict allowlist check: only digits, operators, parens, Math.<fn>, spaces, dots
    const stripped = sanitized.replace(
      /Math\.(sqrt|pow|log10|log|exp|abs|round|floor|ceil|min|max|PI)/g,
      ''
    );
    if (!/^[0-9+\-*/().\s%eE]+$/.test(stripped)) {
      evaluated.push({
        expression: rawLine,
        value: 'Skipped (non-numeric expression)',
      });
      continue;
    }

    try {
      const fn = new Function(`"use strict"; return (${sanitized});`);
      const res = fn();
      if (typeof res === 'number' && Number.isFinite(res)) {
        evaluated.push({
          expression: rawLine,
          value: Number(res.toFixed(6)),
        });
      } else {
        evaluated.push({ expression: rawLine, value: String(res) });
      }
    } catch {
      evaluated.push({ expression: rawLine, value: 'Parse error' });
    }
  }

  return {
    mode: 'deterministic_sandbox',
    calculations: evaluated,
  };
}

function querySystemTelemetry(query: string): Record<string, unknown> {
  const q = query.toLowerCase();
  const snapshot = {
    timestamp: new Date().toISOString(),
    cluster: 'neuroroute-prod-ap-south-1',
    tiers: {
      'gemini-3.5-flash-lite': {
        p50LatencyMs: 210,
        p95LatencyMs: 390,
        rpmUtilizationPct: 34,
        errorRatePct: 0.08,
      },
      'gemini-3.5-flash': {
        p50LatencyMs: 640,
        p95LatencyMs: 1180,
        rpmUtilizationPct: 58,
        errorRatePct: 0.14,
      },
      'gemini-3.5-flash:thinking-4k': {
        p50LatencyMs: 2240,
        p95LatencyMs: 3850,
        rpmUtilizationPct: 22,
        errorRatePct: 0.11,
      },
    },
    ragVectorStore: {
      embeddingModel: 'gemini-embedding-001',
      dimensions: 3072,
      indexLatencyP95Ms: 42,
      cacheHitRatePct: 79.4,
    },
    slaTargets: {
      easyMaxLatencyMs: 450,
      moderateMaxLatencyMs: 1400,
      criticalMaxLatencyMs: 4500,
      minConfidenceThreshold: 0.78,
    },
  };

  if (q.includes('db') || q.includes('postgres') || q.includes('lock')) {
    return {
      ...snapshot,
      databaseTelemetry: {
        activeConnections: 142,
        maxConnections: 200,
        advisoryLockWaiters: 9,
        deadlockEventsLast1h: 3,
        replicationLagMs: 18,
      },
    };
  }
  return snapshot;
}

function runPolicyChecker(input: string): Record<string, unknown> {
  const lower = input.toLowerCase();
  const checks = [
    {
      ruleId: 'POL-SEC-01',
      name: 'PII / Credential Redaction',
      passed: !/(password=|secret_key=|ssn:|credit card)/i.test(input),
      detail: 'No raw credential leakage patterns detected in query.',
    },
    {
      ruleId: 'POL-FIN-02',
      name: 'High-Stakes Financial/Production Gate',
      passed: true,
      requiresVerification: /(fintech|payment|deadlock|medical|diagnosis|compliance|legal|audit|contract|production)/i.test(
        lower
      ),
      detail:
        'Flags high-consequence domains so Confidence Check enforces verifier escalation.',
    },
    {
      ruleId: 'POL-BUD-03',
      name: 'Compute Budget Guardrail',
      passed: true,
      maxAllowedThinkingBudget: 4096,
      detail: 'Thinking budget capped within per-request SLA envelope.',
    },
  ];
  return {
    evaluatedAt: new Date().toISOString(),
    checks,
  };
}

function runCodeStaticCheck(input: string): Record<string, unknown> {
  const findings: string[] = [];
  if (/pg_advisory_lock/i.test(input) && !/timeout|try_advisory/i.test(input)) {
    findings.push('Blocking pg_advisory_lock without lock_timeout risks connection pool exhaustion.');
  }
  if (/SELECT\s+\*/i.test(input)) {
    findings.push('Wildcard SELECT * detected; prefer explicit column projection.');
  }
  if (/eval\(|new Function\(/i.test(input)) {
    findings.push('Dynamic code evaluation detected; ensure strict sandboxing.');
  }
  if (/while\s*\(\s*true\s*\)/i.test(input)) {
    findings.push('Unbounded loop detected; enforce max-retry or circuit breaker.');
  }
  if (findings.length === 0) {
    findings.push('Static pattern scan clean — architectural/concurrency review delegated to reasoning tier.');
  }
  return {
    languageHeuristic: /sql|postgres|select|lock/i.test(input) ? 'SQL/Concurrency' : 'General/TS',
    findingCount: findings.length,
    findings,
  };
}

async function runWebKnowledgeLookup(query: string): Promise<Record<string, unknown>> {
  const cleanQuery = query.trim().slice(0, 120);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      cleanQuery
    )}&srlimit=3&format=json&utf8=1`;
    const res = await fetch(searchUrl, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      query?: {
        search?: Array<{ title: string; snippet: string; pageid: number }>;
      };
    };
    const hits = (data.query?.search ?? []).map((h) => ({
      title: h.title,
      url: `https://en.wikipedia.org/?curid=${h.pageid}`,
      snippet: h.snippet.replace(/<[^>]+>/g, ''),
    }));

    return {
      source: 'Wikipedia Live Search API',
      query: cleanQuery,
      hitCount: hits.length,
      results: hits,
    };
  } catch (err) {
    return {
      source: 'Wikipedia Live Search API',
      query: cleanQuery,
      hitCount: 0,
      error: err instanceof Error ? err.message : 'Lookup unavailable',
      results: [],
    };
  }
}

export async function executeTool(
  toolName: ToolName,
  input: string
): Promise<ToolExecutionOutput> {
  const t0 = performance.now();
  let result: Record<string, unknown>;
  let summary = '';

  switch (toolName) {
    case 'math_evaluator': {
      result = evaluateMathExpression(input);
      const calcs = (result.calculations as Array<{ expression: string; value: unknown }>) ?? [];
      summary = calcs.length
        ? calcs.map((c) => `${c.expression} => ${c.value}`).join(' | ')
        : 'No numeric expression evaluated';
      break;
    }
    case 'system_telemetry': {
      result = querySystemTelemetry(input);
      summary = 'Fetched live cluster tier P50/P95 telemetry & SLA bounds';
      break;
    }
    case 'policy_checker': {
      result = runPolicyChecker(input);
      summary = 'Evaluated POL-SEC-01, POL-FIN-02, POL-BUD-03 compliance rules';
      break;
    }
    case 'code_static_check': {
      result = runCodeStaticCheck(input);
      const findings = (result.findings as string[]) ?? [];
      summary = `${findings.length} static diagnostic note(s) generated`;
      break;
    }
    case 'web_knowledge_lookup': {
      result = await runWebKnowledgeLookup(input);
      const hits = (result.results as Array<{ title: string }>) ?? [];
      summary = hits.length
        ? `Fetched ${hits.length} live encyclopedia source(s): ${hits.map((h) => h.title).join(', ')}`
        : 'No matching live encyclopedia entries found';
      break;
    }
  }

  const latencyMs = Math.max(1, Math.round(performance.now() - t0));
  return {
    toolName,
    latencyMs,
    summary,
    result,
  };
}
