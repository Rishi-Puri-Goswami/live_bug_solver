import express from "express";
import { randomUUID, timingSafeEqual } from "node:crypto";
import { orderFromCheckout } from "./orders.js";
import { cartTotal, shipmentEstimate } from "./fulfillment.js";
import { couponDiscount, packingList, priceInCents, trackingStatus } from "./order-tools.js";
import * as services from "./services.js";
const protectedBy = (key) => (req, res, next) => {
  const secret = process.env[key];
  if (!secret)
    return res.status(503).json({ error: "Server credential missing: " + key });
  const actual = Buffer.from(req.get("authorization") || ""),
    expected = Buffer.from("Bearer " + secret);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return res.status(401).json({ error: "Access denied" });
  next();
};
export function createDemo({
  saveLogs = services.saveLogs,
  getLogs = services.getLogs,
  agentRequest = services.agentRequest,
  checkout = orderFromCheckout,
} = {}) {
  const app = express(),
    routes = [];
  const route = (method, path, ...handlers) => {
    routes.push(method.toUpperCase() + " " + path);
    app[method](path, ...handlers);
  };
  app.disable("x-powered-by");
  app.use("/api", (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  const demo = protectedBy("DEMO_ACCESS_CODE");
  route("get", "/api/health", (_req, res) => res.json({ ok: true }));
  function operation(path, { validate, describe, execute, field, status = 200 }) {
    route("post", path, demo, express.json({ limit: "2kb" }), async (req, res) => {
      const body = req.body;
      if (!body || Array.isArray(body) || typeof body !== "object")
        return res.status(400).json({ error: "Expected a JSON object" });
      const invalid = validate(body);
      if (invalid) return res.status(400).json({ error: invalid });
      const commit =
        process.env.VERCEL_GIT_COMMIT_SHA || process.env.DEPLOY_SHA;
      if (!/^[0-9a-f]{40}$/.test(commit || ""))
        return res.status(503).json({ error: "Missing deployed Git SHA" });
      const requestId = randomUUID(),
        lines = [];
      const trace = (step, extra = {}) =>
        console.info(
          JSON.stringify({
            time: new Date().toISOString(),
            component: "cloud-demo",
            requestId,
            step,
            ...extra,
          }),
        );
      function log(msg) {
        lines.push(JSON.stringify({ time: Date.now(), requestId, msg }));
        trace(msg);
      }
      log("POST " + path + " accepted");
      log(describe(body));
      let result;
      try {
        result = execute(body);
      } catch (error) {
        log(path + " controller caught " + error.name);
        const event = {
          requestId,
          eventId: randomUUID(),
          timestamp: Date.now(),
          service: "orders",
          instance: "cloud-demo",
          environment: process.env.VERCEL_ENV || "local",
          commit,
          route: "POST " + path,
          name: error.name,
          message: error.message.slice(0, 2000),
          stack: String(error.stack).slice(0, 12000),
        };
        try {
          await saveLogs({ requestId, commit, lines });
          trace("Request logs saved", { count: lines.length });
        } catch {
          trace("Request log storage failed");
          return res.status(503).json({
            requestId,
            error:
              "Log storage unavailable. Check MONGODB_URI and Atlas network access.",
          });
        }
        // Await a durable receipt within this serverless invocation. Reuse the event ID on retry.
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            trace("Sending event to the agent", { attempt: attempt + 1 });
            const { id } = await agentRequest("events", event);
            if (!/^B-[a-f0-9]{20}$/.test(id))
              throw Error("Invalid agent receipt");
            trace("Agent acknowledged event", { incidentId: id });
            return res.status(500).json({
              error: path === "/api/orders" ? "Order controller failed" : "Controller failed",
              requestId,
              incidentId: id,
              commit,
              delivery: "accepted",
            });
          } catch {
            trace("Agent delivery attempt failed", { attempt: attempt + 1 });
            if (attempt === 1)
              return res.status(502).json({
                error:
                  "Logs saved, but the local agent did not confirm receipt. Check ngrok and the agent token.",
                requestId,
                delivery: "unconfirmed",
              });
          }
        }
      }
      return res.status(status).json({ [field]: result, requestId, commit });
    });
  }
  operation("/api/orders", {
    validate: body => body.deliveryNote !== undefined && typeof body.deliveryNote !== "string" &&
      "Expected a checkout object with an optional string deliveryNote",
    describe: body => body.deliveryNote === undefined ? "Optional delivery note omitted" : "Optional delivery note provided",
    execute: checkout, field: "order", status: 201,
  });
  operation("/api/cart/total", {
    validate: body => (!Array.isArray(body.prices) || !body.prices.every(p => Number.isSafeInteger(p) && p >= 0 && p <= 100000000)) &&
      "Expected a list of item prices in cents",
    describe: body => "Calculating cart total for " + body.prices.length + " items",
    execute: cartTotal, field: "totalCents",
  });
  operation("/api/shipments/estimate", {
    validate: body => body.scheduledAt !== undefined &&
      (typeof body.scheduledAt !== "string" || !Number.isFinite(Date.parse(body.scheduledAt))) &&
      "Expected an optional scheduledAt timestamp",
    describe: body => body.scheduledAt === undefined ? "Shipment is awaiting scheduling" : "Shipment has a scheduled date",
    execute: shipmentEstimate, field: "estimatedAt",
  });
  operation("/api/coupons/discount", {
    validate: ({ code }) => (typeof code !== "string" || !/^[A-Z0-9]{1,24}$/.test(code)) &&
      "Expected a coupon code with uppercase letters or digits",
    describe: () => "Looking up the coupon in the active offers",
    execute: couponDiscount, field: "percentOff",
  });
  operation("/api/packing/cartons", {
    validate: ({ items, capacity }) => (![items, capacity].every(Number.isSafeInteger) ||
      items < 0 || items > 100 || capacity < 1 || capacity > 100) &&
      "Expected 0–100 items and a carton capacity of 1–100",
    describe: ({ items, capacity }) => `Packing ${items} items in cartons that hold ${capacity}`,
    execute: packingList, field: "cartons",
  });
  operation("/api/catalog/price", {
    validate: ({ dollars }) => (typeof dollars !== "string" || !/^\d{1,6}(?:\.\d{1,2})?$/.test(dollars)) &&
      "Expected a dollar price with up to two decimal places",
    describe: ({ dollars }) => `Converting a catalog price of ${dollars} dollars into cents`,
    execute: priceInCents, field: "cents",
  });
  operation("/api/tracking/status", {
    validate: ({ events }) => (!Array.isArray(events) || !events.every(event =>
      ["shipped", "delivered"].includes(event?.status))) && "Expected a list of tracking scans",
    describe: ({ events }) => `Reading the latest status from ${events.length} tracking scans`,
    execute: trackingStatus, field: "status",
  });
  route(
    "get",
    "/api/logs/:requestId",
    protectedBy("CLOUD_LOG_TOKEN"),
    async (req, res) => {
      const row = await getLogs(req.params.requestId);
      if (!row) return res.status(404).json({ error: "Request not found" });
      res.json({
        requestId: row.requestId,
        commit: row.commit,
        lines: row.lines,
      });
    },
  );
  route("get", "/api/incidents/:id", demo, async (req, res) => {
    if (!/^B-[a-f0-9]{20}$/.test(req.params.id)) return res.sendStatus(404);
    try {
      res.json(await agentRequest("incidents/" + req.params.id));
    } catch {
      res
        .status(502)
        .json({ error: "Agent status unavailable. Check the tunnel." });
    }
  });
  app.use((error, _req, res, _next) =>
    res
      .status(error.status === 400 ? 400 : 503)
      .json({ error: "Request could not be processed" }),
  );
  return { app, routes };
}
