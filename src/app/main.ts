/** Wires the shop's pages to the browser: routing, events and storage. */
import { bugsForBuild, type Has } from "./bugs.ts";
import { ITEMS } from "./data.ts";
import * as pages from "./pages.ts";
import {
  addToCart, applyPromo, canAddOne, cartTotals, changeView, checkoutProblems, findItem, refundCents, removeLine, rentalProblems,
  validEmail, validPhone, type Contact, type FieldProblems,
} from "./rules.ts";
import { keepState, loadState, nextBookingId } from "./state.ts";

declare global {
  // Set by the test harness before the page loads. The public page reads ?build= instead.
  var LAKESIDE_BUILD: string | undefined;
  /** The switches this page load has looked at. A bug that was never asked about can't have mattered. */
  var LAKESIDE_ASKED: Set<string>;
}

const bugs = bugsForBuild(globalThis.LAKESIDE_BUILD ?? (new URLSearchParams(location.search).get("build") === "clean" ? "clean" : "planted"));
globalThis.LAKESIDE_ASKED = new Set();
const has: Has = (bug) => {
  globalThis.LAKESIDE_ASKED.add(bug);
  return bugs.has(bug);
};
const state = loadState(localStorage, has);
let promo = { typed: "", message: "" };
let profileMessage = "";

const $ = (selector: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`Missing ${selector}`);
  return found;
};
const input = (id: string) => $(`#${id}`) as HTMLInputElement;
const route = () => location.hash || "#/";

function pageHtml(): string {
  const [, page = "", id = ""] = route().split("/");
  switch (page) {
    case "": return pages.catalogPage(state, has);
    case "item": {
      const item = ITEMS.find((i) => i.id === id);
      return item ? pages.itemPage(item, state, has) : pages.missingPage();
    }
    case "saved": return pages.savedPage(state);
    case "cart": return pages.cartPage(state, has, promo);
    case "checkout": return pages.checkoutPage(state, has);
    case "done": {
      const booking = state.bookings.find((b) => b.id === id);
      return booking ? pages.donePage(booking) : pages.missingPage();
    }
    case "bookings": return pages.bookingsPage(state, has);
    case "profile": return pages.profilePage(state, profileMessage);
    case "help": return pages.helpPage();
    default: return pages.missingPage();
  }
}

const drawNav = () => { $("nav").innerHTML = pages.navHtml(state, route(), has); };

function draw(): void {
  keepState(localStorage, state);
  const focused = document.activeElement?.id;
  drawNav();
  const main = $("main");
  main.innerHTML = "";
  main.innerHTML = pageHtml();
  if (focused) document.getElementById(focused)?.focus();
}

const readRental = () => ({ start: input("start").value, days: Number(input("days").value), quantity: Number(input("quantity").value) });

const ACTIONS: Record<string, (data: DOMStringMap) => void> = {
  save({ id = "" }) {
    state.saved = state.saved.includes(id) ? state.saved.filter((s) => s !== id) : [...state.saved, id];
    keepState(localStorage, state);
    drawNav();
    // Only the button changes on the item page, so a half-filled rental form is kept.
    const button = document.querySelector<HTMLElement>(`main [data-action="save"][data-id="${id}"]`);
    if (route() === "#/saved" || !button) return draw();
    const saved = state.saved.includes(id);
    button.textContent = `${saved ? "Unsave" : "Save"} ${findItem(id).name}`;
    button.setAttribute("aria-pressed", String(saved));
  },
  page({ by }) {
    state.view.page += Number(by);
    $("#results").innerHTML = pages.resultsHtml(state, has);
  },
  quantity({ index, by }) {
    const line = state.cart[Number(index)];
    if (!line || (by === "1" ? !canAddOne(line, has) : line.quantity <= 1)) return;
    state.cart = state.cart.map((l) => (l === line ? { ...l, quantity: l.quantity + Number(by) } : l));
    draw();
  },
  remove({ index }) {
    state.cart = removeLine(state.cart, Number(index), has);
    if (state.cart.length === 0) state.promos = [];
    draw();
  },
  "drop-promo"({ code }) {
    state.promos = state.promos.filter((c) => c !== code);
    promo = { typed: "", message: `${code} removed.` };
    draw();
  },
  "ask-cancel"({ id = "" }) {
    state.asking = id;
    draw();
  },
  "confirm-cancel"({ id = "" }) {
    cancel(id);
  },
  "keep-booking"({ id = "" }) {
    if (has("keep-cancels")) return cancel(id);
    state.asking = null;
    draw();
  },
};

