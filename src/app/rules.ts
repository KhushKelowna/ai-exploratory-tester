/** The shop's rules as pure functions. Each planted bug that is about logic lives here, behind its switch. */
import type { Has } from "./bugs.ts";
import { ITEMS, TODAY, type Booking, type CartLine, type Item } from "./data.ts";

export const PAGE_SIZE = 6;
export const SORTS = ["Name", "Price: low to high", "Price: high to low"] as const;

export interface CatalogView {
  query: string;
  category: string;
  sort: string;
  page: number;
}

export interface CatalogPage {
  items: Item[];
  count: number;
  page: number;
  pages: number;
}

export function searchCatalog(view: CatalogView, has: Has): CatalogPage {
  const query = view.query.trim();
  const matches = ITEMS.filter((item) => {
    if (view.category !== "All" && item.category !== view.category) return false;
    const text = `${item.name} ${item.about}`;
    return has("search-case") ? text.includes(query) : text.toLowerCase().includes(query.toLowerCase());
  });
  const byPrice = (a: Item, b: Item) =>
    has("price-sort-text") ? String(a.price).localeCompare(String(b.price)) : a.price - b.price;
  const sorted = matches.sort((a, b) => {
    if (view.sort === "Price: low to high") return byPrice(a, b) || a.name.localeCompare(b.name);
    if (view.sort === "Price: high to low") return byPrice(b, a) || a.name.localeCompare(b.name);
    return a.name.localeCompare(b.name);
  });
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  return {
    items: sorted.slice((view.page - 1) * PAGE_SIZE, view.page * PAGE_SIZE),
    count: has("count-ignores-filter") && view.category !== "All" ? ITEMS.length : sorted.length,
    page: view.page,
    pages,
  };
}

/** Applies a new search, category or sort. */
export function changeView(view: CatalogView, change: Partial<Omit<CatalogView, "page">>, has: Has): CatalogView {
  return { ...view, ...change, page: has("filter-keeps-page") ? view.page : 1 };
}

export function daysFromToday(date: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${TODAY}T00:00:00Z`)) / 86_400_000);
}

const isDate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`));

export function rentalProblems(item: Item, input: { start: string; days: number; quantity: number }, has: Has): string[] {
  const problems: string[] = [];
  if (!isDate(input.start)) problems.push("Choose a start date.");
  else if (daysFromToday(input.start) < 0 && !has("past-date")) problems.push("The start date can't be in the past.");
  if (!Number.isInteger(input.days) || input.days < 1 || input.days > 14) problems.push("Rent for 1 to 14 days.");
  if (!Number.isInteger(input.quantity) || input.quantity < 1) problems.push("Rent at least 1 unit.");
  else if (input.quantity > item.stock) problems.push(`Only ${item.stock} in stock.`);
  return problems;
}

export interface LinePrice {
  fullCents: number;
  weeklyDiscountCents: number;
  totalCents: number;
}

export function priceLine(item: Item, days: number, quantity: number, has: Has): LinePrice {
  const fullCents = item.price * 100 * days * quantity;
  const weekly = has("weekly-boundary") ? days > 7 : days >= 7;
  const weeklyDiscountCents = weekly ? Math.round(fullCents / 10) : 0;
  return { fullCents, weeklyDiscountCents, totalCents: fullCents - weeklyDiscountCents };
}

export function findItem(id: string): Item {
  const item = ITEMS.find((i) => i.id === id);
  if (!item) throw new Error(`No item ${id}`);
  return item;
}

const sameLine = (a: CartLine, b: CartLine) => a.itemId === b.itemId && a.start === b.start && a.days === b.days;

export function addToCart(cart: readonly CartLine[], line: CartLine): { cart: CartLine[]; problem?: string } {
  const existing = cart.find((l) => sameLine(l, line));
  if (!existing) return { cart: [...cart, line] };
  const { stock } = findItem(line.itemId);
  const quantity = existing.quantity + line.quantity;
  if (quantity > stock) return { cart: [...cart], problem: `Only ${stock} in stock, and ${existing.quantity} already in your cart.` };
  return { cart: cart.map((l) => (l === existing ? { ...l, quantity } : l)) };
}

export function canAddOne(line: CartLine, has: Has): boolean {
  return has("cart-over-stock") || line.quantity < findItem(line.itemId).stock;
}

