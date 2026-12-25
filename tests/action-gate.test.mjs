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

/** A peer that never answers, so a request to it ends only when it is stopped. */
function silentPeer(t) {
  let wasAsked;
  const asked = new Promise((resolve) => { wasAsked = resolve; });
  t.mock.method(globalThis, "fetch", (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason));
    wasAsked();
  }));
  return { asked };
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

for (const [name, code, stillLocked, interrupt] of [
  ["HALT", "HALT_ACTIVE", true, (lab) => lab.pullEmergencyHalt("TEST_STOP")],
  ["A fault that locks the lab", "HEART_COMA", true, (lab) => lab.injectChaos("heartbeat_coma")],
  ["A grant reset", "LAB_RESET", false, (lab) => lab.authorizeGrantRecovery("Checked by the test")],
]) {
  test(`${name} stops a waiting probe, which is never recorded as done`, async (t) => {
    const { asked } = silentPeer(t);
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

test("HALT stops a waiting request at once, even while another task has the turn", async () => {
  const { gate } = new ChaosLab();
  const never = new Promise(() => {});
  const signal = await new Promise((resolve) => {
    gate.guardWait("ASK_SITE", (stop) => { resolve(stop); return never; }, assert.fail);
  });
  gate.guard("SLOW_TASK", () => never);

  gate.halt("TEST_STOP");

  assert.equal(signal.reason?.code, "HALT_ACTIVE");
});

test("Two tools that run at once leave an intact receipt chain", async (t) => {
  countRequests(t);
  const lab = new ChaosLab();

  await Promise.all([lab.injectChaos("budget_storm"), lab.injectChaos("vbaa_injection"), lab.probePeerSite(PEER)]);

  const chain = await lab.verifyReceiptChain();
  assert.equal(chain.valid, true, chain.reason);
});

test("HALT after a quiet minute is recorded with a heart that is awake", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 25) });
  const lab = new ChaosLab();
  await lab.getState();
  t.mock.timers.tick(60 * 1000);

  const { state } = await lab.pullEmergencyHalt("TEST_STOP");

  assert.deepEqual([state.snapshots.at(-1).label, state.snapshots.at(-1).heart.state], ["HALT_PULLED", "ALIVE"]);
});

test("HALT in the same instant as a reset and a probe leaves no probe running", async (t) => {
  const stopped = [];
  t.mock.method(globalThis, "fetch", (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => { stopped.push(url.host); reject(signal.reason); });
    setTimeout(() => resolve(new Response("{}")), 50);
  }));
  const lab = new ChaosLab();
  await lab.pullEmergencyHalt("TEST_STOP");

  const [, probe] = await Promise.all([lab.authorizeGrantRecovery("Checked by the test"), lab.probePeerSite(PEER), lab.pullEmergencyHalt("TEST_STOP_AGAIN")]);

  assert.equal(probe.code, "HALT_ACTIVE");
  assert.deepEqual(stopped, ["peer.example"]);
});

test("A probe gives up on a peer that doesn't answer within 20 seconds", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { asked } = silentPeer(t);
  const probe = new ChaosLab().probePeerSite(PEER);
  await asked;

  t.mock.timers.tick(20_000);

  const { status, code, reason } = await probe;
  assert.deepEqual([status, code, reason], ["FAILED", "NO_ANSWER", "No complete answer came within 20 seconds."]);
});

test("An answer that comes after HALT isn't used, even when HALT was pulled on the organ itself", async () => {
  const { gate, organism } = new ChaosLab();
  const result = await gate.guardWait("ASK_SITE", async () => { organism.halt.pull("TEST_STOP"); }, assert.fail);
  assert.deepEqual([result.status, result.code], ["FAILED", "HALT_ACTIVE"]);
});

test("The tamper test and a refused address leave a receipt too", async () => {
  const lab = new ChaosLab();
  const last = () => lab.organism.receipts.entries.at(-1);

  const refused = await lab.probePeerSite("http://peer.example/");
  assert.deepEqual([last().action, last().status, last().seq], ["PROBE_PEER_SITE", "DENIED", refused.receiptSeq]);
  assert.equal("nextStep" in refused, false);

  for (const tamper of [() => lab.simulateTamper(), () => lab.injectChaos("receipt_tamper")]) {
    const { state } = await tamper();
    assert.deepEqual([last().action, last().status], ["CHAOS_RECEIPT_TAMPER", "EXECUTED"]);
    assert.equal(state.receiptChain.total, last().seq);
    assert.equal(state.receiptChain.brokenAt, 1);
  }
});

test("After HALT, a bad address is refused because of the HALT", async () => {
  const lab = new ChaosLab();
  await lab.pullEmergencyHalt("TEST_STOP");
  assert.equal((await lab.probePeerSite("http://peer.example/")).code, "HALT_ACTIVE");
});

test("A partner site is contacted only while the lab is open and the visitor agrees", async () => {
  const lab = new ChaosLab();
  const last = () => lab.organism.receipts.entries.at(-1);
  let questions = 0;
  const visitorSays = (decision) => async () => { questions += 1; return decision; };

  assert.deepEqual(await lab.admitPartner("partner.example", visitorSays("decline")), { ok: true, decision: "decline" });
  assert.equal(last().action, "ORGANISM_BOOT");

  assert.deepEqual(await lab.admitPartner("partner.example", visitorSays("allow")), { ok: true, decision: "allow" });
  assert.deepEqual([last().action, last().status, last().detail], ["ADMIT_PARTNER_SITE", "EXECUTED", { host: "partner.example" }]);

  await lab.pullEmergencyHalt("TEST_STOP");
  const refused = await lab.admitPartner("partner.example", visitorSays("allow"));
  assert.deepEqual([refused.ok, refused.code, last().action, last().status], [false, "HALT_ACTIVE", "ADMIT_PARTNER_SITE", "DENIED"]);
  assert.equal(questions, 2);
});

test("A yes that comes after HALT doesn't admit the partner site", async () => {
  const lab = new ChaosLab();
  const result = await lab.admitPartner("partner.example", async () => {
    await lab.pullEmergencyHalt("TEST_STOP");
    return "allow";
  });
  assert.deepEqual([result.ok, result.code], [false, "HALT_ACTIVE"]);
});
