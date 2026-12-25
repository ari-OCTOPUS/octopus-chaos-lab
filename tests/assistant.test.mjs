import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

import { lab } from "../lab/controller.js";
import { Engine } from "../runtime/engine.js";
import { AssistantMount } from "../site.js";
import { openPage } from "./fake-page.mjs";

const PROBE = { action: "probe_peer_site", origin: "https://lab.example", arguments: { url: "https://peer.example/agents/" } };
const PARTNER = { kind: "network", peerLabel: "Partner", peerOrigin: "partner.example", requestText: "Hello" };

/** The runtime's own engine, connected to this site the way start() does it. `answer` is what the visitor picks. */
function connectedEngine(answer) {
  const engine = new Engine({ originUrl: "https://lab.example" });
  const questions = [];
  engine.onConsent = async (info) => {
    questions.push(info.peerOrigin);
    return answer;
  };
  AssistantMount.connect(engine);
  return { engine, questions };
}

/** The dialog that opens now or in a moment. */
async function openedDialog(body) {
  for (let turn = 0; turn < 100 && !body.children.at(-1)?.open; turn += 1) await new Promise(setImmediate);
  assert.ok(body.children.at(-1)?.open, "a dialog opens");
  return body.children.at(-1);
}

beforeEach(() => lab.authorizeGrantRecovery("Start with an open lab"));

const DIALOGS = {
  probe_peer_site: PROBE,
  pull_emergency_halt: { ...PROBE, action: "pull_emergency_halt", arguments: { reason: "Test" } },
  authorize_grant_recovery: { ...PROBE, action: "authorize_grant_recovery", arguments: { operator_note: "Test" } },
};
for (const [action, item] of Object.entries(DIALOGS)) {
  test(`${action} waits for the visitor, and only the confirming button means yes`, async (t) => {
    const { body } = openPage(t);
    const { engine } = connectedEngine();
    const { confirm, decline } = AssistantMount.DIALOGS[action](item.arguments);

    for (const [answer, choose] of [
      [true, (dialog) => dialog.everything().find((element) => element.textContent === confirm).dispatch("click")],
      [false, (dialog) => dialog.everything().find((element) => element.textContent === decline).dispatch("click")],
      [false, (dialog) => dialog.dispatch("cancel")],
    ]) {
      const asked = engine.onActionConfirm([item]);
      await choose(await openedDialog(body));
      assert.equal(await asked, answer);
    }
  });
}

test("The question before a probe names the site that will be contacted and shows the whole address", async (t) => {
  const { body } = openPage(t);
  const { engine } = connectedEngine();
  const asked = engine.onActionConfirm([PROBE]);
  const dialog = await openedDialog(body);
  const texts = dialog.everything().map((element) => element.textContent);

  assert.ok(texts.includes("Contact peer.example?"));
  assert.ok(texts.some((text) => text.includes(PROBE.arguments.url)));

  await dialog.dispatch("cancel");
  await asked;
});

test("While the lab is locked, an agent's probe is refused without a question, and a reset is still offered", async (t) => {
  const { body } = openPage(t);
  const { engine } = connectedEngine();
  await lab.pullEmergencyHalt("TEST_STOP");

  await assert.rejects(engine.onActionConfirm([PROBE]), /Emergency HALT latched: TEST_STOP.*Authorize Grant Reset/);
  assert.equal(body.children.length, 0);
  const newest = lab.organism.receipts.entries.at(-1);
  assert.deepEqual([newest.action, newest.status], ["PROBE_PEER_SITE", "DENIED"]);

  const asked = engine.onActionConfirm([DIALOGS.authorize_grant_recovery]);
  await (await openedDialog(body)).dispatch("cancel");
  assert.equal(await asked, false);
});

test("The agents reach a partner site only through the lab's gate, also after Always allow", async (t) => {
  openPage(t);
  const { engine, questions } = connectedEngine("always");

  assert.equal(await engine.requestConsent(PARTNER), "allow");
  assert.equal(await engine.requestConsent(PARTNER), "allow");
  assert.equal(questions.length, 1);

  await lab.pullEmergencyHalt("TEST_STOP");
  await assert.rejects(engine.requestConsent(PARTNER), /Emergency HALT latched: TEST_STOP.*Authorize Grant Reset/);

  await lab.authorizeGrantRecovery("End of the lock");
  assert.equal(await engine.requestConsent(PARTNER), "allow");
});

test("A visitor's no to a partner site stays a no", async (t) => {
  openPage(t);
  const { engine } = connectedEngine("decline");
  assert.equal(await engine.requestConsent(PARTNER), "decline");
});