export function removeLine(cart: readonly CartLine[], index: number, has: Has): CartLine[] {
  const target = has("remove-wrong-line") ? cart.length - 1 : index;
  return cart.filter((_, i) => i !== target);
}

export function cartBadge(cart: readonly CartLine[], has: Has): number {
  return has("badge-counts-lines") ? cart.length : cart.reduce((sum, l) => sum + l.quantity, 0);
}

export const PROMOS = ["LAKE10", "FIRST20"] as const;
export const FIRST20_MINIMUM = 10_000;

/** Adds a promo code. `codes` holds one entry unless the stacking bug is on. */
export function applyPromo(codes: readonly string[], typed: string, subtotalCents: number, has: Has): { codes: string[]; problem?: string } {
  const code = typed.trim().toUpperCase();
  const keep = [...codes];
  if (code === "") return { codes: keep, problem: "Enter a promo code." };
  if (!PROMOS.some((p) => p === code)) return { codes: keep, problem: `${code} isn't a promo code we know.` };
  if (code === "FIRST20" && subtotalCents < FIRST20_MINIMUM) return { codes: keep, problem: "FIRST20 needs a subtotal of $100.00 or more." };
  if (codes.includes(code)) return has("promo-stacks") ? { codes: [...codes, code] } : { codes: keep, problem: `${code} is already applied.` };
  return { codes: [code] };
}

export type Delivery = "pickup" | "delivery";

export interface CartTotals {
  subtotalCents: number;
  promoCents: number;
  deliveryCents: number;
  taxCents: number;
  totalCents: number;
}

export function cartTotals(cart: readonly CartLine[], codes: readonly string[], delivery: Delivery, has: Has): CartTotals {
  const subtotalCents = cart.reduce((sum, l) => sum + priceLine(findItem(l.itemId), l.days, l.quantity, has).totalCents, 0);
  const wanted = codes.reduce((sum, code) => {
    if (code === "LAKE10") return sum + Math.round(subtotalCents / 10);
    return subtotalCents >= FIRST20_MINIMUM ? sum + 2000 : sum;
  }, 0);
  const promoCents = Math.min(wanted, subtotalCents);
  const afterPromo = subtotalCents - promoCents;
  const freeOver = has("free-delivery-before-discount") ? subtotalCents : afterPromo;
  const deliveryCents = delivery === "pickup" || cart.length === 0 || freeOver >= 15_000 ? 0 : 1500;
  const taxCents = Math.round((afterPromo + (has("delivery-untaxed") ? 0 : deliveryCents)) * 0.12);
  return { subtotalCents, promoCents, deliveryCents, taxCents, totalCents: afterPromo + deliveryCents + taxCents };
}

export interface Contact {
  name: string;
  email: string;
  phone: string;
  address: string;
}

export function validEmail(email: string, has: Has): boolean {
  return has("email-no-domain") ? /^[^\s@]+@[^\s@]+$/.test(email) : /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email);
}

/** 10 digits, with spaces, dots, dashes and brackets allowed between them. */
export function validPhone(phone: string): boolean {
  return /^[\d\s().-]+$/.test(phone) && phone.replace(/\D/g, "").length === 10;
}

export type FieldProblems = Partial<Record<keyof Contact | "terms", string>>;

export function checkoutProblems(contact: Contact, terms: boolean, delivery: Delivery, has: Has): FieldProblems {
  const problems: FieldProblems = {};
  if (contact.name.trim() === "") problems.name = "Enter your name.";
  if (!validEmail(contact.email.trim(), has)) problems.email = "Enter an email address such as sam@example.com.";
  if (!validPhone(contact.phone.trim())) problems.phone = "Enter a 10-digit phone number.";
  if (delivery === "delivery" && contact.address.trim() === "" && !has("address-optional")) problems.address = "Enter the delivery address.";
  if (!terms) problems.terms = "Agree to the rental terms to book.";
  return problems;
}

/** What cancelling pays back, or null when the booking can't be cancelled. */
export function refundCents(booking: Booking, has: Has): number | null {
  const days = daysFromToday(booking.start);
  if (booking.refundCents !== undefined || days < 1) return null;
  if (days >= 2 || has("late-refund-full")) return booking.totalCents;
  return Math.round(booking.totalCents / 2);
}

export const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
