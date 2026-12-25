/**
 * script.js — Shows the lab on the page and connects its buttons.
 */
import { lab } from "./lab/controller.js";
import { describeOutcome, describeProbe } from "./lab/describe.js";

export class App {
  static mountUi() {
    if (typeof document === "undefined") return;
    let shownAudit = null;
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

      // Peer audit result. It is written once, because the box may hold a newer refusal by now.
      const peerOut = document.querySelector("#peer-audit-output");
      if (peerOut && state.lastPeerAudit !== shownAudit) {
        shownAudit = state.lastPeerAudit;
        peerOut.textContent = describeProbe(shownAudit);
      }
    };

    lab.onUpdate(render);
    lab.getState().then(render);

    // Wire manual Chaos Lab buttons
    document.querySelectorAll("[data-chaos]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const scenario = btn.getAttribute("data-chaos");
        const statusEl = document.querySelector("#chaos-last-outcome");
        const res = await lab.injectChaos(scenario);
        if (statusEl) statusEl.textContent = describeOutcome(res);
      });
    });

    const haltBtn = document.querySelector("#btn-pull-halt");
    if (haltBtn) {
      haltBtn.addEventListener("click", async () => {
        const res = await lab.pullEmergencyHalt("MANUAL_RED_SWITCH_PULL");
        const statusEl = document.querySelector("#chaos-last-outcome");
        if (statusEl) statusEl.textContent = `[HALT_PULLED] Receipt #${res.receipt.seq} latched. This page now refuses every fault, tamper test, probe and partner call until you authorize a grant reset or reload it.`;
      });
    }

    const resetBtn = document.querySelector("#btn-grant-reset");
    if (resetBtn) {
      resetBtn.addEventListener("click", async () => {
        const res = await lab.authorizeGrantRecovery("Operator verified flat state via UI grant button");
        const statusEl = document.querySelector("#chaos-last-outcome");
        if (statusEl) statusEl.textContent = `[GRANT_RECOVERY] HALT and faults cleared. A new receipt chain starts with Receipt #${res.receipt.seq}.`;
      });
    }

    const verifyBtn = document.querySelector("#btn-verify-chain");
    if (verifyBtn) {
      verifyBtn.addEventListener("click", async () => {
        const res = await lab.verifyReceiptChain();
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
        const blob = new Blob([lab.exportReceiptJsonl()], { type: "application/x-ndjson" });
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
        const res = await lab.probePeerSite(input ? input.value : "");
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
