import { describe, expect, it } from "vitest";
import { BUG_IDS, bugsForBuild, type BugId, type Has } from "./bugs.ts";
import { SAMPLE_BOOKINGS, type CartLine } from "./data.ts";
import {
  addToCart, applyPromo, canAddOne, cartBadge, cartTotals, changeView, checkoutProblems, findItem, priceLine, refundCents, removeLine,
  rentalProblems, searchCatalog, validEmail, validPhone,
} from "./rules.ts";

const clean: Has = () => false;
const only = (...bugs: BugId[]): Has => (bug) => bugs.includes(bug);
const view = { query: "", category: "All", sort: "Name", page: 1 };
const line = (itemId: string, quantity = 1, days = 1): CartLine => ({ itemId, quantity, days, start: "2026-06-10" });
const sam = { name: "Sam Lee", email: "sam@example.com", phone: "(250) 555-0100", address: "" };

describe("builds", () => {
  it("REQ-APP-002: turns every bug on, off, or all but one", () => {
    expect(bugsForBuild("planted").size).toBe(BUG_IDS.length);
    expect(bugsForBuild("clean").size).toBe(0);
    const fixed = bugsForBuild("planted-without:saved-lost");
    expect(fixed.has("saved-lost")).toBe(false);
    expect(fixed.size).toBe(BUG_IDS.length - 1);
    expect([...bugsForBuild("only:past-date")]).toEqual(["past-date"]);
    expect(() => bugsForBuild("only:nope")).toThrow("Unknown bug");
    expect(() => bugsForBuild("nope")).toThrow("Unknown build");
  });
});

