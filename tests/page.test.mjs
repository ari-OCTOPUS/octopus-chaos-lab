import test from "node:test";
import assert from "node:assert/strict";

import { lab } from "../lab/controller.js";
import { App } from "../script.js";
import { openPage } from "./fake-page.mjs";

const { find } = openPage();
App.mountUi();

test("The probe box keeps the newest answer when something else on the page changes", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("{}"));
  const box = find("#peer-audit-output");
  const probe = () => find("#peer-probe-form").dispatch("submit");
  find("#peer-url-input").value = "https://peer.example/";

  await probe();
  assert.match(box.textContent, /^peer\.example: no score/);

  await find("#btn-pull-halt").dispatch("click");
  await probe();
  assert.match(box.textContent, /^No report: Emergency HALT latched/);

  await find("#btn-verify-chain").dispatch("click");
  assert.match(box.textContent, /^No report: Emergency HALT latched/);
});

test("A probe that an agent ran is shown on the page too", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response("{}"));
  await lab.authorizeGrantRecovery("Start of the test");

  await lab.probePeerSite("https://agent-choice.example/");

  assert.match(find("#peer-audit-output").textContent, /^agent-choice\.example: no score/);
});
