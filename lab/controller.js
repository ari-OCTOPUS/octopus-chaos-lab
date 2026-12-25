/**
 * lab/controller.js: the one lab that the page, the agents' tools and the bridge share.
 *
 * It joins the organs, the gate in front of them and the peer probe. It knows nothing about the page.
 */
import { OctoOrganism } from "../octo-homeostasis.js";
import { ActionGate } from "./action-gate.js";
import { findManifest, probePeer } from "./peer-probe.js";

export class ChaosLab {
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

export const lab = new ChaosLab();
