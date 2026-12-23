/** HTML for each page of the shop. Pure: state in, markup out. */
import type { Has } from "./bugs.ts";
import { CATEGORIES, ITEMS, TODAY, type Booking, type CartLine, type Category, type Item } from "./data.ts";
import { HELP } from "./help.ts";
import {
  canAddOne, cartBadge, cartTotals, FIRST20_MINIMUM, findItem, money, priceLine, refundCents, rentalProblems, searchCatalog, SORTS,
  type Contact, type FieldProblems,
} from "./rules.ts";
import type { State } from "./state.ts";

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (text: string) => text.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const ART: Record<Category, string> = {
  Bikes: '<circle cx="32" cy="62" r="17"/><circle cx="88" cy="62" r="17"/><path d="M32 62 48 34h28l12 28M48 34l14 28 14-28M32 62h30M44 26h12M76 34l-4-12h10"/>',
  Kayaks: '<path d="M8 52c22-12 82-12 104 0-22 18-82 18-104 0Z"/><path d="M48 50c4-6 20-6 24 0M30 78 90 22M24 84l10-12M86 28l10-12"/>',
  Paddleboards: '<path d="M10 66c10-10 88-14 100-6-8 14-90 18-100 6Z"/><path d="M62 58V16M62 16l-6-8M54 40h16"/><path d="M12 82c12-6 20 6 32 0s20 6 32 0 20 6 32 0"/>',
  Camping: '<path d="M60 18 14 80h92L60 18Z"/><path d="M60 18v62M60 46 44 80M60 46l16 34M54 10l6 8 6-8"/>',
};
const art = (item: Item) =>
  `<div class="art" style="--tint:${item.tint}" aria-hidden="true"><svg viewBox="0 0 120 92" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${ART[item.category]}</svg></div>`;

const saveButton = (item: Item, state: State) => {
  const saved = state.saved.includes(item.id);
  return `<button type="button" class="quiet" data-action="save" data-id="${item.id}" aria-pressed="${saved}">${saved ? "Unsave" : "Save"} ${esc(item.name)}</button>`;
};

export const navHtml = (state: State, route: string, has: Has) =>
  [
    ["#/", "Gear"],
    ["#/saved", `Saved (${state.saved.length})`],
    ["#/bookings", "Bookings"],
    ["#/profile", "Profile"],
    ["#/help", "How it works"],
    ["#/cart", `Cart (${cartBadge(state.cart, has)})`],
  ]
    .map(([href, label]) => `<a href="${href}"${href === route ? ' aria-current="page"' : ""}>${label}</a>`)
    .join("");

const card = (item: Item, state: State) => `<article class="card">${art(item)}
  <h2>${esc(item.name)}</h2>
  <p class="price"><b>${money(item.price * 100)}</b> a day</p>
  <p class="stock">${item.category}, ${item.stock} in stock</p>
  <div class="row"><a class="button" href="#/item/${item.id}">View ${esc(item.name)}</a>${saveButton(item, state)}</div>
</article>`;

export function resultsHtml(state: State, has: Has): string {
  const found = searchCatalog(state.view, has);
  const pager = found.pages > 1 || found.page > found.pages
    ? `<div class="pager"><button type="button" data-action="page" data-by="-1"${found.page <= 1 ? " disabled" : ""}>Previous page</button><p>Page ${found.page} of ${found.pages}</p><button type="button" data-action="page" data-by="1"${found.page >= found.pages ? " disabled" : ""}>Next page</button></div>`
    : "";
  const empty = found.count === 0 ? "<p>Nothing matches. Try a shorter search or another category.</p>" : "";
  return `<p class="count" role="status">${plural(found.count, "item")} found</p>${empty}<div class="grid">${found.items.map((i) => card(i, state)).join("")}</div>${pager}`;
}

const options = (all: readonly string[], chosen: string) => all.map((o) => `<option${o === chosen ? " selected" : ""}>${esc(o)}</option>`).join("");

export const catalogPage = (state: State, has: Has) => `<h1>Rent gear for the lake and the hills</h1>
<div class="filters">
  <div><label for="query">Search</label><input id="query" type="search" value="${esc(state.view.query)}" autocomplete="off"></div>
  <div><label for="category">Category</label><select id="category">${options(["All", ...CATEGORIES], state.view.category)}</select></div>
  <div><label for="sort">Sort by</label><select id="sort">${options(SORTS, state.view.sort)}</select></div>
</div>
<div id="results">${resultsHtml(state, has)}</div>`;

export function quoteHtml(item: Item, input: { start: string; days: number; quantity: number }, has: Has): string {
  if (rentalProblems(item, input, has).length > 0) return "<p>Fill in valid dates and quantity to see the price.</p>";
  const price = priceLine(item, input.days, input.quantity, has);
  const discount = price.weeklyDiscountCents > 0 ? `<p>Weekly discount <b>-${money(price.weeklyDiscountCents)}</b></p>` : "";
  return `<p>${input.quantity} × ${plural(input.days, "day")} at ${money(item.price * 100)} <b>${money(price.fullCents)}</b></p>${discount}<p class="sum">Price before tax <b>${money(price.totalCents)}</b></p>`;
}