function cancel(id: string): void {
  state.bookings = state.bookings.map((b) => {
    const refund = b.id === id ? refundCents(b, has) : null;
    return refund === null ? b : { ...b, refundCents: refund };
  });
  state.asking = null;
  draw();
}

const FORMS: Record<string, (form: HTMLFormElement) => void> = {
  rent(form) {
    const item = findItem(form.dataset["id"] ?? "");
    const rental = readRental();
    const problems = rentalProblems(item, rental, has);
    const added = problems.length === 0 ? addToCart(state.cart, { itemId: item.id, ...rental }) : null;
    if (added?.problem) problems.push(added.problem);
    if (problems.length > 0) {
      $("#message").innerHTML = problems.map((p) => `<p class="problem">${p}</p>`).join("");
      return;
    }
    if (added) state.cart = added.cart;
    keepState(localStorage, state);
    drawNav();
    $("#message").innerHTML = `<p class="note">Added ${pages.lineSummary({ itemId: item.id, ...rental })}.</p><p><a href="#/cart">Go to cart</a></p>`;
  },
  promo() {
    const typed = input("promo").value;
    const { subtotalCents } = cartTotals(state.cart, [], state.delivery, has);
    const result = applyPromo(state.promos, typed, subtotalCents, has);
    state.promos = result.codes;
    promo = result.problem ? { typed, message: result.problem } : { typed: "", message: "Code applied." };
    draw();
  },
  checkout() {
    const contact: Contact = { ...state.profile, ...state.draft };
    state.problems = checkoutProblems(contact, state.terms, state.delivery, has);
    if (Object.keys(state.problems).length > 0) return draw();
    const booking = {
      id: nextBookingId(state.bookings),
      start: state.cart.map((l) => l.start).sort()[0] ?? "",
      summary: state.cart.map(pages.lineSummary),
      totalCents: cartTotals(state.cart, state.promos, state.delivery, has).totalCents,
    };
    state.bookings = [booking, ...state.bookings];
    if (!has("cart-not-cleared")) {
      state.cart = [];
      state.promos = [];
      state.delivery = "pickup";
    }
    state.draft = {};
    state.terms = false;
    keepState(localStorage, state);
    location.hash = `#/done/${booking.id}`;
  },
  profile() {
    const next: Contact = { name: input("name").value.trim(), email: input("email").value.trim(), phone: input("phone").value.trim(), address: input("address").value.trim() };
    const problems: FieldProblems = {};
    // The profile and checkout share the email rule, planted bug included.
    if (next.email && !validEmail(next.email, has)) problems.email = "Enter an email address such as sam@example.com.";
    if (next.phone && !validPhone(next.phone)) problems.phone = "Enter a 10-digit phone number.";
    state.profileProblems = problems;
    if (Object.keys(problems).length > 0) {
      profileMessage = "";
      const typed = state.profile;
      state.profile = next;
      const html = pages.profilePage(state, "");
      state.profile = typed;
      $("main").innerHTML = html;
      return;
    }
    state.profile = next;
    profileMessage = "Profile saved.";
    draw();
  },
};

document.addEventListener("click", (event) => {
  const button = (event.target as Element).closest<HTMLElement>("[data-action]");
  if (button) ACTIONS[button.dataset["action"] ?? ""]?.(button.dataset);
});

document.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  FORMS[form.dataset["form"] ?? ""]?.(form);
});

document.addEventListener("input", (event) => {
  const target = event.target as HTMLInputElement;
  if (target.id === "query" || target.id === "category" || target.id === "sort") {
    state.view = changeView(state.view, { [target.id]: target.value }, has);
    $("#results").innerHTML = pages.resultsHtml(state, has);
  } else if (target.id === "start" || target.id === "days" || target.id === "quantity") {
    const id = route().split("/")[2] ?? "";
    $("#quote").innerHTML = pages.quoteHtml(findItem(id), readRental(), has);
    $("#message").innerHTML = "";
  } else if (target.name === "delivery") {
    state.delivery = target.value === "delivery" ? "delivery" : "pickup";
    draw();
  } else if (target.id === "terms") {
    state.terms = target.checked;
  } else if (target.dataset["field"] && route() === "#/checkout") {
    state.draft = { ...state.draft, [target.dataset["field"]]: target.value };
  }
});

window.addEventListener("hashchange", () => {
  promo = { typed: "", message: "" };
  profileMessage = "";
  state.problems = {};
  state.profileProblems = {};
  state.asking = null;
  window.scrollTo(0, 0);
  draw();
});

draw();
