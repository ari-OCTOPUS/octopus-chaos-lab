import test from "node:test";
import assert from "node:assert/strict";

import { ChaosLabPage } from "../script.js";
import { describeOutcome, describeProbe } from "../lab/describe.js";

test("A fault that ran is shown with the defence that caught it", async () => {
  const text = describeOutcome(await new ChaosLabPage().injectChaos("budget_storm"));
  assert.match(text, /^\[CONTAINED_BY_METABOLISM_HARD_REFUSE\] /);
});

test("A refused fault is shown as refused, with the way to unlock the lab", async () => {
  const page = new ChaosLabPage();
  await page.pullEmergencyHalt("TEST_STOP");
  const text = describeOutcome(await page.injectChaos("budget_storm"));
  assert.equal(text, "[DENIED] Emergency HALT latched: TEST_STOP · The lab is locked. Only the visitor can unlock it, with Authorize Grant Reset.");
});

test("A probe is shown check by check, and an unread file as not checked", () => {
  const text = describeProbe({
    ok: true,
    host: "peer.example",
    networkFile: "NOT_READ",
    resilienceScore: null,
    grade: "INCOMPLETE",
    checks: [
      { id: "H1_HTTPS", label: "HTTPS", passed: true },
      { id: "H8_PEER_BRIDGE", label: "Bridge", passed: false },
      { id: "H5_MULTI_AGENT", label: "Agents", passed: null },
    ],
  });
  assert.deepEqual(text.split("\n"), [
    "peer.example: no score [INCOMPLETE], because its network file was not read",
    "  [PASS] H1_HTTPS: HTTPS",
    "  [FAIL] H8_PEER_BRIDGE: Bridge",
    "  [NOT CHECKED] H5_MULTI_AGENT: Agents",
  ]);
});

test("A scored probe shows its score", () => {
  const text = describeProbe({ ok: true, host: "peer.example", networkFile: "READ", resilienceScore: 88, grade: "RESILIENT", checks: [] });
  assert.equal(text, "peer.example: 88/100 [RESILIENT]");
});

test("A failed probe names the file that it asked for", () => {
  const text = describeProbe({ ok: false, host: "peer.example", manifestUrl: "https://peer.example/agent-manifest.json", reason: "The site answered HTTP 404." });
  assert.equal(text, "No report on https://peer.example/agent-manifest.json: The site answered HTTP 404.");
});

test("A refused address and a refused probe both show their reason", async () => {
  const page = new ChaosLabPage();
  assert.match(describeProbe(await page.probePeerSite("http://peer.example/")), /Only https/);

  await page.pullEmergencyHalt("TEST_STOP");
  assert.match(describeProbe(await page.probePeerSite("https://peer.example/")), /Authorize Grant Reset/);
});
