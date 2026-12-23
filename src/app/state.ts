/** What the shop remembers, kept in localStorage so it survives a reload. */
import type { Has } from "./bugs.ts";
import { SAMPLE_BOOKINGS, type Booking, type CartLine } from "./data.ts";
import type { CatalogView, Contact, Delivery, FieldProblems } from "./rules.ts";

export interface Kept {
  cart: CartLine[];
  promos: string[];
  delivery: Delivery;
  saved: string[];
  bookings: Booking[];
  profile: Contact;
}

export interface State extends Kept {
  view: CatalogView;
  /** What the user has typed at checkout. A missing field falls back to the profile. */
  draft: Partial<Contact>;
  terms: boolean;
  problems: FieldProblems;
  profileProblems: FieldProblems;
  /** The booking whose cancel question is open. */
  asking: string | null;
}

const KEY = "lakeside-rentals";
const EMPTY: Contact = { name: "", email: "", phone: "", address: "" };

export function loadState(storage: Pick<Storage, "getItem">, has: Has): State {
  const fresh: Kept = { cart: [], promos: [], delivery: "pickup", saved: [], bookings: [...SAMPLE_BOOKINGS], profile: EMPTY };
  let kept: Kept;
  try {
    // Only this app writes the key, and anything unreadable starts the shop afresh.
    kept = { ...fresh, ...(JSON.parse(storage.getItem(KEY) ?? "{}") as Partial<Kept>) };
  } catch {
    kept = fresh;
  }
  if (has("saved-lost")) kept = { ...kept, saved: [] };
  return {
    ...kept,
    view: { query: "", category: "All", sort: "Name", page: 1 },
    draft: {},
    terms: false,
    problems: {},
    profileProblems: {},
    asking: null,
  };
}

export function keepState(storage: Pick<Storage, "setItem">, { cart, promos, delivery, saved, bookings, profile }: State): void {
  storage.setItem(KEY, JSON.stringify({ cart, promos, delivery, saved, bookings, profile } satisfies Kept));
}

/** LR-1005 follows LR-1004. */
export function nextBookingId(bookings: readonly Booking[]): string {
  const highest = Math.max(1000, ...bookings.map((b) => Number(b.id.slice(3))));
  return `LR-${highest + 1}`;
}
