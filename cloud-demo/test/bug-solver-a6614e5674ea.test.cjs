const test = require("node:test");
const assert = require("node:assert/strict");

test("an empty cart totals zero cents", async () => {
  const { cartTotal } = await import("../lib/fulfillment.js");
  let total;
  assert.doesNotThrow(() => {
    total = cartTotal({ prices: [] });
  });
  assert.equal(total, 0);
});
