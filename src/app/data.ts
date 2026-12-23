/** Lakeside Rentals' synthetic stock, sample bookings and fixed "today" (REQ-APP-003). */
export const CATEGORIES = ["Bikes", "Kayaks", "Paddleboards", "Camping"] as const;
export type Category = (typeof CATEGORIES)[number];

export interface Item {
  id: string;
  name: string;
  category: Category;
  /** Whole dollars per day. */
  price: number;
  stock: number;
  about: string;
  tint: string;
}

/** The shop's calendar never moves, so every run sees the same dates. */
export const TODAY = "2026-06-10";

export const ITEMS: readonly Item[] = [
  { id: "ridge-runner", name: "Ridge Runner", category: "Bikes", price: 65, stock: 4, about: "Full-suspension mountain bike for steep trails. Helmet included.", tint: "#c65d3b" },
  { id: "town-cruiser", name: "Town Cruiser", category: "Bikes", price: 28, stock: 8, about: "Upright city bike with a front basket. Good for the waterfront path.", tint: "#3f7d6b" },
  { id: "volt-hill", name: "Volt Hill E-Bike", category: "Bikes", price: 95, stock: 3, about: "Electric bike with a 90 km range. Charger included.", tint: "#3b5b92" },
  { id: "little-spoke", name: "Little Spoke", category: "Bikes", price: 15, stock: 5, about: "Kids' bike for ages 6 to 9. Training wheels on request.", tint: "#d19a2a" },
  { id: "heron-single", name: "Heron Single", category: "Kayaks", price: 45, stock: 6, about: "Stable one-person kayak. Paddle and life jacket included.", tint: "#c65d3b" },
  { id: "loon-tandem", name: "Loon Tandem", category: "Kayaks", price: 70, stock: 3, about: "Two-person kayak with a dry hatch for lunch.", tint: "#3b5b92" },
  { id: "osprey-touring", name: "Osprey Touring", category: "Kayaks", price: 110, stock: 2, about: "Long, fast kayak for day trips. For experienced paddlers.", tint: "#3f7d6b" },
  { id: "calm-water", name: "Calm Water Board", category: "Paddleboards", price: 40, stock: 7, about: "Wide inflatable board for beginners. Pump included.", tint: "#3f7d6b" },
  { id: "glide-race", name: "Glide Race Board", category: "Paddleboards", price: 55, stock: 2, about: "Narrow hard board built for speed.", tint: "#c65d3b" },
  { id: "pup-deck", name: "Pup Deck Board", category: "Paddleboards", price: 48, stock: 3, about: "Extra-grip board with room for a dog.", tint: "#d19a2a" },
  { id: "cedar-tent", name: "Cedar Tent", category: "Camping", price: 32, stock: 5, about: "Four-person tent that goes up in ten minutes.", tint: "#3f7d6b" },
  { id: "ember-stove", name: "Ember Stove", category: "Camping", price: 9, stock: 10, about: "Two-burner camp stove. Fuel sold separately.", tint: "#c65d3b" },
  { id: "drift-hammock", name: "Drift Hammock", category: "Camping", price: 7, stock: 6, about: "Light hammock with tree straps.", tint: "#3b5b92" },
  { id: "north-bag", name: "North Sleeping Bag", category: "Camping", price: 12, stock: 9, about: "Warm to minus 5. Washed after every rental.", tint: "#d19a2a" },
];

export interface CartLine {
  itemId: string;
  start: string;
  days: number;
  quantity: number;
}

export interface Booking {
  id: string;
  start: string;
  summary: string[];
  totalCents: number;
  /** Set once the booking is cancelled. */
  refundCents?: number;
}

/** Newest first. */
export const SAMPLE_BOOKINGS: readonly Booking[] = [
  { id: "LR-1004", start: "2026-06-20", summary: ["1 × Loon Tandem, 2026-06-20 for 2 days"], totalCents: 15680 },
  { id: "LR-1003", start: "2026-06-11", summary: ["2 × Heron Single, 2026-06-11 for 1 day"], totalCents: 10080 },
  { id: "LR-1002", start: "2026-06-10", summary: ["1 × Town Cruiser, 2026-06-10 for 3 days"], totalCents: 9408 },
];
