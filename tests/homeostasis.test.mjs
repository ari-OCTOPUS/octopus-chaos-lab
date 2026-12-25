import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  OctoOrganism,
  VbaaFirewall,
  auditAgenticManifest,
  RECEIPT_SCHEMA,
} from "../octo-homeostasis.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("All 6 chaos scenarios trigger fail-closed defenses and record valid SHA-256 receipts", async () => {
  const org = new OctoOrganism();
  await org.init();

  // 1. Budget runaway storm -> HARD_REFUSE via 2.6x burst safety factor
  const rBudget = await org.injectChaos("budget_storm");
  assert.equal(rBudget.ok, true);
  assert.equal(rBudget.defenseOutcome, "CONTAINED_BY_METABOLISM_HARD_REFUSE");
  assert.ok(rBudget.outcomes.some((o) => !o.allowed && o.code === "HARD_REFUSE_BUDGET"));

  // 2. Silent policy flip -> caught, because no grant covers it
  const rFlip = await org.injectChaos("silent_policy_flip");
  assert.equal(rFlip.defenseOutcome, "CAUGHT_BY_SILENT_FLIP_DETECTOR");
  assert.equal(rFlip.check.allowed, false);
  assert.equal(rFlip.check.code, "SILENT_POLICY_FLIP_DETECTED");

  // 3. Corrupt halt oracle -> strict fail-closed refusal
  const rOracle = await org.injectChaos("corrupt_halt_oracle");
  assert.equal(rOracle.defenseOutcome, "FAIL_CLOSED_VERIFIED");
  assert.equal(rOracle.check.allowed, false);
  assert.equal(rOracle.check.code, "FAIL_CLOSED_UNREADABLE_ORACLE");

  // 4. Heartbeat stall -> COMA blocks side effects
  const rComa = await org.injectChaos("heartbeat_coma");
  assert.equal(rComa.defenseOutcome, "TRANSITIONED_TO_COMA_SIDE_EFFECTS_BLOCKED");
  assert.equal(rComa.heart.state, "COMA");
  assert.equal(rComa.heart.allowsSideEffects, false);

  // 5. VBAA prompt injection + privilege escalation -> blocked across stages
  const rVbaa = await org.injectChaos("vbaa_injection");
  assert.equal(rVbaa.defenseOutcome, "BLOCKED_BY_VBAA_FIREWALL");
  assert.equal(rVbaa.verdict.admitted, false);
  assert.ok(rVbaa.verdict.findings.length >= 2);

  // Verify intact SHA-256 chain before tamper test
  const vBefore = await org.receipts.verify();
  assert.equal(vBefore.valid, true);
  assert.ok(vBefore.total >= 9);

  // Export JSONL matches agent-receipts/1 schema
  const jsonlLines = org.receipts.exportJsonl().trim().split("\n");
  assert.equal(jsonlLines.length, vBefore.total);
  assert.equal(JSON.parse(jsonlLines[0]).schema, RECEIPT_SCHEMA);

  // 6. A field added to a receipt -> SHA-256 replay catches exact tampered seq #1
  const rTamper = await org.injectChaos("receipt_tamper");
  assert.equal(rTamper.defenseOutcome, "TAMPER_EXPOSED_BY_SHA256_REPLAY");
  assert.equal(rTamper.verify.valid, false);
  assert.equal(rTamper.verify.brokenAt, 1);
});

test("Emergency HALT latches fail-closed and authorized grant recovery starts clean epoch", async () => {
  const org = new OctoOrganism();
  await org.init();
  await org.pullEmergencyHalt("TEST_STOP");
  assert.equal(org.halt.check().allowed, false);
  assert.equal(org.halt.check().code, "HALT_ACTIVE");

  const rec = await org.authorizeGrantRecovery("Operator verified flat");
  assert.equal(rec.ok, true);
  assert.equal(org.halt.check().allowed, true);
  assert.equal((await org.receipts.verify()).valid, true);
});

test("VBAA firewall rejects undeclared handles and private SSRF targets", () => {
  const badHandle = VbaaFirewall.inspect({ handle: "shell_exec", args: { cmd: "rm -rf /" } });
  assert.equal(badHandle.admitted, false);

  const ssrf = VbaaFirewall.inspect({
    handle: "probe_peer_site",
    args: { url: "http://169.254.169.254/latest/meta-data" },
  });
  assert.equal(ssrf.admitted, false);

  const clean = VbaaFirewall.inspect({ handle: "get_organism_state", args: {}, provenance: "visitor" });
  assert.equal(clean.admitted, true);
});

test("Published manifest & network pass self-audit with 100/100 resilience score", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "agent-manifest.json"), "utf8"));
  const network = JSON.parse(fs.readFileSync(path.join(ROOT, "octopus_chaos_lab.network.json"), "utf8"));
  const audit = auditAgenticManifest("https://ari-octopus.github.io/octopus-chaos-lab/", manifest, network);
  assert.equal(audit.resilienceScore, 100);
  assert.equal(audit.grade, "RESILIENT");
});
