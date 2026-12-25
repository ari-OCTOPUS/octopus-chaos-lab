/**
 * lab/peer-probe.js: reads the two public files of another Open Agentic Website and scores them.
 *
 * Whatever a peer publishes is untrusted, and the page's agents read the result. So the result holds the
 * address that was asked for, words from this repository and yes-or-no answers, but no text from the peer.
 */
import { auditAgenticManifest } from "../octo-homeostasis.js";

// Sends no cookie and not where the request comes from. A redirect is a new destination, which the visitor
// hasn't agreed to.
const REQUEST = { mode: "cors", credentials: "omit", redirect: "error", cache: "no-store", referrerPolicy: "no-referrer" };

const LOCAL_NAME = /(^|\.)(localhost|local|internal|lan|home\.arpa)$/;
const IP_ADDRESS = /^\[|^\d+\.\d+\.\d+\.\d+$/;

const NETWORK_FILE_CHECKS = new Set(["H5_MULTI_AGENT", "H6_REFUSAL_BOUNDARIES", "H7_NO_INLINE_SECRETS"]);

/** Returns `{ url }` of the site's manifest, or `{ reason }` when this page won't contact the address. */
export function findManifest(address) {
  const site = parseUrl(String(address).trim());
  if (!site) return { reason: "That isn't a web address. Give the full https:// address of an Open Agentic Website." };
  if (site.protocol !== "https:") return { reason: "Only https:// addresses can be probed." };
  if (site.username || site.password) return { reason: "An address that holds a user name or password can't be probed." };
  const host = site.hostname.replace(/\.$/, "");
  if (!host.includes(".") || LOCAL_NAME.test(host) || IP_ADDRESS.test(host)) {
    return { reason: "Only sites with a public name can be probed, not an IP address, this device or a private network." };
  }
  return { url: new URL("agent-manifest.json", site) };
}

/** Reads the manifest and the network file it names, and scores both. */
export async function probePeer(manifestUrl, signal) {
  const target = { host: manifestUrl.host, manifestUrl: manifestUrl.href };
  const manifest = await readJson(manifestUrl, signal);
  if (manifest.reason) return { ok: false, ...target, reason: manifest.reason };
  const networkUrl = findNetworkFile(manifest.content, manifestUrl);
  const network = networkUrl ? await readJson(networkUrl, signal) : { reason: "none on the site itself" };
  return { ok: true, ...target, ...score(manifestUrl, manifest.content, network) };
}

/** The first network's file, if it lies on the site that the visitor agreed to contact. */
function findNetworkFile(manifest, manifestUrl) {
  const hocon = manifest?.networks?.[0]?.hocon;
  const url = typeof hocon === "string" ? parseUrl(hocon, manifestUrl) : null;
  return url?.origin === manifestUrl.origin ? url : null;
}

/** Returns null for a text that isn't a URL. Safari 16 has neither URL.parse nor URL.canParse. */
function parseUrl(text, base) {
  try {
    return new URL(text, base);
  } catch {
    return null;
  }
}

/** Returns `{ content }`, or `{ reason }` in this file's own words. */
async function readJson(url, signal) {
  let response;
  try {
    response = await fetch(url, { ...REQUEST, signal });
  } catch {
    return { reason: "The browser couldn't read the file. The site may be down, may redirect, or may not share the file with other sites." };
  }
  if (!response.ok) return { reason: `The site answered HTTP ${response.status}.` };
  try {
    return { content: await response.json() };
  } catch {
    return { reason: "The file isn't valid JSON." };
  }
}

/** Without the network file, three checks have nothing to look at, so the site gets no score. */
function score(manifestUrl, manifest, network) {
  const audit = auditAgenticManifest(manifestUrl.href, manifest, network.content);
  const complete = !network.reason;
  return {
    networkFile: complete ? "READ" : "NOT_READ",
    resilienceScore: complete ? audit.resilienceScore : null,
    grade: complete ? audit.grade : "INCOMPLETE",
    checks: audit.checks.map(({ id, label, passed }) => ({
      id,
      label,
      passed: complete || !NETWORK_FILE_CHECKS.has(id) ? passed : null,
    })),
  };
}
