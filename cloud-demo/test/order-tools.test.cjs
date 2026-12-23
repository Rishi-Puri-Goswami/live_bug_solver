const test = require("node:test");
const assert = require("node:assert/strict");
const { request } = require("./request.cjs");

const cases = [
  ["/api/coupons/discount", { code: "WELCOME" }, { code: null }, "percentOff", 10],
  ["/api/packing/cartons", { items: 8, capacity: 4 }, { items: 5, capacity: 0 }, "cartons", [4, 4]],
  ["/api/catalog/price", { dollars: "12" }, { dollars: "1.234" }, "cents", 1200],
  ["/api/tracking/status", { events: [{ status: "shipped" }, { status: "delivered" }] }, { events: [null] }, "status", "delivered"],
];
for (const [route, body, invalid, field, expected] of cases) {
  test(route + " checks access, validates input, and returns the normal result", async () => {
    process.env.DEMO_ACCESS_CODE = "presenter";
    process.env.DEPLOY_SHA = "a".repeat(40);
    const { createDemo } = await import("../lib/app.js");
    const { app } = createDemo();
    assert.equal((await request(app, "POST", route, { body })).status, 401);
    const send = (payload) => request(app, "POST", route, { body: payload, token: "presenter" });
    assert.equal((await send(invalid)).status, 400);
    const result = await send(body);
    assert.equal(result.status, 200);
    assert.deepEqual(result.body[field], expected);
  });
}
