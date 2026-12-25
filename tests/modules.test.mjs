import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";

const ROOT = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), "utf8");
const filesIn = (folder) => readdirSync(new URL(folder, ROOT), { recursive: true })
  .map((name) => `${folder}${name.replaceAll("\\", "/")}`)
  .filter((path) => statSync(new URL(path, ROOT)).isFile());

test("runtime/ is the contest's reference copy, byte for byte", () => {
  const locked = Object.fromEntries(read("runtime.sha256").trim().split("\n").map((line) => line.split("  ").reverse()));
  assert.deepEqual(filesIn("runtime/").sort(), Object.keys(locked).sort());
  for (const [path, sha256] of Object.entries(locked)) {
    assert.equal(createHash("sha256").update(readFileSync(new URL(path, ROOT))).digest("hex"), sha256, path);
  }
});

test("Every Node that satellite.json names reads the .js files as modules", () => {
  // Without this, Node before 20.19 and 22.7 takes them for CommonJS and the tests can't load them.
  assert.equal(JSON.parse(read("package.json")).type, "module");
});

test("The lab's modules work without a page", () => {
  for (const path of [...filesIn("lab/"), "octo-homeostasis.js"]) {
    assert.doesNotMatch(read(path), /\b(document|window|localStorage)\.\w/, path);
  }
});

test("The agents' actions and the bridge use the lab, not the page's script", () => {
  for (const path of ["site-actions.js", "bridge/bridge-actions.js"]) {
    assert.doesNotMatch(read(path), /script\.js/, path);
  }
});
