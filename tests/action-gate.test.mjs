import test from "node:test";
import assert from "node:assert/strict";

import { ChaosLab } from "../lab/controller.js";

const PEER = "https://peer.example/";

/** The three tools that change the lab or contact another site. */
const TOOLS = {
  inject_chaos_fault: (lab) => lab.injectChaos("budget_storm"),
  simulate_receipt_tamper: (lab) => lab.simulateTamper(),
  probe_peer_site: (lab) => lab.probePeerSite(PEER),
};

/** Counts requests and answers each with an empty manifest. */
function countRequests(t) {
  return t.mock.method(globalThis, "fetch", async () => new Response("{}")).mock;
}

function receiptsAfter(lab, action) {
  const { entries } = lab.organism.receipts;
  return entries.slice(entries.findIndex((entry) => entry.action === action) + 1);
}

for (const [tool, call] of Object.entries(TOOLS)) {
  test(`${tool} refuses after HALT and leaves a DENIED receipt`, async (t) => {
    const requests = countRequests(t);
    const lab = new ChaosLab();
    await lab.pullEmergencyHalt("TEST_STOP");

    const result = await call(lab);

    assert.equal(result.ok, false);
    assert.equal(result.status, "DENIED");
    assert.equal(result.code, "HALT_ACTIVE");
    assert.match(result.nextStep, /Authorize Grant Reset/);
    assert.deepEqual(receiptsAfter(lab, "PULL_EMERGENCY_HALT").map((entry) => entry.status), ["DENIED"]);
    assert.equal(requests.callCount(), 0);
    const state = await lab.getState();
    assert.equal(state.metabolism.spentTokens, 0);
    assert.equal(state.receiptChain.valid, true);
  });
}

for (const [fault, code] of Object.entries({
  heartbeat_coma: "HEART_COMA",
  corrupt_halt_oracle: "FAIL_CLOSED_UNREADABLE_ORACLE",
  silent_policy_flip: "SILENT_POLICY_FLIP_DETECTED",
})) {
  test(`Every tool refuses while ${fault} has the lab locked`, async (t) => {
    const requests = countRequests(t);
    const lab = new ChaosLab();
    await lab.injectChaos(fault);

    for (const [tool, call] of Object.entries(TOOLS)) {
      const result = await call(lab);
      assert.equal(result.code, code, tool);
    }
    assert.equal(requests.callCount(), 0);
  });
}

test("Reading the lab still works after HALT, and a grant reset unlocks the tools", async () => {
  const lab = new ChaosLab();
  await lab.pullEmergencyHalt("TEST_STOP");
  assert.equal((await lab.getState()).halt.code, "HALT_ACTIVE");
  assert.equal((await lab.verifyReceiptChain()).valid, true);

  await lab.authorizeGrantRecovery("Checked by the test");

  assert.equal((await lab.injectChaos("budget_storm")).ok, true);
});

test("A lab that nobody stalls stays ALIVE and keeps working", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 25) });
  const lab = new ChaosLab();
  await lab.getState();

  t.mock.timers.tick(10 * 60 * 1000);

  assert.equal((await lab.getState()).heart.state, "ALIVE");
  assert.equal((await lab.injectChaos("budget_storm")).ok, true);
});

test("An injected stall lasts until a grant reset", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 25) });
  const lab = new ChaosLab();
  await lab.injectChaos("heartbeat_coma");

  t.mock.timers.tick(10 * 60 * 1000);
  assert.equal((await lab.getState()).heart.state, "COMA");

  await lab.authorizeGrantRecovery("Checked by the test");
  assert.equal((await lab.getState()).heart.state, "ALIVE");
});

test("HALT stops a probe that is already waiting for its peer", async (t) => {
  let peerWasAsked;
  const asked = new Promise((resolve) => { peerWasAsked = resolve; });
  const requests = t.mock.method(globalThis, "fetch", (url, { signal } = {}) => new Promise((resolve, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason));
    setTimeout(() => resolve(new Response('{"networks":[{"hocon":"./net.json"}]}')), 50);
    peerWasAsked();
  })).mock;
  const lab = new ChaosLab();
  const probe = lab.probePeerSite(PEER);
  await asked;

  await lab.pullEmergencyHalt("TEST_STOP");
  const result = await probe;

  assert.equal(result.ok, false);
  assert.equal(result.code, "HALT_ACTIVE");
  assert.equal(requests.callCount(), 1);
  assert.deepEqual(receiptsAfter(lab, "PULL_EMERGENCY_HALT").map((entry) => entry.status), ["FAILED"]);
});

for (const [name, code, stillLocked, interrupt] of [
  ["A fault that locks the lab", "HEART_COMA", true, (lab) => lab.injectChaos("heartbeat_coma")],
  ["A grant reset", "LAB_RESET", false, (lab) => lab.authorizeGrantRecovery("Checked by the test")],
]) {
  test(`${name} stops a waiting probe, which is never recorded as done`, async (t) => {
    let peerWasAsked;
    const asked = new Promise((resolve) => { peerWasAsked = resolve; });
    t.mock.method(globalThis, "fetch", (url, { signal } = {}) => new Promise((resolve, reject) => {
      signal?.addEventListener("abort", () => reject(signal.reason));
      setTimeout(() => resolve(new Response("{}")), 50);
      peerWasAsked();
    }));
    const lab = new ChaosLab();
    const probe = lab.probePeerSite(PEER);
    await asked;

    await interrupt(lab);
    const result = await probe;

    assert.equal(result.code, code);
    assert.equal("nextStep" in result, stillLocked);
    const last = lab.organism.receipts.entries.at(-1);
    assert.deepEqual([last.action, last.status], ["PROBE_PEER_SITE", "FAILED"]);
  });
}

test("Two tools that run at once leave an intact receipt chain", async (t) => {
  countRequests(t);
  const lab = new ChaosLab();

  await Promise.all([lab.injectChaos("budget_storm"), lab.injectChaos("vbaa_injection"), lab.probePeerSite(PEER)]);

  const chain = await lab.verifyReceiptChain();
  assert.equal(chain.valid, true, chain.reason);
});
