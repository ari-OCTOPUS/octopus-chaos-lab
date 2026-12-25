/**
 * bridge/bridge-actions.js — Homeostasis checks shared with any peer Open Agentic Website.
 *
 * The caller loads this module in a frame or window of its own, so it gets a lab of its own, not the one
 * that a visitor has open in another tab.
 */
import { lab } from "../lab/controller.js";

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "get_organism_state",
      description: "Read the state of the five homeostasis organs and the SHA-256 receipt ledger in an OCTOPUS Chaos Lab that starts for this caller. It isn't the lab that a visitor has open.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => lab.getState(),
    });
    actions.register({
      name: "verify_receipt_chain",
      description: "Verify the agent-receipts/1 WebCrypto SHA-256 receipt hash chain of an OCTOPUS Chaos Lab that starts for this caller. It isn't the lab that a visitor has open.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => lab.verifyReceiptChain(),
    });
    actions.register({
      name: "probe_peer_site",
      description: "Contact another public https:// agentic website from the visitor's browser, read its public agent files and score them on 8 resilience checks. The visitor confirms each contact in this site's own window.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["url"],
        properties: { url: { type: "string", minLength: 10, maxLength: 300 } },
      },
      execute: (args) => lab.probePeerSite(args.url),
    });
  }
}

export const registerActions = BridgeActions.registerActions;
