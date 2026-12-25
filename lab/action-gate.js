/**
 * lab/action-gate.js: the one door in front of every fault, probe and partner call.
 *
 * HALT and the heart decide. When HALT is on, when its sensor or policy can't be trusted, or when the heart has
 * stalled, the gate refuses the action, and the refusal leaves a DENIED receipt. Tasks take turns, because two
 * receipts written at once would claim the same place in the hash chain.
 */
export class ActionGate {
  /** `nextStep` is a sentence for whoever is refused while the lab is locked: how it is unlocked. */
  constructor(organism, { nextStep } = {}) {
    this.organism = organism;
    this.nextStep = nextStep;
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

  /** What HALT and the heart allow right now. */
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

  /**
   * Runs one task after another. A task that fails doesn't hold up the next one, and a task that leaves the lab
   * locked also stops the requests that are still waiting.
   */
  inTurn(task) {
    const turn = this.lastTurn.then(async () => {
      this.beat();
      try {
        return await task();
      } finally {
        const now = this.verdict();
        if (!now.allowed) this.stopWaiting(now);
      }
    });
    this.lastTurn = turn.catch(() => {});
    return turn;
  }

  /** Runs the task if HALT and the heart allow it, and otherwise refuses with a DENIED receipt. */
  guard(action, task) {
    return this.inTurn(() => {
      const now = this.verdict();
      return now.allowed ? task() : this.refuse(action, "DENIED", now);
    });
  }

  /** Latches HALT at once and stops what is still waiting. Only the receipt of the HALT waits for its turn. */
  halt(reason) {
    this.organism.halt.pull(reason);
    this.stopWaiting(this.organism.halt.check());
    return this.inTurn(() => this.organism.pullEmergencyHalt(reason));
  }

  /**
   * Guards an action that waits for an answer, such as a request. The wait happens outside the turn, so HALT
   * never has to wait for a slow site: it stops the request instead, through the signal that `wait` gets.
   * `limitMs` stops it after that time.
   */
  async guardWait(action, wait, finish, { limitMs } = {}) {
    const stop = new AbortController();
    const refusal = await this.guard(action, () => { this.waiting.add(stop); });
    if (refusal) return refusal;
    const timer = limitMs && setTimeout(() => {
      stop.abort({ code: "NO_ANSWER", reason: `No complete answer came within ${limitMs / 1000} seconds.` });
    }, limitMs);
    let outcome;
    try {
      outcome = await wait(stop.signal);
    } catch {
      // The error's own text can hold the peer's words, so it goes no further than here.
      stop.abort({ code: "REQUEST_FAILED", reason: "The request failed, so its answer was not used." });
    }
    clearTimeout(timer);
    this.waiting.delete(stop);
    return this.inTurn(() => {
      const now = this.verdict();
      if (!now.allowed) stop.abort(now);
      return stop.signal.aborted ? this.refuse(action, "FAILED", stop.signal.reason) : finish(outcome);
    });
  }

  /** Stops everything that is still waiting for an answer. */
  stopWaiting({ code, reason }) {
    for (const stop of this.waiting) stop.abort({ code, reason });
  }

  /** Writes the receipt of a refusal. Call it only from a task that has its turn. */
  async refuse(action, status, { code, reason }) {
    const receipt = await this.organism.receipts.append({ actor: "action_gate", action, status, detail: { code, reason } });
    const refusal = { ok: false, status, code, reason, receiptSeq: receipt.seq };
    if (this.nextStep && !this.verdict().allowed) refusal.nextStep = this.nextStep;
    return refusal;
  }
}
