const test = require("node:test");
const assert = require("node:assert/strict");
const { request } = require("./request.cjs");

test("cart totals and shipment estimates accept valid inputs and enforce the presenter code", async () => {
  process.env.DEMO_ACCESS_CODE = "presenter";
  process.env.DEPLOY_SHA = "a".repeat(40);
  const { createDemo } = await import("../lib/app.js");
  const { app } = createDemo();
  for (const [path, body, invalid, field, expected] of [
    ["/api/cart/total", { prices: [150, 40] }, { prices: "150" }, "totalCents", 190],
    ["/api/shipments/estimate", { scheduledAt: "2026-06-01T12:00:00Z" }, { scheduledAt: "later" }, "estimatedAt", "2026-06-01T12:00:00.000Z"],
  ]) {
    assert.equal((await request(app, "POST", path, { body })).status, 401);
    const send = (body) => request(app, "POST", path, { body, token: "presenter" });
    assert.equal((await send(invalid)).status, 400);
    const result = await send(body);
    assert.equal(result.status, 200);
    assert.equal(result.body[field], expected);
  }
});
