import zlib from 'node:zlib';
import { runNeuroRoute } from './router.js';

function createValidTestPngBase64(): string {
  const w = 16;
  const h = 16;
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const t = Buffer.from(type, 'ascii');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    const rowStart = y * (1 + w * 3);
    raw[rowStart] = 0;
    for (let x = 0; x < w; x++) {
      const p = rowStart + 1 + x * 3;
      raw[p] = 168;
      raw[p + 1] = 85;
      raw[p + 2] = 247;
    }
  }
  const idat = zlib.deflateSync(raw);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]).toString('base64');
}

const SAMPLE_PNG_BASE64 = createValidTestPngBase64();

async function main() {
  console.log('--- NeuroRoute Live Smoke Test ---');

  // 1. Easy path (Small Tier + Early Termination)
  const easy = await runNeuroRoute({
    prompt: 'What is the capital of Japan and what does HTTP 429 mean in one concise sentence?',
  });
  console.log('[EASY]', {
    status: easy.status,
    tier: easy.totals.selectedModelTier,
    escalated: easy.totals.escalated,
    latencyMs: easy.totals.totalLatencyMs,
    costUsd: easy.totals.totalCostUsd,
    confidence: easy.confidence?.overall,
  });

  // 2. Real-time open-ended question (not in mock/seed data)
  const openEnded = await runNeuroRoute({
    prompt: 'Who discovered penicillin and how does it stop bacterial cell wall synthesis?',
  });
  console.log('[REALTIME_OPEN]', {
    status: openEnded.status,
    tier: openEnded.totals.selectedModelTier,
    toolStatus: openEnded.nodes.find((n) => n.id === 'tool')?.status,
    confidence: openEnded.confidence?.overall,
    latencyMs: openEnded.totals.totalLatencyMs,
    preview: openEnded.finalAnswer.slice(0, 120),
  });

  // 3. Multimodal Vision test ("what can you see in the image")
  const vision = await runNeuroRoute({
    prompt: 'what can you see in the image',
    imageBase64: SAMPLE_PNG_BASE64,
    imageMimeType: 'image/png',
  });
  const visionNode = vision.nodes.find((n) => n.id === 'vision');
  console.log('[VISION]', {
    status: vision.status,
    error: vision.error,
    tier: vision.totals.selectedModelTier,
    visionStatus: visionNode?.status,
    confidence: vision.confidence?.overall,
    escalated: vision.totals.escalated,
    preview: vision.finalAnswer.slice(0, 140),
  });

  // 4. High-Risk Escalation path
  const risk = await runNeuroRoute({
    prompt:
      'A production fintech settlement service hits intermittent PostgreSQL advisory lock deadlocks under PgBouncer transaction pooling. Specify the exact lock-ordering, timeout, and retry protocol.',
  });
  console.log('[HIGH_RISK]', {
    status: risk.status,
    tier: risk.totals.selectedModelTier,
    escalated: risk.totals.escalated,
    latencyMs: risk.totals.totalLatencyMs,
    thinkingTokens: risk.totals.totalThinkingTokens,
    verifierStatus: risk.nodes.find((n) => n.id === 'verifier')?.status,
  });

  if (
    easy.status !== 'completed' ||
    openEnded.status !== 'completed' ||
    vision.status !== 'completed' ||
    risk.status !== 'completed' ||
    easy.totals.selectedModelTier !== 'small' ||
    visionNode?.status !== 'completed' ||
    (vision.confidence?.overall ?? 0) < 0.7 ||
    /no image was/i.test(vision.finalAnswer) ||
    !risk.totals.escalated
  ) {
    console.error('Assertion failed!');
    process.exit(1);
  }
  console.log('ALL ASSERTIONS PASSED!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
