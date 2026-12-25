# OCTOPUS Chaos Lab — Biological Homeostasis & Proof-of-Behavior for the Open Agentic Web

> **Open Agentic Web Challenge Entry (MVP Profile 0.3)** · Zero Backend · 100% Browser WebCrypto · MIT Open-Source Community Library

## What It Solves

60% of organizations can't quickly terminate a misbehaving AI agent, says [Kiteworks' 2026 survey](https://www.kiteworks.com/resources/resource-center/reports/2026-data-security-and-compliance-risk-forecast-report/) of 225 security, IT, compliance and risk leaders. On the Open Agentic Web, browser-side multi-agent networks execute with the **visitor's own LLM API key** and compose with external partner sites over CORS — creating real risks of runaway token loops, silent config drift, prompt-injection handle escalation, and unverifiable agent logs.

**OCTOPUS Chaos Lab** brings Chaos Engineering and five biological safety organs directly into any browser — with **zero server runtime**:

| Organ | Function |
|---|---|
| `octo_heart` | Beat-lease liveness watchdog transitioning `ALIVE → DORMANT → COMA` on stalls |
| `octo_metabolism` | Pre-call token reservation with `2.6×` burst-safety multiplier & `HARD_REFUSE` spend-velocity breaker |
| `octo_halt` | Strict fail-closed emergency kill-switch (corrupted/unreadable oracle = refuse) + **Silent Policy-Flip Detector** |
| `vbaa_firewall` | 3-stage check (`ArtifactAdmission → ArgumentProvenanceGuard → ExecutorHandleFirewall`) of a simulated hostile message |
| `agent_receipts` | WebCrypto **SHA-256 hash-chained receipts** (`agent-receipts/1`), so an edit to an earlier receipt shows |

One gate stands in front of every fault, tamper test, probe and partner call. After HALT, or while a fault has the lab locked, the gate refuses, writes a `DENIED` receipt and says why. HALT also stops a probe that is already under way.

## 5-Agent Open Agentic Web Network (`octopus_chaos_lab.network.json`)

1. `octopus_frontman` — Front orchestrator routing across specialist safety & chaos agents
2. `chaos_director` — Executes 6 controlled fault-injection scenarios (`budget_storm`, `silent_policy_flip`, `corrupt_halt_oracle`, `heartbeat_coma`, `vbaa_injection`, `receipt_tamper`)
3. `homeostasis_auditor` — Inspects live organ vitals & executes visitor-confirmed irreversible `pull_emergency_halt` / `authorize_grant_recovery`
4. `receipt_verifier` — Replays and verifies every WebCrypto SHA-256 receipt from genesis
5. `peer_resilience_prober` — Reads another public `https://` Open Agentic Website over CORS, after the visitor confirms, for an 8-point homeostasis score, and can consult the allowlisted official Open Agentic Web partner (`worldwideagenticweb.org`) after visitor consent

## Reusable Community Contribution

`octo-homeostasis.js` holds the organs. `lab/action-gate.js` asks two of them, HALT and the heart, before each side effect, and renews the heart's lease each time it asks. Both are MIT-licensed ES modules with no dependencies.

```js
import { OctoOrganism } from "./octo-homeostasis.js";
import { ActionGate } from "./lab/action-gate.js";

const octo = new OctoOrganism();
const gate = new ActionGate(octo);
await gate.inTurn(() => octo.init());

// Refused with a DENIED receipt after HALT, or while the heart is stalled
await gate.guard("CLEAR_CART", () => clearCart());

// For a request, use gate.guardWait(): gate.halt("WHY") stops it while it waits
```

## What It Does Not Do

- The lab lives in the page's memory. A reload, another tab and each bridge window start a lab of their own, so HALT holds only in the page where it was pulled.
- HALT stops the lab's tools and the calls to partner sites. It doesn't stop the assistant's own model calls, or a partner call that the visitor already allowed.
- `octo_metabolism` counts the simulated calls of `budget_storm`. It doesn't meter or stop the assistant's own model calls.
- `vbaa_firewall` looks for a short list of patterns in the simulated message of `vbaa_injection`. It doesn't screen the chat.
- The receipts live in the page's memory and nobody signs them. The chain exposes an edited receipt, but someone who can rewrite the whole chain can also recompute it. A grant reset starts a new chain, so export the old one first.
- The Python project `agent-receipts` uses the same schema name for rows with other fields. Neither side can verify the other's chain.
- A probe refuses IP addresses, local names and redirects, but a browser doesn't show which address a public name leads to.

## Modules

| File | Its one job |
|---|---|
| `octo-homeostasis.js` | The five organs, for any site |
| `lab/action-gate.js` | Asks HALT and the heart before each side effect, for any site |
| `lab/peer-probe.js` | Reads and scores another website, and passes none of its text on |
| `lab/controller.js` | Joins the three above into the lab that the page's buttons and agents share |
| `lab/describe.js`, `script.js` | The page: its words, and its buttons |
| `site.js`, `site-actions.js`, `bridge/` | The agents: chat and dialogs, tools, and calls from other sites |
| `runtime/` | The challenge's reference runtime, unchanged (`runtime.sha256`) |
| `satellite.json`, `tools/live.mjs` | For a machine that looks after this site: what may run, and what needs the owner |

## Run & Verify Locally

```bash
node serve.mjs    # then open the address it prints
node --test       # Node 20.11+ and git

# Does the live site serve the commit that is checked out here? 0 = yes, 1 = no, 2 = couldn't tell
node tools/live.mjs https://ari-octopus.github.io/octopus-chaos-lab/
```

A merge to `main` publishes the site.
