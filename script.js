/**
 * script.js — OCTOPUS Chaos Lab interactive page controller & shared state for site-actions.js.
 */
import { OctoOrganism, auditAgenticManifest } from "./octo-homeostasis.js";

const BLOCKED_HOST_RE = /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0|\[::1\])/i;

export class ChaosLabPage {
  constructor() {
    this.organism = new OctoOrganism();
    this.bootPromise = this.organism.init();
    this.listeners = new Set();
  }

  onUpdate(fn) {
    this.listeners.add(fn);
  }

  async _notify() {
    const state = await this.organism.getState();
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
    return this.organism.getState();
  }

  async injectChaos(scenario, payload = "") {
    await this.bootPromise;
    const result = await this.organism.injectChaos(scenario, payload);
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

  async simulateTamper(seq = 1) {
    await this.bootPromise;
    const result = await this.organism.injectChaos("receipt_tamper");
    await this._notify();
    return result;
  }

  async pullEmergencyHalt(reason = "VISITOR_CONFIRMED_HALT") {
    await this.bootPromise;
    const result = await this.organism.pullEmergencyHalt(reason);
    await this._notify();
    return result;
  }

  async authorizeGrantRecovery(operatorNote = "Visitor authorized clean grant reset") {
    await this.bootPromise;
    const result = await this.organism.authorizeGrantRecovery(operatorNote);
    await this._notify();
    return result;
  }

  async probePeerSite(rawUrl) {
    await this.bootPromise;
    let parsed;
    try {
      parsed = new URL(String(rawUrl || "").trim());
    } catch {
      return { ok: false, reason: "Invalid URL format; provide a full https:// Open Agentic Website URL." };
    }
    if (parsed.protocol !== "https:") {
      return { ok: false, reason: "Only public https:// URLs may be probed (SSRF & MVP 0.3 rule)." };
    }
    if (BLOCKED_HOST_RE.test(parsed.hostname)) {
      return { ok: false, reason: `Private or loopback host blocked by VBAA egress policy: ${parsed.hostname}` };
    }

    const baseHref = parsed.href.endsWith("/") ? parsed.href : parsed.href.replace(/\/[^/]*$/, "/");
    const manifestUrl = new URL("agent-manifest.json", baseHref).href;

    try {
      const mResp = await fetch(manifestUrl, { mode: "cors" });
      if (!mResp.ok) {
        const res = {
          ok: false,
          originUrl: baseHref,
          manifestUrl,
          httpStatus: mResp.status,
          reason: `Could not fetch ${manifestUrl} (HTTP ${mResp.status}). Site may lack agent-manifest.json or CORS headers.`,
        };
        this.organism.lastPeerAudit = res;
        await this.organism.receipts.append({
          actor: "peer_resilience_prober",
          action: "PROBE_PEER_SITE",
          status: "FAILED",
          detail: { manifestUrl, httpStatus: mResp.status },
        });
        await this._notify();
        return res;
      }
      const manifest = await mResp.json();
      let network = null;
      const firstNet = Array.isArray(manifest.networks) ? manifest.networks[0] : null;
      if (firstNet && firstNet.hocon) {
        const netUrl = new URL(firstNet.hocon, manifestUrl).href;
        try {
          const nResp = await fetch(netUrl, { mode: "cors" });
          if (nResp.ok) {
            network = await nResp.json();
          }
        } catch {
          network = null;
        }
      }
      const audit = auditAgenticManifest(baseHref, manifest, network);
      const result = { ok: true, manifestUrl, ...audit };
      this.organism.lastPeerAudit = result;
      await this.organism.receipts.append({
        actor: "peer_resilience_prober",
        action: "PROBE_PEER_SITE",
        status: "EXECUTED",
        detail: { manifestUrl, resilienceScore: audit.resilienceScore, grade: audit.grade },
      });
      await this._notify();
      return result;
    } catch (err) {
      const res = {
        ok: false,
        originUrl: baseHref,
        manifestUrl,
        reason: `Browser CORS or network fetch failed for ${manifestUrl}: ${err.message}`,
      };
      this.organism.lastPeerAudit = res;
      await this.organism.receipts.append({
        actor: "peer_resilience_prober",
        action: "PROBE_PEER_SITE",
        status: "FAILED",
        detail: { manifestUrl, error: err.message },
      });
      await this._notify();
      return res;
    }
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
        heartMeta.textContent = `Beat age: ${state.heart.beatAgeMs}ms · Failures: ${state.heart.consecutiveFailures} · Side-effects: ${state.heart.allowsSideEffects ? "ALLOWED" : "BLOCKED"}`;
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
      if (peerOut && state.lastPeerAudit) {
        const a = state.lastPeerAudit;
        if (!a.ok) {
          peerOut.textContent = `Probe failed for ${a.manifestUrl || a.originUrl || "URL"}: ${a.reason}`;
        } else {
          const lines = [
            `Peer: ${a.brand} (${a.originUrl}) — Score: ${a.resilienceScore}/100 [${a.grade}]`,
            ...a.checks.map((c) => `  [${c.passed ? "PASS" : "FAIL"}] ${c.id}: ${c.label} (${c.detail})`),
          ];
          peerOut.textContent = lines.join("\n");
        }
      }
    };

    App.page.onUpdate(render);
    App.page.getState().then(render);

    // Wire manual Chaos Lab buttons
    document.querySelectorAll("[data-chaos]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const scenario = btn.getAttribute("data-chaos");
        const statusEl = document.querySelector("#chaos-last-outcome");
        const res = await App.page.injectChaos(scenario);
        if (statusEl) {
          statusEl.textContent = `[${res.defenseOutcome || "OK"}] ${res.summary || res.reason || ""}`;
        }
      });
    });

    const haltBtn = document.querySelector("#btn-pull-halt");
    if (haltBtn) {
      haltBtn.addEventListener("click", async () => {
        const res = await App.page.pullEmergencyHalt("MANUAL_RED_SWITCH_PULL");
        const statusEl = document.querySelector("#chaos-last-outcome");
        if (statusEl) statusEl.textContent = `[HALT_PULLED] Receipt #${res.receipt.seq} latched. All autonomous actions now fail-closed.`;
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
        await App.page.probePeerSite(input ? input.value : "");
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
