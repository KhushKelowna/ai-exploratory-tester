/**
 * The explorer's brief (REQ-EXP-001). It is the same for every build and says nothing about planted
 * bugs, how many there may be, or where they are.
 */
import { HELP } from "../app/help.ts";
import { MAX_CALLS } from "./explorer-tools.ts";

export const CHARTERS = [
  { id: "finding", title: "Finding gear", mission: "Explore how people find gear: search, categories, sorting, paging and the item pages." },
  { id: "cart", title: "Renting and the cart", mission: "Explore renting an item and the cart: dates, lengths, quantities, promo codes, delivery and every amount shown." },
  { id: "booking", title: "Checkout and booking", mission: "Explore checkout and placing a booking, from a filled cart to the finished booking." },
  { id: "account", title: "Cancelling and your things", mission: "Explore bookings and cancelling, saved items, the profile, and what is kept after a reload." },
] as const;
export type Charter = (typeof CHARTERS)[number];

/** Goes up when the brief or the tools change, and is recorded with each round (REQ-EXP-007). */
export const BRIEF = 2;

export const SYSTEM_PROMPT = `You are an experienced exploratory tester. You test a web app through a browser and file the bugs you find.

How you work:
- Compare what the app does with the shop's rules, which you are given. Work out amounts yourself instead of trusting them.
- Try each rule at its limits as well as in the middle, try what a careless user would do, and check that a change in one place shows up in the others.
- Think of one test at a time and put its steps in one use_app call.
- The app may have many bugs or none. File a bug only when the app breaks one of the rules, or plainly doesn't do what a control says. Don't file ideas, wording or missing features.
- Before you file, start over and repeat the shortest steps that show the bug, so you know it is real. File it once, while the page shows it.
- You can use the app ${MAX_CALLS} times. Finding a few bugs is no reason to stop: go on until you have tried every rule that touches your mission, or run out. Then answer with a summary of at most 80 words: what you tested, and what you didn't get to.`;

export function charterPrompt(charter: Charter): string {
  const rules = HELP.map((s) => `${s.title}\n${s.rules.map((r) => `- ${r}`).join("\n")}`).join("\n\n");
  return `The app is Lakeside Rentals, a shop that rents out outdoor gear. Its calendar is fixed: today is always 2026-06-10.

The shop's rules:

${rules}

Your mission: ${charter.mission} File bugs you notice elsewhere too, but spend your time on the mission.

The app is open on its front page, "#/". Begin.`;
}
