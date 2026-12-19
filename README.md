# OCTOPUS Chaos Lab — Biological Homeostasis & Proof-of-Behavior for the Open Agentic Web

> **Open Agentic Web Challenge Entry (MVP Profile 0.3)** · Zero Backend · 100% Browser WebCrypto · MIT Open-Source Community Library

## What It Solves

60% of organizations report they cannot reliably terminate a misbehaving autonomous agent (CSA / Kiteworks 2026). On the Open Agentic Web, browser-side multi-agent networks execute with the **visitor's own LLM API key** and compose with external partner sites over CORS — creating real risks of runaway token loops, silent config drift, prompt-injection handle escalation, and unverifiable agent logs.

**OCTOPUS Chaos Lab** brings Chaos Engineering and five battle-tested biological safety organs directly into any browser — with **zero server runtime**:

| Organ | Function |
|---|---|
| `octo_heart` | Beat-lease liveness watchdog transitioning `ALIVE → DORMANT → COMA` on stalls |
| `octo_metabolism` | Pre-call token reservation with `2.6×` burst-safety multiplier & `HARD_REFUSE` spend-velocity breaker |
| `octo_halt` | Strict fail-closed emergency kill-switch (corrupted/unreadable oracle = refuse) + **Silent Policy-Flip Detector** |
| `vbaa_firewall` | 3-stage defense (`ArtifactAdmission → ArgumentProvenanceGuard → ExecutorHandleFirewall`) |
| `agent_receipts` | Append-only WebCrypto **SHA-256 hash-chained receipts** (`agent-receipts/1`), schema-compatible with `ari-OCTOPUS/agent-receipts` |

## 5-Agent Open Agentic Web Network (`octopus_chaos_lab.network.json`)

1. `octopus_frontman` — Front orchestrator routing across specialist safety & chaos agents
2. `chaos_director` — Executes 6 controlled fault-injection scenarios (`budget_storm`, `silent_policy_flip`, `corrupt_halt_oracle`, `heartbeat_coma`, `vbaa_injection`, `receipt_tamper`)
3. `homeostasis_auditor` — Inspects live organ vitals & executes visitor-confirmed irreversible `pull_emergency_halt` / `authorize_grant_recovery`
4. `receipt_verifier` — Replays and verifies every WebCrypto SHA-256 receipt from genesis
5. `peer_resilience_prober` — Probes any public `https://` Open Agentic Website via CORS for an 8-point homeostasis score and optionally delegates to the allowlisted official Open Agentic Web partner (`worldwideagenticweb.org`) after visitor consent

## Reusable Community Contribution (`octo-homeostasis.js`)

Drop our MIT-licensed, zero-dependency ES module into any Open Agentic Website in 3 lines:

```js
import { OctoOrganism, VbaaFirewall, auditAgenticManifest } from "./octo-homeostasis.js";
const octo = new OctoOrganism();
await octo.init();
```

## Run & Verify Locally

```bash
# Run automated unit tests (Node 20+)
node --test tests/homeostasis.test.mjs
```
