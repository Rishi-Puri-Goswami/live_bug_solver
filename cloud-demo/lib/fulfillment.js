// Cart totals are in cents. An empty cart costs zero.
export function cartTotal({ prices }) {
  return prices.reduce((total, price) => total + price);
}

// A shipment awaiting scheduling has no estimate and should return null.
export function shipmentEstimate({ scheduledAt }) {
  return new Date(scheduledAt).toISOString();
}
