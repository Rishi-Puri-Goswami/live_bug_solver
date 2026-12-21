const test = require("node:test"),
  assert = require("node:assert/strict"),
  { request } = require("./request.cjs");
test("presenter can see the actual upstream incident state", async () => {
  process.env.DEMO_ACCESS_CODE = "presenter";
  const { createDemo } = await import("../lib/app.js");
  const id = "B-" + "0".repeat(20),
    { app } = createDemo({
      agentRequest: async (path) => {
        assert.equal(path, "incidents/" + id);
        return { id, status: "waiting" };
      },
    });
  const r = await request(app, "GET", "/api/incidents/" + id, {
    token: "presenter",
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.status, "waiting");
});
