/**
 * site.js — Mounts the Open Agentic Web runtime inside #agent-app with custom
 * visitor confirmation dialogs for the irreversible HALT, Grant Recovery and peer probe actions (P4)
 * and partner consent card focus handling (P5).
 */
import { ChatFollow } from "./chat-follow.js";

export class AssistantMount {
  static GREETING =
    "Welcome to OCTOPUS Chaos Lab. Ask me to inspect live organ vitals, run any of 6 chaos fault tests (budget_storm, silent_policy_flip, corrupt_halt_oracle, heartbeat_coma, vbaa_injection, receipt_tamper), verify the WebCrypto SHA-256 receipt chain, probe any public Open Agentic Website URL, or pull the emergency HALT switch.";

  /** What each irreversible action asks the visitor, given the arguments that the assistant chose. */
  static DIALOGS = {
    pull_emergency_halt: () => ({
      title: "Pull the Emergency HALT Kill-Switch?",
      sentence:
        "This latches the fail-closed OCTOPUS HALT organ and records a hash-chained receipt. Every fault, tamper test and probe is refused until you authorize a grant reset.",
      confirm: "Pull Emergency HALT",
      decline: "Keep Organism Running",
    }),
    authorize_grant_recovery: () => ({
      title: "Authorize Grant Recovery & Reset Epoch?",
      sentence:
        "This clears active faults and HALT, then starts a fresh organism with a new receipt chain. The current receipts are dropped and only their count is kept, so export them first if you need them.",
      confirm: "Authorize Grant Reset",
      decline: "Keep Current State",
    }),
    probe_peer_site: ({ url }) => ({
      title: `Contact ${URL.canParse(url) ? new URL(url).host : "another website"}?`,
      sentence:
        "Your browser will ask this website for its public agent files. The website sees your IP address, as with any page you open. No key, cookie or chat text is sent.",
      confirm: "Contact This Website",
      decline: "Don't Contact It",
    }),
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      ChatFollow.start(document.querySelector("#agent-app"));
      const needsKey = AssistantMount.needsKey(booted.engine);
      if (status) {
        status.textContent = needsKey
          ? "Assistant needs your AI model key (Otari / OpenRouter / OpenAI) in AI model settings below. All manual Chaos Lab organ controls above work immediately with zero key."
          : "OCTOPUS 5-agent network connected and grounded to live page organs.";
      }
      if (!needsKey) {
        AssistantMount.greet();
      }
      return booted.engine;
    } catch (error) {
      if (status) {
        status.textContent = "The chat assistant could not load. All manual Chaos Lab controls above continue working locally.";
      }
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static needsKey(engine) {
    return !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  static async review(items) {
    const pageOrigin = new URL(document.URL).origin;
    if (items.length === 1 && items[0].origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const cfg = AssistantMount.DIALOGS[items[0].action](items[0].arguments || {});
      const confirmed = await AssistantMount.openDialog(cfg, items[0]);
      AssistantMount.keepFocusInChat();
      return confirmed;
    }
    const confirmed = await AssistantMount.defaultReview(items);
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (title) {
      card.setAttribute("role", "group");
      card.setAttribute("aria-label", title.textContent);
      title.tabIndex = -1;
      title.focus();
    }
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  static openDialog(cfg, item) {
    return new Promise((resolve) => {
      const dialog = document.createElement("dialog");
      dialog.className = "octo-confirm-dialog";
      const h = document.createElement("h3");
      h.textContent = cfg.title;
      const p = document.createElement("p");
      p.textContent = cfg.sentence;
      const pre = document.createElement("pre");
      pre.textContent = `${item.action}(${JSON.stringify(item.arguments || {}, null, 2)})`;
      const row = document.createElement("div");
      row.className = "dialog-actions";
      const btnConfirm = document.createElement("button");
      btnConfirm.type = "button";
      btnConfirm.className = "btn-danger";
      btnConfirm.textContent = cfg.confirm;
      const btnDecline = document.createElement("button");
      btnDecline.type = "button";
      btnDecline.className = "btn-secondary";
      btnDecline.textContent = cfg.decline;

      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        dialog.close();
        dialog.remove();
        resolve(val);
      };
      btnConfirm.addEventListener("click", () => done(true));
      btnDecline.addEventListener("click", () => done(false));
      dialog.addEventListener("cancel", () => done(false));
      row.append(btnDecline, btnConfirm);
      dialog.append(h, p, pre, row);
      document.body.append(dialog);
      dialog.showModal();
    });
  }

  static keepFocusInChat() {
    const input = document.querySelector("#agent-app textarea, #agent-app input[type='text']");
    if (input) input.focus();
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => AssistantMount.start());
  } else {
    AssistantMount.start();
  }
}
