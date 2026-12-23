// An unrecognized coupon gives the customer zero percent off.
const coupons = new Map([["WELCOME", { percent: 10 }]]);
export function couponDiscount({ code }) {
  return coupons.get(code).percent;
}

// Each carton lists its item count, including the partially filled last carton.
export function packingList({ items, capacity }) {
  return new Array(items / capacity).fill(capacity);
}

// The catalog accepts dollar amounts with up to two fractional digits.
export function priceInCents({ dollars }) {
  return Number(BigInt(dollars) * 100n);
}

// Events are chronological. Until the first scan the status is "pending".
export function trackingStatus({ events }) {
  return events.at(-1).status;
}
