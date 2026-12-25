/**
 * lab/describe.js: turns the lab's results into the text that the page shows.
 */
const MARKS = new Map([[true, "PASS"], [false, "FAIL"], [null, "NOT CHECKED"]]);

/** The banner line for a chaos test that ran or was refused. */
export function describeOutcome(result) {
  return result.ok ? `[${result.defenseOutcome}] ${result.summary}` : `[${result.status || "FAILED"}] ${describeReason(result)}`;
}

/** The report on another website, or the reason there is none. */
export function describeProbe(result) {
  if (!result.ok) return `No report${result.manifestUrl ? ` on ${result.manifestUrl}` : ""}: ${describeReason(result)}`;
  const summary = result.networkFile === "READ"
    ? `${result.host}: ${result.resilienceScore}/100 [${result.grade}]`
    : `${result.host}: no score [${result.grade}], because its network file was not read`;
  return [summary, ...result.checks.map(({ id, label, passed }) => `  [${MARKS.get(passed)}] ${id}: ${label}`)].join("\n");
}

/** Why something was refused, and how to go on. */
export function describeReason({ reason, nextStep }) {
  return nextStep ? `${reason} · ${nextStep}` : reason;
}
