# NeuroRoute — Self-Optimizing AI Inference Architecture (SNH'26 · SNH-AI-02)

NeuroRoute is a glass-box adaptive AI inference engine that dynamically designs its own computational pathway (`DAG`) for every incoming request instead of routing every prompt through a fixed monolithic model.

## Architecture

```
Input ─▶ Complexity Estimator ─▶ DAG Graph Planner
                                      │
          ┌───────────────────────────┼───────────────────────────┐
          ▼                           ▼                           ▼
   Semantic RAG            Multimodal Vision/Audio        External Tool Sandbox
 (embedding-001)              (2.5-flash Media)        (Math / Telemetry / Policy / Code)
          └───────────────────────────┼───────────────────────────┘
                                      ▼
                     Tiered Model Execution Pool
        [Small: 3.5-flash-lite]  [Medium: 2.5-flash]  [Deep: 2.5-flash 4K Think]
                                      │
                                      ▼
                              Confidence Gate
                     ┌────────────────┴────────────────┐
                     ▼ (≥ Threshold)                   ▼ (< Threshold / High Risk)
               Early Termination              Independent Verifier (4K Audit)
                     └────────────────┬────────────────┘
                                      ▼
                              Verified Output
```

## Key Capabilities
- **5-Axis Complexity Estimation**: Evaluates `reasoningDepth`, `domainRisk`, `knowledgeDependency`, `toolNecessity`, and `modalityComplexity`.
- **Dynamic Graph Synthesis & Pruning**: Displays both executed nodes and pruned/bypassed nodes with exact rationale.
- **7 Computational Components**: Complexity Estimator, DAG Planner, Semantic RAG (`gemini-embedding-001`), Multimodal Vision/Audio Inspector, External Tool Sandbox (`math_evaluator`, `system_telemetry`, `policy_checker`, `code_static_check`), 3-Tier Inference Pool, Confidence Gate, and Independent Verifier.
- **Calibrated Confidence & Automatic Escalation**: Scores grounding, consistency, and completeness; triggers independent verification automatically when confidence drops below threshold or domain risk exceeds policy bounds.
- **Empirical Benchmark vs Fixed Heavy Pipeline**: Live side-by-side latency, token, and USD cost comparison across workloads.

## Quick Start

```bash
npm install
cp .env.example .env   # Add GEMINI_API_KEY
npm run dev
```

- Web UI: `http://localhost:5173`
- API Server: `http://localhost:3001`
