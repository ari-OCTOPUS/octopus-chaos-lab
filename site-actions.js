/**
 * site-actions.js — Registers OCTOPUS Chaos Lab's 7 grounded actions with the Open Agentic Web runtime.
 *
 * Includes 2 read actions, 2 write chaos-injection actions, and 3 irreversible actions
 * (`probe_peer_site`, `pull_emergency_halt`, `authorize_grant_recovery`), which the runtime
 * runs only after the visitor confirms them (Conformance P3 + P4).
 */
import { lab } from "./lab/controller.js";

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
      description: "Read live vitals of all five OCTOPUS organs: Heart (ALIVE/DORMANT/COMA), Metabolism (simulated token reserve, 2.6x burst guard, refusals; it doesn't count the assistant's own tokens), Halt/Silent-Flip sensor, VBAA Firewall block count, WebCrypto SHA-256 receipt chain status, and recent timeline snapshots.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => lab.getState(),
    };
  }

  static injectChaosFaultAction() {
    return {
      name: "inject_chaos_fault",
      description: "Run one of the six controlled chaos engineering experiments against the live browser organism to test fail-closed defenses: budget_storm, silent_policy_flip, corrupt_halt_oracle, heartbeat_coma, vbaa_injection, or receipt_tamper. silent_policy_flip, corrupt_halt_oracle and heartbeat_coma lock the lab: later faults, probes and partner calls are refused until the visitor authorizes a grant reset.",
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
      execute: (args) => lab.injectChaos(args.scenario, args.payload || ""),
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
      execute: () => lab.verifyReceiptChain(),
    };
  }

  static simulateReceiptTamperAction() {
    return {
      name: "simulate_receipt_tamper",
      description: "Deliberately add a field to receipt #1 inside the in-memory ledger to demonstrate that a SHA-256 replay of the chain exposes the edit.",
      effect: "write",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => lab.simulateTamper(),
    };
  }

  static probePeerSiteAction() {
    return {
      name: "probe_peer_site",
      description: "Contact another public https:// Open Agentic Website from the visitor's browser, read its agent-manifest.json and network JSON, and score them on 8 resilience checks (closed peer_policy, BYOK isolation, grounded tools, refusal boundaries, no API keys in the network JSON, bridge). The visitor confirms each contact first.",
      effect: "irreversible",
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
      execute: (args) => lab.probePeerSite(args.url),
    };
  }

  static pullEmergencyHaltAction() {
    return {
      name: "pull_emergency_halt",
      description: "Irreversible operator kill-switch: latches the fail-closed HALT organ, so that this page refuses every fault, tamper test, probe and partner call until the visitor confirms a grant recovery or reloads the page. A probe that is under way is stopped. Reading state still works.",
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
            description: "Operator reason recorded in the HALT receipt.",
          },
        },
      },
      execute: (args) => lab.pullEmergencyHalt(args.reason),
    };
  }

  static authorizeGrantRecoveryAction() {
    return {
      name: "authorize_grant_recovery",
      description: "Irreversible operator grant: clears a latched HALT and chaos-corrupted state, restarts the heart and the token budget, drops the current receipts and keeps only their count, and starts a new receipt chain whose first receipt is the grant.",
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
      execute: (args) => lab.authorizeGrantRecovery(args.operator_note),
    };
  }
}

export const registerActions = SiteActions.registerActions;
