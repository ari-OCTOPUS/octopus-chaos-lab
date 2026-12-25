/**
 * script.js — OCTOPUS Chaos Lab interactive page controller & shared state for site-actions.js.
 */
import { OctoOrganism } from "./octo-homeostasis.js";
import { ActionGate } from "./lab/action-gate.js";
import { describeOutcome, describeProbe } from "./lab/describe.js";
import { findManifest, probePeer } from "./lab/peer-probe.js";

export class ChaosLabPage {
  constructor() {
    this.organism = new OctoOrganism();
    this.gate = new ActionGate(this.organism);
    this.bootPromise = this.gate.inTurn(() => this.organism.init());
    this.listeners = new Set();
  }

  onUpdate(fn) {
    this.listeners.add(fn);
  }

  async _notify() {
    const state = await this.getState();
    for (const fn of this.listeners) {
      try {
        fn(state);
      } catch (err) {
        console.error("UI listener error", err);
      }
    }
    return state;
  }

  async getState() {
    await this.bootPromise;
    this.gate.beat();
    return this.organism.getState();
  }

  async injectChaos(scenario, payload = "") {
    const result = await this.gate.guard("INJECT_CHAOS_FAULT", () => this.organism.injectChaos(scenario, payload));
    await this._notify();
    return result;
  }

  async verifyReceiptChain() {
    await this.bootPromise;
    const verification = await this.organism.receipts.verify();
    await this._notify();
    return {
      ok: true,
      schema: "agent-receipts/1",
      ...verification,
      headHash: this.organism.receipts.headHash(),
    };
  }

  async simulateTamper() {
    const result = await this.gate.guard("SIMULATE_RECEIPT_TAMPER", () => this.organism.injectChaos("receipt_tamper"));
    await this._notify();
    return result;
  }

  /** Latches HALT at once. Only its receipt waits for its turn in the chain. */
  async pullEmergencyHalt(reason = "VISITOR_CONFIRMED_HALT") {
    this.organism.halt.pull(reason);
    this.gate.stopWaiting(this.organism.halt.check());
    const result = await this.gate.inTurn(() => this.organism.pullEmergencyHalt(reason));
    await this._notify();
    return result;
  }

  async authorizeGrantRecovery(operatorNote = "Visitor authorized clean grant reset") {
    const result = await this.gate.inTurn(() => {
      this.gate.stopWaiting({ code: "LAB_RESET", reason: "A grant reset started a new epoch while the request was waiting." });
      return this.organism.authorizeGrantRecovery(operatorNote);
    });
    await this._notify();
    return result;
  }

  async probePeerSite(address) {
    const { url, reason } = findManifest(address);
    if (reason) return { ok: false, reason };
    const result = await this.gate.guardWait(
      "PROBE_PEER_SITE",
      (signal) => probePeer(url, signal),
      (probe) => this._recordProbe(probe),
    );
    await this._notify();
    return result;
  }

  async _recordProbe(probe) {
    const { ok, manifestUrl, resilienceScore, grade, reason } = probe;
    this.organism.lastPeerAudit = probe;
    await this.organism.receipts.append({
      actor: "peer_resilience_prober",
      action: "PROBE_PEER_SITE",
      status: ok ? "EXECUTED" : "FAILED",
      detail: ok ? { manifestUrl, resilienceScore, grade } : { manifestUrl, reason },
    });
    return probe;
  }

  exportReceiptJsonl() {
    return this.organism.receipts.exportJsonl();
  }
}

export class App {
  static page = new ChaosLabPage();

