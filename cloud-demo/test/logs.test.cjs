const test = require("node:test"),
  assert = require("node:assert/strict"),
  { request } = require("./request.cjs");
test("only the log-reader token can retrieve the stored request", async () => {
  process.env.CLOUD_LOG_TOKEN = "reader";
  const { createDemo } = await import("../lib/app.js");
  const { app } = createDemo({
    getLogs: async (id) => ({
      requestId: id,
      lines: ["line"],
      commit: "a".repeat(40),
    }),
  });
  assert.equal(
    (await request(app, "GET", "/api/logs/abc", { token: "presenter" })).status,
    401,
  );
  const r = await request(app, "GET", "/api/logs/abc", { token: "reader" });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.lines, ["line"]);
  assert.equal(r.body.requestId, "abc");
});
