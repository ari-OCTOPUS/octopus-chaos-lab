import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const TOOL = fileURLToPath(new URL("../tools/live.mjs", import.meta.url));
const FILES = { "index.html": "<h1>Hi</h1>\n", "lab/part one.js": "export {};\n", ".gitignore": "x\n" };

/** A folder with one commit that holds FILES. */
function repository(t) {
  const folder = mkdtempSync(join(tmpdir(), "live-test-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  mkdirSync(join(folder, "lab"));
  for (const [path, text] of Object.entries(FILES)) writeFileSync(join(folder, path), text);
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...args], { cwd: folder, encoding: "utf8" });
  git("init", "--quiet");
  git("add", ".");
  git("commit", "--quiet", "--message", "one");
  return { folder, commit: git("rev-parse", "HEAD").trim() };
}

/** Serves the given files under /site/ and answers 404 to the rest, or `status` to everything. */
async function site(t, files, status) {
  const server = http.createServer((request, response) => {
    const text = files[decodeURIComponent(new URL(request.url, "http://localhost").pathname).replace("/site/", "")];
    response.writeHead(status ?? (text === undefined ? 404 : 200)).end(text);
  });
  await new Promise((resolve) => { server.listen(0, "127.0.0.1", resolve); });
  t.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}/site/`;
}

function run(folder, url) {
  return new Promise((resolve) => {
    let printed = "";
    const child = spawn(process.execPath, [TOOL, url], { cwd: folder });
    child.stdout.on("data", (data) => { printed += data; });
    child.on("close", (code) => resolve({ code, report: JSON.parse(printed) }));
  });
}

test("A live site with the commit's files is the same", async (t) => {
  const { folder, commit } = repository(t);
  const url = await site(t, FILES);
  assert.deepEqual(await run(folder, url), { code: 0, report: { live: "same", url, commit, files: 2, different: [], unreadable: [] } });
});

test("What is compared is the commit, not an edit that isn't committed", async (t) => {
  const { folder } = repository(t);
  writeFileSync(join(folder, "index.html"), "edited");
  assert.equal((await run(folder, await site(t, FILES))).code, 0);
});

test("A changed or missing file on the live site is named", async (t) => {
  const { folder } = repository(t);
  const changed = await run(folder, await site(t, { ...FILES, "index.html": "<h1>Old</h1>\n" }));
  assert.deepEqual([changed.code, changed.report.live, changed.report.different], [1, "different", ["index.html"]]);

  const missing = await run(folder, await site(t, { "index.html": FILES["index.html"] }));
  assert.deepEqual([missing.code, missing.report.different], [1, ["lab/part one.js"]]);
});

test("A site that can't be read is not called different", async (t) => {
  const { folder } = repository(t);
  const { code, report } = await run(folder, await site(t, FILES, 503));
  assert.deepEqual([code, report.live, report.different, report.unreadable.length], [2, "unreadable", [], 2]);
});

test("satellite.json gives commands and hosts that match the repository", () => {
  const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
  const { check, status, hosts } = read("satellite.json");
  const { llm_router: router, allowed_peers: peers } = read("agent-manifest.json");

  assert.deepEqual(check, ["node", "--test"]);
  assert.ok(existsSync(new URL(`../${status[1]}`, import.meta.url)));
  assert.deepEqual([...hosts].sort(), [status[2], router.base_url, ...peers].map((url) => new URL(url).host).sort());
});