  static mountUi() {
    if (typeof document === "undefined") return;
    const render = (state) => {
      // Heart organ
      const heartBadge = document.querySelector("#organ-heart-state");
      const heartMeta = document.querySelector("#organ-heart-meta");
      if (heartBadge) {
        heartBadge.textContent = state.heart.state;
        heartBadge.dataset.status = state.heart.state.toLowerCase();
      }
      if (heartMeta) {
        heartMeta.textContent = `Beat age: ${state.heart.beatAgeMs}ms · Failures: ${state.heart.consecutiveFailures} · This organ ${state.heart.allowsSideEffects ? "allows" : "blocks"} side effects`;
      }

      // Metabolism organ
      const metabPct = document.querySelector("#organ-metab-pct");
      const metabBar = document.querySelector("#organ-metab-bar");
      const metabMeta = document.querySelector("#organ-metab-meta");
      if (metabPct) metabPct.textContent = `${state.metabolism.utilizationPct}%`;
      if (metabBar) metabBar.style.width = `${Math.min(100, state.metabolism.utilizationPct)}%`;
      if (metabMeta) {
        metabMeta.textContent = `${state.metabolism.spentTokens.toLocaleString()} / ${state.metabolism.budgetTokens.toLocaleString()} tok · 2.6× burst guard · Refused: ${state.metabolism.refusedCount}`;
      }

      // Halt organ
      const haltBadge = document.querySelector("#organ-halt-state");
      const haltMeta = document.querySelector("#organ-halt-meta");
      if (haltBadge) {
        haltBadge.textContent = state.halt.allowed ? "CLEAR" : state.halt.code;
        haltBadge.dataset.status = state.halt.allowed ? "alive" : "coma";
      }
      if (haltMeta) haltMeta.textContent = state.halt.reason;

      // VBAA organ
      const vbaaBadge = document.querySelector("#organ-vbaa-count");
      if (vbaaBadge) vbaaBadge.textContent = `${state.vbaa.blockedCount} blocked`;

      // Receipt chain organ
      const chainBadge = document.querySelector("#organ-chain-state");
      const chainMeta = document.querySelector("#organ-chain-meta");
      const receiptList = document.querySelector("#receipt-list");
      if (chainBadge) {
        chainBadge.textContent = state.receiptChain.valid ? `VERIFIED (${state.receiptChain.total})` : `TAMPERED @ #${state.receiptChain.brokenAt}`;
        chainBadge.dataset.status = state.receiptChain.valid ? "alive" : "coma";
      }
      if (chainMeta) {
        chainMeta.textContent = `Schema: ${state.receiptSchema} · Head: ${state.receiptChain.headHash.slice(0, 16)}…`;
      }
      if (receiptList) {
        receiptList.innerHTML = "";
        for (const r of [...state.receiptChain.recent].reverse()) {
          const li = document.createElement("li");
          li.className = `receipt-item receipt-${r.status.toLowerCase()}`;
          const head = document.createElement("div");
          head.className = "receipt-head";
          head.textContent = `#${r.seq} · ${r.status} · ${r.actor} → ${r.action}`;
          const hash = document.createElement("code");
          hash.className = "receipt-hash";
          hash.textContent = `sha256:${r.chain_hash.slice(0, 20)}… ← prev:${r.prev_hash.slice(0, 12)}…`;
          li.append(head, hash);
          receiptList.append(li);
        }
      }

      // Timeline snapshots
      const timelineEl = document.querySelector("#timeline-list");
      if (timelineEl) {
        timelineEl.innerHTML = "";
        for (const snap of [...state.snapshots].reverse()) {
          const li = document.createElement("li");
          li.textContent = `T${snap.step} [${snap.label}] · Heart=${snap.heart.state} · Halt=${snap.halt.code} · Receipts=${snap.receiptCount}`;
          timelineEl.append(li);
        }
      }

      // Peer audit result
      const peerOut = document.querySelector("#peer-audit-output");
      if (peerOut && state.lastPeerAudit) peerOut.textContent = describeProbe(state.lastPeerAudit);
    };

    App.page.onUpdate(render);
    App.page.getState().then(render);

    // Wire manual Chaos Lab buttons
    document.querySelectorAll("[data-chaos]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const scenario = btn.getAttribute("data-chaos");
        const statusEl = document.querySelector("#chaos-last-outcome");
        const res = await App.page.injectChaos(scenario);
        if (statusEl) statusEl.textContent = describeOutcome(res);
      });
    });

    const haltBtn = document.querySelector("#btn-pull-halt");
    if (haltBtn) {
      haltBtn.addEventListener("click", async () => {
        const res = await App.page.pullEmergencyHalt("MANUAL_RED_SWITCH_PULL");
        const statusEl = document.querySelector("#chaos-last-outcome");
        if (statusEl) statusEl.textContent = `[HALT_PULLED] Receipt #${res.receipt.seq} latched. Every fault, tamper test and probe is now refused until you authorize a grant reset.`;
      });
    }

    const resetBtn = document.querySelector("#btn-grant-reset");
    if (resetBtn) {
      resetBtn.addEventListener("click", async () => {
        const res = await App.page.authorizeGrantRecovery("Operator verified flat state via UI grant button");
        const statusEl = document.querySelector("#chaos-last-outcome");
        if (statusEl) statusEl.textContent = `[GRANT_RECOVERY] Fresh organism epoch booted (Receipt #${res.receipt.seq}).`;
      });
    }

    const verifyBtn = document.querySelector("#btn-verify-chain");
    if (verifyBtn) {
      verifyBtn.addEventListener("click", async () => {
        const res = await App.page.verifyReceiptChain();
        const statusEl = document.querySelector("#chaos-last-outcome");
        if (statusEl) {
          statusEl.textContent = res.valid
            ? `[CHAIN_OK] Verified ${res.total} WebCrypto SHA-256 receipts (head ${res.headHash.slice(0, 16)}…).`
            : `[TAMPER_DETECTED] Chain broken at receipt #${res.brokenAt}: ${res.reason}`;
        }
      });
    }

    const exportBtn = document.querySelector("#btn-export-jsonl");
    if (exportBtn) {
      exportBtn.addEventListener("click", () => {
        const blob = new Blob([App.page.exportReceiptJsonl()], { type: "application/x-ndjson" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "octopus-agent-receipts-v1.jsonl";
        a.click();
        URL.revokeObjectURL(a.href);
      });
    }

    const peerForm = document.querySelector("#peer-probe-form");
    if (peerForm) {
      peerForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const input = document.querySelector("#peer-url-input");
        const out = document.querySelector("#peer-audit-output");
        if (out) out.textContent = "Probing peer agent-manifest.json via CORS…";
        const res = await App.page.probePeerSite(input ? input.value : "");
        if (out) out.textContent = describeProbe(res);
      });
    }
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => App.mountUi());
  } else {
    App.mountUi();
  }
}
