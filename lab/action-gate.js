/**
 * lab/action-gate.js: the one door in front of everything that changes the lab or contacts another site.
 *
 * The organs decide. A halted, drifted, unreadable or stalled organism refuses the action, and the refusal
 * leaves a DENIED receipt. Tasks take turns, because two receipts written at once would claim the same
 * place in the hash chain.
 */
export class ActionGate {
  constructor(organism) {
    this.organism = organism;
    this.lastTurn = Promise.resolve();
    this.waiting = new Set();
  }

  /**
   * Asks the heart for a beat. A page that runs this code is awake, so its lease is renewed. A stalled
   * heart can't answer: a stall that a chaos test injected stays until a grant reset.
   */
  beat() {
    const { heart } = this.organism;
    if (heart.forcedStallMs === 0 && heart.consecutiveFailures === 0) heart.beat();
  }

  /** What the organs allow right now. */
  verdict() {
    const halt = this.organism.halt.check();
    if (!halt.allowed) return { allowed: false, code: halt.code, reason: halt.reason };
    this.beat();
    const { allowsSideEffects, state } = this.organism.heart.status();
    if (!allowsSideEffects) {
      return { allowed: false, code: `HEART_${state}`, reason: `octo_heart is in ${state}, so side effects are blocked.` };
    }
    return { allowed: true, code: halt.code, reason: halt.reason };
  }

  /** Runs one task after another. A task that fails doesn't hold up the next one. */
  inTurn(task) {
    const turn = this.lastTurn.then(task);
    this.lastTurn = turn.catch(() => {});
    return turn;
  }

  /**
   * Runs the task if the organs allow it, and otherwise refuses with a DENIED receipt. A task that locks the
   * lab, such as a chaos test, also stops the requests that are still waiting.
   */
  guard(action, task) {
    return this.inTurn(async () => {
      const before = this.verdict();
      if (!before.allowed) return this.refuse(action, "DENIED", before);
      const result = await task();
      const after = this.verdict();
      if (!after.allowed) this.stopWaiting(after);
      return result;
    });
  }

  /**
   * Guards an action that waits on the network. The wait happens outside the turn, so HALT never has to wait
   * for a slow peer: it stops the request instead, through the signal that `wait` gets.
   */
  async guardWait(action, wait, finish) {
    const stop = new AbortController();
    const refusal = await this.guard(action, () => { this.waiting.add(stop); });
    if (refusal) return refusal;
    let outcome;
    try {
      outcome = await wait(stop.signal);
    } catch {
      // The error's own text can hold the peer's words, so it goes no further than here.
      stop.abort({ code: "REQUEST_FAILED", reason: "The request failed, so its answer was not used." });
    }
    this.waiting.delete(stop);
    return this.inTurn(() => (stop.signal.aborted ? this.refuse(action, "FAILED", stop.signal.reason) : finish(outcome)));
  }

  /** Stops every request that is still waiting on the network. */
  stopWaiting({ code, reason }) {
    for (const stop of this.waiting) stop.abort({ code, reason });
  }

  async refuse(action, status, { code, reason }) {
    const receipt = await this.organism.receipts.append({ actor: "action_gate", action, status, detail: { code, reason } });
    const refusal = { ok: false, status, code, reason, receiptSeq: receipt.seq };
    if (!this.verdict().allowed) refusal.nextStep = "The lab is locked. Only the visitor can unlock it, with Authorize Grant Reset.";
    return refusal;
  }
}
