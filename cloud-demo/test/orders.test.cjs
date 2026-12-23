const test = require("node:test"),
  assert = require("node:assert/strict");
const { request } = require("./request.cjs");
test("successful checkout trims a provided note", async () => {
  process.env.DEMO_ACCESS_CODE = "presenter";
  process.env.DEPLOY_SHA = "a".repeat(40);
  const { createDemo } = await import("../lib/app.js");
  const { status, body } = await request(
    createDemo().app,
    "POST",
    "/api/orders",
    { body: { deliveryNote: " ring " }, token: "presenter" },
  );
  assert.equal(status, 201);
  assert.deepEqual(body.order, { note: "ring" });
});
test("an explicitly null delivery note returns 400 before checkout", async () => {
  process.env.DEMO_ACCESS_CODE = "presenter";
  const { createDemo } = await import("../lib/app.js");
  let called = false;
  const { app } = createDemo({ checkout() { called = true; } });
  const result = await request(app, "POST", "/api/orders", {
    body: { deliveryNote: null },
    token: "presenter",
  });
  assert.equal(result.status, 400);
  assert.equal(called, false);
});
test("caught controller fault persists context before an authenticated agent receipt", async () => {
  process.env.DEMO_ACCESS_CODE = "presenter";
  process.env.DEPLOY_SHA = "a".repeat(40);
  const { createDemo } = await import("../lib/app.js");
  let trace;
  const { app } = createDemo({
    checkout() {
      throw Error("fixture");
    },
    saveLogs: async (value) => {
      trace = value;
    },
    agentRequest: async (path, event) => {
      assert.equal(path, "events");
      assert.equal(trace.requestId, event.requestId);
      assert.equal(trace.commit, event.commit);
      assert.ok(
        trace.lines.some((line) => JSON.parse(line).msg.includes("omitted")),
      );
      return { id: "B-" + "a".repeat(20) };
    },
  });
  const r = await request(app, "POST", "/api/orders", {
    body: {},
    token: "presenter",
  });
  assert.equal(r.status, 500);
  assert.equal(r.body.delivery, "accepted");
  assert.equal(
    (await request(app, "POST", "/api/orders", { body: {} })).status,
    401,
  );
});
test("tunnel outage retries the same event and shows unconfirmed delivery", async () => {
  process.env.DEMO_ACCESS_CODE = "presenter";
  process.env.DEPLOY_SHA = "a".repeat(40);
  const ids = [];
  const { createDemo } = await import("../lib/app.js");
  const { app } = createDemo({
    checkout() {
      throw Error("fixture");
    },
    saveLogs: async () => {},
    agentRequest: async (_, event) => {
      ids.push(event.eventId);
      throw Error("offline");
    },
  });
  const r = await request(app, "POST", "/api/orders", {
    body: {},
    token: "presenter",
  });
  assert.equal(r.status, 502);
  assert.equal(r.body.delivery, "unconfirmed");
  assert.equal(ids.length, 2);
  assert.equal(ids[0], ids[1]);
});
