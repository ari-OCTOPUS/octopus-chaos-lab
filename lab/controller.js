/**
 * lab/controller.js: the lab itself, which the page's buttons and its agents' tools share.
 *
 * It joins the organs, the gate in front of them and the peer probe. It knows nothing about the page. It lives as
 * long as the page that loaded it, so a reload, another tab and a bridge window each have a lab of their own.
 */
import { OctoOrganism } from "../octo-homeostasis.js";
import { ActionGate } from "./action-gate.js";
import { findManifest, probePeer } from "./peer-probe.js";

const NEXT_STEP = "The lab is locked. Only the visitor can unlock it, with Authorize Grant Reset.";
const PROBE_LIMIT_MS = 20_000;

export class ChaosLab {
  constructor() {
    this.organism = new OctoOrganism();
    this.gate = new ActionGate(this.organism, { nextStep: NEXT_STEP });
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
    const result = await this.gate.guard("INJECT_CHAOS_FAULT", () => this._runFault(scenario, payload));
    await this._notify();
    return result;
  }

  /** The organs write the receipt of every fault but the tamper test, so its receipt is written here. */
  async _runFault(scenario, payload) {
    const result = await this.organism.injectChaos(scenario, payload);
    if (result.scenario !== "receipt_tamper") return result;
    await this.organism.receipts.append({
      actor: "agent_receipts",
      action: "CHAOS_RECEIPT_TAMPER",
      status: "EXECUTED",
      detail: { tamperedSeq: result.tamper.tamperedSeq },
    });
    return { ...result, state: await this.organism.getState() };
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
    const result = await this.gate.guard("SIMULATE_RECEIPT_TAMPER", () => this._runFault("receipt_tamper"));
    await this._notify();
    return result;
  }

  async pullEmergencyHalt(reason = "VISITOR_CONFIRMED_HALT") {
    const result = await this.gate.halt(reason);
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

  /** Refuses the action now if the lab is locked, so that nobody is asked about something that can't run. */
  async refuseIfLocked(action) {
    const refusal = await this.gate.guard(action, () => null);
    if (refusal) await this._notify();
    return refusal;
  }

  async probePeerSite(address) {
    const action = "PROBE_PEER_SITE";
    const { url, reason } = findManifest(address);
    const result = url
      ? await this.gate.guardWait(action, (signal) => probePeer(url, signal), (probe) => this._recordProbe(probe), { limitMs: PROBE_LIMIT_MS })
      : await this.gate.guard(action, () => this.gate.refuse(action, "DENIED", { code: "ADDRESS_REFUSED", reason }));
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

  /**
   * Lets the agents contact a partner site if the lab is open and the visitor agrees. `askVisitor` returns the
   * visitor's decision. A yes doesn't count if the lab was locked or reset while the question was open.
   */
  async admitPartner(host, askVisitor) {
    const result = await this.gate.guardWait("ADMIT_PARTNER_SITE", askVisitor, async (decision) => {
      if (decision !== "decline") {
        await this.organism.receipts.append({ actor: "visitor_consent", action: "ADMIT_PARTNER_SITE", status: "EXECUTED", detail: { host } });
      }
      return { ok: true, decision };
    });
    await this._notify();
    return result;
  }

  exportReceiptJsonl() {
    return this.organism.receipts.exportJsonl();
  }
}

export const lab = new ChaosLab();
