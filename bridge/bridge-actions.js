/**
 * bridge/bridge-actions.js — Public read-only homeostasis checks shared with any peer Open Agentic Website.
 */
import { App } from "../script.js";

class BridgeActions {
  static registerActions(actions) {
    actions.register({
      name: "get_organism_state",
      description: "Read-only snapshot of OCTOPUS Chaos Lab's five biological homeostasis organs and SHA-256 receipt ledger.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    });
    actions.register({
      name: "verify_receipt_chain",
      description: "Read-only verification of the OCTOPUS agent-receipts/1 WebCrypto SHA-256 receipt hash chain.",
      effect: "read",
      availability: "bridge",
      callerOrigins: ["*"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.verifyReceiptChain(),
    });
    actions.register({
      name: "probe_peer_site",
      description: "Read-only 8-point Open Agentic Web homeostasis resilience audit of any public https:// agentic site.",
      effect: "read",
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
