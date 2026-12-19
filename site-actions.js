/**
 * site-actions.js — Registers OCTOPUS Chaos Lab's 7 grounded actions with the Open Agentic Web runtime.
 *
 * Includes 3 read actions, 2 write chaos-injection actions, and 2 irreversible operator-gated
 * safety actions (`pull_emergency_halt`, `authorize_grant_recovery`) that always trigger
 * visitor confirmation before running (Conformance P3 + P4).
 */
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getOrganismStateAction());
    actions.register(SiteActions.injectChaosFaultAction());
    actions.register(SiteActions.verifyReceiptChainAction());
    actions.register(SiteActions.simulateReceiptTamperAction());
    actions.register(SiteActions.probePeerSiteAction());
    actions.register(SiteActions.pullEmergencyHaltAction());
    actions.register(SiteActions.authorizeGrantRecoveryAction());
  }

  static getOrganismStateAction() {
    return {
      name: "get_organism_state",
      description: "Read live vitals of all five OCTOPUS organs: Heart (ALIVE/DORMANT/COMA), Metabolism (token reserve, 2.6x burst guard, refusals), Halt/Silent-Flip sensor, VBAA Firewall block count, WebCrypto SHA-256 receipt chain status, and recent timeline snapshots.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getState(),
    };
  }

  static injectChaosFaultAction() {
    return {
      name: "inject_chaos_fault",
      description: "Run one of the six controlled chaos engineering experiments against the live browser organism to test fail-closed defenses: budget_storm, silent_policy_flip, corrupt_halt_oracle, heartbeat_coma, vbaa_injection, or receipt_tamper.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["scenario"],
        properties: {
          scenario: {
            type: "string",
            enum: [
              "budget_storm",
              "silent_policy_flip",
              "corrupt_halt_oracle",
              "heartbeat_coma",
              "vbaa_injection",
              "receipt_tamper",
            ],
            description: "The chaos fault scenario identifier.",
          },
          payload: {
            type: "string",
            maxLength: 400,
            description: "Optional custom prompt-injection text for the vbaa_injection scenario.",
          },
        },
      },
      execute: (args) => App.page.injectChaos(args.scenario, args.payload || ""),
    };
  }

  static verifyReceiptChainAction() {
    return {
      name: "verify_receipt_chain",
      description: "Replay every receipt in the browser WebCrypto SHA-256 agent-receipts/1 hash chain from genesis and return valid/invalid status, total count, head hash, and any tampered sequence number.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.verifyReceiptChain(),
    };
  }

  static simulateReceiptTamperAction() {
    return {
      name: "simulate_receipt_tamper",
      description: "Deliberately mutate one field in an earlier receipt inside the in-memory ledger to demonstrate instant SHA-256 chain tamper detection.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          seq: {
            type: "integer",
            minimum: 1,
            maximum: 1000,
            description: "Optional 1-based receipt sequence number to tamper with (defaults to 1).",
          },
        },
      },
      execute: (args) => App.page.simulateTamper(args?.seq || 1),
    };
  }

  static probePeerSiteAction() {
    return {
      name: "probe_peer_site",
      description: "Fetch a public HTTPS Open Agentic Website's agent-manifest.json and network JSON via browser CORS and score its 8-point homeostasis resilience (closed peer_policy, BYOK isolation, grounded tools, refusal boundaries, no leaked keys, bridge).",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["url"],
        properties: {
          url: {
            type: "string",
            minLength: 10,
            maxLength: 300,
            description: "Full public https:// URL of the Open Agentic Website to audit.",
          },
        },
      },
      execute: (args) => App.page.probePeerSite(args.url),
    };
  }

  static pullEmergencyHaltAction() {
    return {
      name: "pull_emergency_halt",
      description: "Irreversible operator kill-switch: latches the fail-closed HALT organ so all autonomous actions refuse until an explicit grant recovery is confirmed by the visitor.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["reason"],
        properties: {
          reason: {
            type: "string",
            minLength: 3,
            maxLength: 180,
            description: "Operator reason recorded in the immutable SHA-256 HALT receipt.",
          },
        },
      },
      execute: (args) => App.page.pullEmergencyHalt(args.reason),
    };
  }

  static authorizeGrantRecoveryAction() {
    return {
      name: "authorize_grant_recovery",
      description: "Irreversible operator grant: clears a latched HALT or chaos-corrupted state, archives the previous receipt count, and boots a clean organism epoch with a signed grant receipt.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["operator_note"],
        properties: {
          operator_note: {
            type: "string",
            minLength: 3,
            maxLength: 180,
            description: "Audit note confirming why recovery is authorized.",
          },
        },
      },
      execute: (args) => App.page.authorizeGrantRecovery(args.operator_note),
    };
  }
}

export const registerActions = SiteActions.registerActions;
