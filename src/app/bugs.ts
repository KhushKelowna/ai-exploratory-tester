/**
 * The switches for the planted bugs. The app asks `has("…")` wherever a bug can live, so any mix of
 * bugs can be turned on and the clean build is the same code with every switch off (REQ-APP-002).
 * What each bug does, and how it is proved, is in answer-key/bugs.yaml.
 */
export const BUG_IDS = [
  "search-case",
  "count-ignores-filter",
  "price-sort-text",
  "filter-keeps-page",
  "item-page-crash",
  "past-date",
  "weekly-boundary",
  "badge-counts-lines",
  "cart-over-stock",
  "remove-wrong-line",
  "promo-stacks",
  "promo-unlabelled",
  "free-delivery-before-discount",
  "delivery-untaxed",
  "email-no-domain",
  "address-optional",
  "cart-not-cleared",
  "late-refund-full",
  "keep-cancels",
  "saved-lost",
] as const;

export type BugId = (typeof BUG_IDS)[number];
export type Has = (bug: BugId) => boolean;

/** Reads a build name: "planted", "clean", "planted-without:<bug>" or "only:<bug>". */
export function bugsForBuild(build: string): ReadonlySet<BugId> {
  const known = (name: string): BugId => {
    const found = BUG_IDS.find((id) => id === name);
    if (!found) throw new Error(`Unknown bug "${name}"`);
    return found;
  };
  if (build === "planted") return new Set(BUG_IDS);
  if (build === "clean") return new Set();
  if (build.startsWith("planted-without:")) {
    const fixed = known(build.slice("planted-without:".length));
    return new Set(BUG_IDS.filter((id) => id !== fixed));
  }
  if (build.startsWith("only:")) return new Set([known(build.slice("only:".length))]);
  throw new Error(`Unknown build "${build}"`);
}
