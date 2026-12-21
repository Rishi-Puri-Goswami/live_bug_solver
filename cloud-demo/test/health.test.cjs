const test = require("node:test"),
  assert = require("node:assert/strict"),
  { request } = require("./request.cjs");
test("health check and registered route inventory", async () => {
  const { createDemo } = await import("../lib/app.js");
  const { app, routes } = createDemo();
  assert.deepEqual(
    routes.sort(),
    require("../solver-routes.json")
      .map((r) => r.route)
      .sort(),
  );
  const r = await request(app, "GET", "/api/health");
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
});
