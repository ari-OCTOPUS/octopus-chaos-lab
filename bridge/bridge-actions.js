/**
 * bridge/bridge-actions.js — Homeostasis checks shared with any peer Open Agentic Website.
 *
 * Each call loads this module in its own frame or window, so it sees a lab that has just started,
 * not the one that a visitor has open in another tab.
 */
import { App } from "../script.js";

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "get_organism_state",
      description: "Start a fresh OCTOPUS Chaos Lab and read the state of its five homeostasis organs and SHA-256 receipt ledger. It isn't the lab that a visitor has open.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    });
    actions.register({
      name: "verify_receipt_chain",
      description: "Start a fresh OCTOPUS Chaos Lab and verify its agent-receipts/1 WebCrypto SHA-256 receipt hash chain. It isn't the lab that a visitor has open.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.verifyReceiptChain(),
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
      execute: (args) => App.page.probePeerSite(args.url),
    });
  }
}

export const registerActions = BridgeActions.registerActions;