describe("the clean shop follows its rules (REQ-APP-005)", () => {
  it("finds items by name or description, whatever the capitals", () => {
    expect(searchCatalog({ ...view, query: "  KAYAK " }, clean).items.map((i) => i.id)).toEqual(["heron-single", "loon-tandem", "osprey-touring"]);
    expect(searchCatalog({ ...view, query: "kayak", category: "Bikes" }, clean).count).toBe(0);
  });

  it("sorts by price as a number and pages 6 at a time", () => {
    const pages = [1, 2, 3].map((page) => searchCatalog({ ...view, sort: "Price: high to low", page }, clean));
    expect(pages.map((p) => p.items.length)).toEqual([6, 6, 2]);
    const prices = pages.flatMap((p) => p.items.map((i) => i.price));
    expect(prices).toEqual([...prices].sort((a, b) => b - a));
    expect(changeView({ ...view, page: 3 }, { category: "Bikes" }, clean)).toEqual({ ...view, category: "Bikes", page: 1 });
  });

  it("checks dates, days and stock at their limits", () => {
    const tent = findItem("cedar-tent");
    const ok = { start: "2026-06-10", days: 14, quantity: 5 };
    expect(rentalProblems(tent, ok, clean)).toEqual([]);
    expect(rentalProblems(tent, { ...ok, start: "2026-06-09" }, clean)).toHaveLength(1);
    expect(rentalProblems(tent, { start: "", days: 15, quantity: 6 }, clean)).toHaveLength(3);
    expect(rentalProblems(tent, { ...ok, days: 0, quantity: 0.5 }, clean)).toHaveLength(2);
  });

  it("gives the weekly discount from 7 days", () => {
    const tent = findItem("cedar-tent");
    expect(priceLine(tent, 6, 1, clean).totalCents).toBe(19_200);
    expect(priceLine(tent, 7, 1, clean).totalCents).toBe(20_160);
  });

  it("merges the same rental and keeps to stock", () => {
    expect(addToCart([line("glide-race")], line("glide-race")).cart).toEqual([line("glide-race", 2)]);
    expect(addToCart([line("glide-race")], line("glide-race", 1, 2)).cart).toHaveLength(2);
    expect(addToCart([line("glide-race", 2)], line("glide-race")).problem).toContain("Only 2 in stock");
    expect(canAddOne(line("glide-race", 2), clean)).toBe(false);
  });

  it("removes the chosen line and counts units", () => {
    const cart = [line("cedar-tent", 2), line("ember-stove", 3)];
    expect(removeLine(cart, 0, clean)).toEqual([cart[1]]);
    expect(cartBadge(cart, clean)).toBe(5);
  });

  it("takes one promo code at a time", () => {
    expect(applyPromo([], " lake10 ", 5000, clean).codes).toEqual(["LAKE10"]);
    expect(applyPromo(["LAKE10"], "FIRST20", 10_000, clean).codes).toEqual(["FIRST20"]);
    expect(applyPromo(["LAKE10"], "LAKE10", 5000, clean)).toMatchObject({ codes: ["LAKE10"], problem: "LAKE10 is already applied." });
    expect(applyPromo([], "FIRST20", 9999, clean).problem).toContain("$100.00");
    expect(applyPromo([], "NOPE", 5000, clean).problem).toBeDefined();
    expect(applyPromo([], " ", 5000, clean).problem).toBeDefined();
  });

  it("charges delivery on the discounted subtotal and taxes it", () => {
    const cart = [line("cedar-tent", 5)];
    expect(cartTotals(cart, [], "delivery", clean)).toEqual({ subtotalCents: 16_000, promoCents: 0, deliveryCents: 0, taxCents: 1920, totalCents: 17_920 });
    expect(cartTotals(cart, ["FIRST20"], "delivery", clean)).toEqual({ subtotalCents: 16_000, promoCents: 2000, deliveryCents: 1500, taxCents: 1860, totalCents: 17_360 });
    expect(cartTotals([line("heron-single")], ["FIRST20"], "pickup", clean).promoCents).toBe(0);
    expect(cartTotals([], ["LAKE10"], "delivery", clean).totalCents).toBe(0);
  });

  it("checks the checkout form", () => {
    expect(checkoutProblems(sam, true, "pickup", clean)).toEqual({});
    expect(Object.keys(checkoutProblems({ name: " ", email: "x", phone: "1", address: "" }, false, "delivery", clean))).toEqual(["name", "email", "phone", "address", "terms"]);
    expect(["a@b.co", "a.b@c.d.ca"].every((e) => validEmail(e, clean))).toBe(true);
    expect(["a@b", "a b@c.ca", "@c.ca", "a@.ca", "a@b..ca"].some((e) => validEmail(e, clean))).toBe(false);
    expect(validPhone("250-555-010")).toBe(false);
    expect(validPhone("250 555 0100 x2")).toBe(false);
  });

  it("refunds in full, by half, or not at all", () => {
    expect(SAMPLE_BOOKINGS.map((b) => refundCents(b, clean))).toEqual([15_680, 5040, null]);
    expect(refundCents({ id: "LR-1", start: "2026-06-20", summary: [], totalCents: 100, refundCents: 100 }, clean)).toBeNull();
    expect(refundCents({ id: "LR-1", start: "2026-06-12", summary: [], totalCents: 100 }, clean)).toBe(100);
  });
});

describe("planted bugs (REQ-APP-002)", () => {
  it("changes only what its own switch controls", () => {
    expect(searchCatalog({ ...view, query: "KAYAK" }, only("search-case")).count).toBe(0);
    expect(priceLine(findItem("cedar-tent"), 7, 1, only("weekly-boundary")).weeklyDiscountCents).toBe(0);
    expect(priceLine(findItem("cedar-tent"), 8, 1, only("weekly-boundary")).weeklyDiscountCents).toBeGreaterThan(0);
    expect(cartTotals([line("cedar-tent")], [], "delivery", only("delivery-untaxed")).taxCents).toBe(384);
    expect(validEmail("a@b", only("email-no-domain"))).toBe(true);
    expect(validEmail("a", only("email-no-domain"))).toBe(false);
  });
});
