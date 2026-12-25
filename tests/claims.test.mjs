import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { auditAgenticManifest, OctoOrganism } from "../octo-homeostasis.js";
import { registerActions as registerSiteActions } from "../site-actions.js";
import { registerActions as registerBridgeActions } from "../bridge/bridge-actions.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const PUBLIC_TEXTS = [
  "README.md",
  "index.html",
  "agent-manifest.json",
  "octopus_chaos_lab.network.json",
  "site.js",
  "site-actions.js",
  "script.js",
  "bridge/bridge-actions.js",
  "octo-homeostasis.js",
];

/** Words that stood on the site although the code or a source didn't support them, and why they went. */
const UNSUPPORTED = [
  [/battle-tested/i, "nothing here has a production record"],
  [/\bCSA\b/, "no CSA source for the 60% figure was found"],
  [/schema-compatible/i, "the Python project's verifier rejects this chain"],
  [/matching Python/i, "Python escapes non-ASCII text, this code doesn't"],
  [/protects visitor keys/i, "VBAA sees only the simulated message of CHAOS-5"],
  [/signed grant/i, "nothing here signs anything"],
  [/immutable/i, "a receipt can be edited, and the chain shows it"],
  [/1[- ]byte/i, "the tamper test adds a whole field"],
  [/time-travel/i, "a snapshot can't be restored"],
  [/EU AI Act/i, "no agent or tool writes such a summary"],
  [/always ask your confirmation/i, "the buttons on the page act at once"],
];
for (const path of PUBLIC_TEXTS) {
  test(`${path} makes no claim that was found unsupported`, () => {
    const text = read(path);
    for (const [words, why] of UNSUPPORTED) assert.doesNotMatch(text, words, why);
  });
}

test("The 60% figure always comes with its source", () => {
  for (const path of PUBLIC_TEXTS) {
    const text = read(path);
    if (text.includes("60%")) assert.match(text, /https:\/\/www\.kiteworks\.com\/\S+2026/, path);
  }
});

/** The first JavaScript example in each text, ready to run from a data: URL. */
const EXAMPLES = {
  "README.md": read("README.md").match(/```js\n(.*?)```/s)[1],
  "index.html": read("index.html").match(/<pre class="code-box">(import .*?)<\/pre>/s)[1].replaceAll("=&gt;", "=>"),
};
for (const [path, example] of Object.entries(EXAMPLES)) {
  test(`The example in ${path} runs, and a HALT stops its order`, async () => {
    const root = new URL("../", import.meta.url).href;
    const code = `let orders = 0; const sendOrder = () => { orders += 1; return { ok: true }; };
      ${example.replaceAll('"./', `"${root}`)}
      octo.halt.pull("TEST_STOP");
      const refused = await gate.guard("SEND_ORDER", sendOrder);
      export { orders, refused };`;
    const { orders, refused } = await import(`data:text/javascript,${encodeURIComponent(code)}`);
    assert.equal(orders, 1);
    assert.equal(refused.status, "DENIED");
  });
}

function toolNames(register) {
  const names = [];
  register({ register: ({ name }) => names.push(name) });
  return names;
}

test("The agents' tools are the same in the code, the manifest and the network", () => {
  const network = JSON.parse(read("octopus_chaos_lab.network.json"));
  const inCode = toolNames(registerSiteActions).sort();
  assert.deepEqual([...JSON.parse(read("agent-manifest.json")).actions.agentTools].sort(), inCode);
  assert.deepEqual(network.tools.filter((tool) => tool.toolbox).map((tool) => tool.toolbox.replace("website_", "")).sort(), inCode);
  assert.deepEqual([...JSON.parse(read("bridge/agent-manifest.json")).actions.agentTools].sort(), toolNames(registerBridgeActions).sort());
});

test("The numbers in the texts are the numbers in the code", async () => {
  const page = read("index.html");
  const readme = read("README.md");
  const agents = JSON.parse(read("octopus_chaos_lab.network.json")).tools.filter((tool) => tool.instructions);
  const organs = page.match(/class="organ-card/g);
  const faults = [...page.matchAll(/data-chaos="(\w+)"/g)].map((match) => match[1]);
  const checks = auditAgenticManifest("https://lab.example/", {}, {}).checks;
  const { metabolism } = await new OctoOrganism().getState();

  assert.equal(agents.length, 5);
  assert.equal(organs.length, 5);
  assert.equal(faults.length, 6);
  assert.equal(checks.length, 8);
  assert.equal(metabolism.burstSafetyFactor, 2.6);
  for (const text of [page, readme]) {
    assert.match(text, /\b5[- ]agent/i);
    assert.match(text, /\bfive\b[^.]*organs/i);
    assert.match(text, /\b6\b[^.]*(faults|scenarios)/i);
    assert.match(text, /\b8[- ]point/i);
    assert.match(text, /2\.6×/);
  }
});