export function itemPage(item: Item, state: State, has: Has): string {
  if (has("item-page-crash") && item.id === "glide-race") throw new TypeError("Cannot read properties of undefined (reading 'length')");
  return `<p><a href="#/">Back to all gear</a></p>
<div class="detail">${art(item)}<div>
  <h1>${esc(item.name)}</h1>
  <p>${esc(item.about)}</p>
  <p><b>${money(item.price * 100)}</b> a day</p>
  <p>${item.stock} in stock</p>
  ${saveButton(item, state)}
  <form data-form="rent" data-id="${item.id}" novalidate>
    <p>Today is ${TODAY}.</p>
    <div class="filters">
      <div><label for="start">Start date</label><input id="start" type="date" value="${TODAY}"></div>
      <div><label for="days">Days</label><input id="days" type="number" min="1" max="14" value="1"></div>
      <div><label for="quantity">Quantity</label><input id="quantity" type="number" min="1" max="${item.stock}" value="1"></div>
    </div>
    <div id="quote" class="money">${quoteHtml(item, { start: TODAY, days: 1, quantity: 1 }, has)}</div>
    <button type="submit">Add to cart</button>
    <div id="message" role="status"></div>
  </form>
</div></div>`;
}

const cartLine = (line: CartLine, index: number, has: Has) => {
  const item = findItem(line.itemId);
  const price = priceLine(item, line.days, line.quantity, has);
  const name = esc(item.name);
  return `<article class="line">
  <h2>${name}</h2>
  <p>From ${line.start} for ${plural(line.days, "day")}</p>
  <div class="row"><button type="button" data-action="quantity" data-index="${index}" data-by="-1"${line.quantity <= 1 ? " disabled" : ""}>One less ${name}</button>
  <p>Quantity ${line.quantity} (${item.stock} in stock)</p>
  <button type="button" data-action="quantity" data-index="${index}" data-by="1"${canAddOne(line, has) ? "" : " disabled"}>One more ${name}</button></div>
  ${price.weeklyDiscountCents > 0 ? `<p>Includes weekly discount of ${money(price.weeklyDiscountCents)}</p>` : ""}
  <p class="price">Line total <b>${money(price.totalCents)}</b></p>
  <button type="button" class="quiet" data-action="remove" data-index="${index}">Remove ${name}</button>
</article>`;
};

function totalsHtml(state: State, has: Has): string {
  const t = cartTotals(state.cart, state.promos, state.delivery, has);
  const promo = state.promos.length > 0 ? `<p>Promo discount <b>-${money(t.promoCents)}</b></p>` : "";
  return `<div class="money"><p>Subtotal <b>${money(t.subtotalCents)}</b></p>${promo}<p>${state.delivery === "pickup" ? "Pickup" : "Delivery"} <b>${t.deliveryCents === 0 ? "Free" : money(t.deliveryCents)}</b></p><p>Tax (12%) <b>${money(t.taxCents)}</b></p><p class="sum">Total <b>${money(t.totalCents)}</b></p></div>`;
}

const EMPTY_CART = '<p>Your cart is empty.</p><p><a class="button" href="#/">Browse gear</a></p>';

export function cartPage(state: State, has: Has, promo: { typed: string; message: string }): string {
  if (state.cart.length === 0) return `<h1>Your cart</h1>${EMPTY_CART}`;
  const t = cartTotals(state.cart, state.promos, state.delivery, has);
  const applied = state.promos.map((code) => {
    const note = code === "FIRST20" && t.subtotalCents < FIRST20_MINIMUM ? " (needs a subtotal of $100.00 or more)" : "";
    return `<div class="row"><p>${code} applied${note}</p><button type="button" class="quiet" data-action="drop-promo" data-code="${code}">Remove ${code}</button></div>`;
  }).join("");
  const label = has("promo-unlabelled") ? "<p>Promo code</p>" : '<label for="promo">Promo code</label>';
  const way = (value: string, text: string) =>
    `<label class="choice"><input type="radio" name="delivery" value="${value}"${state.delivery === value ? " checked" : ""}>${text}</label>`;
  return `<h1>Your cart</h1>
<div class="split"><div>${state.cart.map((l, i) => cartLine(l, i, has)).join("")}</div>
<aside>
  <form data-form="promo" novalidate>${label}<div class="row"><input id="promo" type="text" autocomplete="off" value="${esc(promo.typed)}"><button type="submit">Apply code</button></div>
  <div role="status">${promo.message ? `<p class="note">${esc(promo.message)}</p>` : ""}</div>${applied}</form>
  <fieldset><legend>How do you want it?</legend>${way("pickup", "Pickup")}${way("delivery", "Delivery")}</fieldset>
  ${totalsHtml(state, has)}
  <p><a class="button" href="#/checkout">Go to checkout</a></p>
</aside></div>`;
}

