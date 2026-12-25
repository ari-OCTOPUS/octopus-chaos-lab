import test from "node:test";
import assert from "node:assert/strict";

import { ChaosLabPage } from "../script.js";

const PEER = "https://peer.example/";

/** The three tools that change the lab or contact another site. */
const TOOLS = {
  inject_chaos_fault: (page) => page.injectChaos("budget_storm"),
  simulate_receipt_tamper: (page) => page.simulateTamper(1),
  probe_peer_site: (page) => page.probePeerSite(PEER),
};

/** Counts requests and answers each with an empty manifest. */
function countRequests(t) {
  return t.mock.method(globalThis, "fetch", async () => new Response("{}")).mock;
}

function receiptsAfter(page, action) {
  const { entries } = page.organism.receipts;
  return entries.slice(entries.findIndex((entry) => entry.action === action) + 1);
}

for (const [tool, call] of Object.entries(TOOLS)) {
  test(`${tool} refuses after HALT and leaves a DENIED receipt`, async (t) => {
    const requests = countRequests(t);
    const page = new ChaosLabPage();
    await page.pullEmergencyHalt("TEST_STOP");

    const result = await call(page);

    assert.equal(result.ok, false);
    assert.equal(result.status, "DENIED");
    assert.equal(result.code, "HALT_ACTIVE");
    assert.match(result.nextStep, /Authorize Grant Reset/);
    assert.deepEqual(receiptsAfter(page, "PULL_EMERGENCY_HALT").map((entry) => entry.status), ["DENIED"]);
    assert.equal(requests.callCount(), 0);
    const state = await page.getState();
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
    const page = new ChaosLabPage();
    await page.injectChaos(fault);

    for (const [tool, call] of Object.entries(TOOLS)) {
      const result = await call(page);
      assert.equal(result.code, code, tool);
    }
    assert.equal(requests.callCount(), 0);
  });
}

test("Reading the lab still works after HALT, and a grant reset unlocks the tools", async () => {
  const page = new ChaosLabPage();
  await page.pullEmergencyHalt("TEST_STOP");
  assert.equal((await page.getState()).halt.code, "HALT_ACTIVE");
  assert.equal((await page.verifyReceiptChain()).valid, true);

  await page.authorizeGrantRecovery("Checked by the test");

  assert.equal((await page.injectChaos("budget_storm")).ok, true);
});

test("A lab that nobody stalls stays ALIVE and keeps working", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 25) });
  const page = new ChaosLabPage();
  await page.getState();

  t.mock.timers.tick(10 * 60 * 1000);

  assert.equal((await page.getState()).heart.state, "ALIVE");
  assert.equal((await page.injectChaos("budget_storm")).ok, true);
});

test("An injected stall lasts until a grant reset", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 25) });
  const page = new ChaosLabPage();
  await page.injectChaos("heartbeat_coma");

  t.mock.timers.tick(10 * 60 * 1000);
  assert.equal((await page.getState()).heart.state, "COMA");

  await page.authorizeGrantRecovery("Checked by the test");
  assert.equal((await page.getState()).heart.state, "ALIVE");
});

test("HALT stops a probe that is already waiting for its peer", async (t) => {
  let peerWasAsked;
  const asked = new Promise((resolve) => { peerWasAsked = resolve; });
  const requests = t.mock.method(globalThis, "fetch", (url, { signal } = {}) => new Promise((resolve, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason));
    setTimeout(() => resolve(new Response('{"networks":[{"hocon":"./net.json"}]}')), 50);
    peerWasAsked();
  })).mock;
  const page = new ChaosLabPage();
  const probe = page.probePeerSite(PEER);
  await asked;

  await page.pullEmergencyHalt("TEST_STOP");
  const result = await probe;

  assert.equal(result.ok, false);
  assert.equal(result.code, "HALT_ACTIVE");
  assert.equal(requests.callCount(), 1);
  assert.deepEqual(receiptsAfter(page, "PULL_EMERGENCY_HALT").map((entry) => entry.status), ["FAILED"]);
});

for (const [name, code, stillLocked, interrupt] of [
  ["A fault that locks the lab", "HEART_COMA", true, (page) => page.injectChaos("heartbeat_coma")],
  ["A grant reset", "LAB_RESET", false, (page) => page.authorizeGrantRecovery("Checked by the test")],
]) {
  test(`${name} stops a waiting probe, which is never recorded as done`, async (t) => {
    let peerWasAsked;
    const asked = new Promise((resolve) => { peerWasAsked = resolve; });
    t.mock.method(globalThis, "fetch", (url, { signal } = {}) => new Promise((resolve, reject) => {
      signal?.addEventListener("abort", () => reject(signal.reason));
      setTimeout(() => resolve(new Response("{}")), 50);
      peerWasAsked();
    }));
    const page = new ChaosLabPage();
    const probe = page.probePeerSite(PEER);
    await asked;

    await interrupt(page);
    const result = await probe;

    assert.equal(result.code, code);
    assert.equal("nextStep" in result, stillLocked);
    const last = page.organism.receipts.entries.at(-1);
    assert.deepEqual([last.action, last.status], ["PROBE_PEER_SITE", "FAILED"]);
  });
}

test("Two tools that run at once leave an intact receipt chain", async (t) => {
  countRequests(t);
  const page = new ChaosLabPage();

  await Promise.all([page.injectChaos("budget_storm"), page.injectChaos("vbaa_injection"), page.probePeerSite(PEER)]);

  const chain = await page.verifyReceiptChain();
  assert.equal(chain.valid, true, chain.reason);
});
