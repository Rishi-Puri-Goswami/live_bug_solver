// Delivery notes are optional. A successful order returns the trimmed note,
// or an empty string if the customer omitted it.
export function orderFromCheckout(body) {
  return { note: body.deliveryNote.trim() };
}