type FieldKey = keyof Contact;
const LABELS: Record<FieldKey, [string, string]> = {
  name: ["Name", "text"],
  email: ["Email", "email"],
  phone: ["Phone", "tel"],
  address: ["Address", "text"],
};

const field = (key: FieldKey, value: string, problems: FieldProblems) => {
  const problem = problems[key];
  return `<div><label for="${key}">${LABELS[key][0]}</label><input id="${key}" data-field="${key}" type="${LABELS[key][1]}" autocomplete="off" value="${esc(value)}"${problem ? ` aria-invalid="true" aria-describedby="${key}-problem"` : ""}>${problem ? `<p class="problem" id="${key}-problem">${problem}</p>` : ""}</div>`;
};

export function checkoutPage(state: State, has: Has): string {
  if (state.cart.length === 0) return `<h1>Checkout</h1>${EMPTY_CART}`;
  const keys: FieldKey[] = state.delivery === "delivery" ? ["name", "email", "phone", "address"] : ["name", "email", "phone"];
  return `<h1>Checkout</h1>
<div class="split"><form data-form="checkout" novalidate>
  ${keys.map((k) => field(k, state.draft[k] ?? state.profile[k], state.problems)).join("")}
  <label class="choice"><input type="checkbox" id="terms"${state.terms ? " checked" : ""}>I agree to the rental terms</label>
  ${state.problems.terms ? `<p class="problem">${state.problems.terms}</p>` : ""}
  <button type="submit">Place booking</button>
</form><aside>${state.cart.map((l) => `<p>${lineSummary(l)}</p>`).join("")}${totalsHtml(state, has)}<p><a href="#/cart">Change your cart</a></p></aside></div>`;
}

export const lineSummary = (l: CartLine) => `${l.quantity} × ${esc(findItem(l.itemId).name)}, ${l.start} for ${plural(l.days, "day")}`;

export const donePage = (booking: Booking) => `<h1>Booking ${booking.id} placed</h1>
<p>Thanks. We'll have your gear ready.</p>${booking.summary.map((s) => `<p>${s}</p>`).join("")}<p>Total <b>${money(booking.totalCents)}</b></p>
<p><a class="button" href="#/bookings">See your bookings</a></p>`;

function bookingCard(booking: Booking, state: State, has: Has): string {
  const refund = refundCents(booking, has);
  let end = "<p>This booking can't be cancelled any more.</p>";
  if (booking.refundCents !== undefined) end = `<p class="note">Cancelled. ${money(booking.refundCents)} refunded.</p>`;
  else if (refund !== null && state.asking === booking.id) {
    end = `<div class="ask"><p>Cancel ${booking.id}? You will get ${money(refund)} back.</p><div class="row"><button type="button" data-action="confirm-cancel" data-id="${booking.id}">Yes, cancel ${booking.id}</button><button type="button" class="quiet" data-action="keep-booking" data-id="${booking.id}">Keep ${booking.id}</button></div></div>`;
  } else if (refund !== null) end = `<button type="button" class="quiet" data-action="ask-cancel" data-id="${booking.id}">Cancel ${booking.id}</button>`;
  return `<article class="line"><h2>Booking ${booking.id}</h2>${booking.summary.map((s) => `<p>${s}</p>`).join("")}<p>Starts ${booking.start}</p><p>Total <b>${money(booking.totalCents)}</b></p>${end}</article>`;
}

export const bookingsPage = (state: State, has: Has) => `<h1>Your bookings</h1><p>Today is ${TODAY}.</p>${state.bookings.map((b) => bookingCard(b, state, has)).join("")}`;

export const savedPage = (state: State) =>
  `<h1>Saved items</h1>${state.saved.length === 0 ? "<p>Nothing saved yet.</p>" : `<div class="grid">${ITEMS.filter((i) => state.saved.includes(i.id)).map((i) => card(i, state)).join("")}</div>`}`;

export const profilePage = (state: State, message: string) => `<h1>Your profile</h1><p>We fill these in for you at checkout. Leave any of them empty if you like.</p>
<form data-form="profile" class="narrow" novalidate>${(["name", "email", "phone", "address"] as const).map((k) => field(k, state.profile[k], state.profileProblems)).join("")}
<button type="submit">Save profile</button><div role="status">${message ? `<p class="note">${message}</p>` : ""}</div></form>`;

export const helpPage = () => `<h1>How it works</h1>${HELP.map((s) => `<h2>${s.title}</h2><ul>${s.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>`).join("")}`;

export const missingPage = () => '<h1>Page not found</h1><p><a class="button" href="#/">Browse gear</a></p>';
