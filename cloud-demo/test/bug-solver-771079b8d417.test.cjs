const test = require("node:test");
const assert = require("node:assert/strict");

test("checkout returns an empty note when deliveryNote is omitted", async () => {
  const { orderFromCheckout } = await import("../lib/orders.js");
  let order;
  assert.doesNotThrow(() => {
    order = orderFromCheckout({});
  });
  assert.deepEqual(order, { note: "" });
});
