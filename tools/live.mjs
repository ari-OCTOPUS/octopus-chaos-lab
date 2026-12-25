/**
 * tools/live.mjs: says whether a live site serves the files of the commit that is checked out here.
 *
 *   node tools/live.mjs <address of the site>
 *
 * It only reads. It prints one line of JSON and ends with 0 when every file is the same, 1 when a file differs
 * or is missing, and 2 when nothing differs but some files couldn't be read, or when the check couldn't start,
 * for example without git. It can't see files that exist only on the live site.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

const EXIT_CODES = { same: 0, different: 1, unreadable: 2 };

const git = (...args) => execFileSync("git", args, { encoding: "utf8" });

/** The commit's files as `[path, blob id]`, without the dotfiles, which are settings and not part of the site. */
function committedFiles() {
  const rows = git("ls-tree", "-r", "-z", "--full-tree", "HEAD").split("\0").filter(Boolean);
  return rows.map((row) => {
    const [about, path] = row.split("\t");
    return [path, about.split(" ")[2]];
  }).filter(([path]) => !path.startsWith("."));
}

/** The id that git gives a file with these bytes. */
function blobId(bytes) {
  return createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
}

async function compare(site, path, id) {
  try {
    const response = await fetch(new URL(path.split("/").map(encodeURIComponent).join("/"), site), { redirect: "error" });
    if (response.status === 404) return "different";
    if (!response.ok) return "unreadable";
    return blobId(Buffer.from(await response.arrayBuffer())) === id ? "same" : "different";
  } catch {
    return "unreadable";
  }
}

async function checkSite(address) {
  const site = new URL(address);
  if (!site.pathname.endsWith("/")) site.pathname += "/";
  const files = committedFiles();
  const answers = await Promise.all(files.map(([path, id]) => compare(site, path, id)));
  const filesThatAre = (answer) => files.filter((_, index) => answers[index] === answer).map(([path]) => path);
  return {
    live: ["different", "unreadable", "same"].find((answer) => answers.includes(answer)),
    url: site.href,
    commit: git("rev-parse", "HEAD").trim(),
    files: files.length,
    different: filesThatAre("different"),
    unreadable: filesThatAre("unreadable"),
  };
}

const report = await checkSite(process.argv[2]).catch((error) => ({ live: "unreadable", reason: error.message }));
console.log(JSON.stringify(report));
process.exitCode = EXIT_CODES[report.live];
