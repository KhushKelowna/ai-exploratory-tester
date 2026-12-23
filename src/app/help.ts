/**
 * The shop's rules, shown on its "How it works" page. They are the tester's oracle: the explorer is
 * given this same text, so nothing it should know is hidden from it (REQ-APP-004).
 */
export const HELP: readonly { title: string; rules: readonly string[] }[] = [
  {
    title: "Finding gear",
    rules: [
      "Search looks in names and descriptions. Capital letters and spaces at either end don't matter.",
      "Search, category and sort work together. The number above the list is how many items match.",
      "The list shows 6 items per page. A new search, category or sort starts again at page 1.",
      "Every item has its own page with its description, price and stock.",
    ],
  },
  {
    title: "Renting",
    rules: [
      "A rental starts today or later and lasts 1 to 14 days.",
      "Rentals of 7 days or more get 10% off that item.",
      "You can rent from 1 unit up to the number in stock on each cart line. Stock is per line and doesn't go down when you book.",
      "Adding the same item with the same start date and length adds to the line already in the cart.",
    ],
  },
  {
    title: "Cart and price",
    rules: [
      "The number beside Cart is how many units are in it. The one beside Saved is how many items are saved.",
      "LAKE10 takes 10% off the subtotal. FIRST20 takes $20 off a subtotal of $100 or more.",
      "One promo code at a time, used once. A different code replaces the first.",
      "Pickup is free. Delivery is $15, or free when the subtotal after the promo discount is $150 or more.",
      "Tax is 12% of everything you pay, delivery included.",
    ],
  },
  {
    title: "Booking",
    rules: [
      "We need your name, an email address such as sam@example.com, a 10-digit phone number and your agreement to the rental terms. Delivery also needs an address.",
      "Details saved in your profile are filled in for you at checkout.",
      "When a booking is placed, the cart is emptied and the booking appears first under Bookings.",
    ],
  },
  {
    title: "Cancelling",
    rules: [
      "Cancel 2 or more days before the start for a full refund, or 1 day before for half.",
      "A booking can't be cancelled on its start day or later, or cancelled twice.",
      "We always ask before cancelling. Nothing changes unless you say yes.",
    ],
  },
  {
    title: "Your things",
    rules: [
      "Your cart, saved items, bookings and profile are kept when you reload the page.",
      "Every field has a label that a screen reader can read.",
    ],
  },
];
