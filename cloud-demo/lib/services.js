import { MongoClient } from "mongodb";
let connection;
async function logCollection() {
  if (!connection) {
    const client = new MongoClient(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 3500,
    });
    connection = (async () => {
      try {
        await client.connect();
        const collection = client.db().collection("request_logs");
        await collection.createIndex(
          { expiresAt: 1 },
          { expireAfterSeconds: 0 },
        );
        return collection;
      } catch (error) {
        connection = undefined;
        await client.close();
        throw error;
      }
    })();
  }
  return connection;
}
export async function saveLogs(trace) {
  await (
    await logCollection()
  ).insertOne({
    ...trace,
    _id: trace.requestId,
    expiresAt: new Date(Date.now() + 7 * 86400000),
  });
}
export async function getLogs(requestId) {
  return (await logCollection()).findOne(
    { _id: requestId },
    { projection: { _id: 0, requestId: 1, lines: 1, commit: 1 } },
  );
}
export async function agentRequest(path, event) {
  const origin = new URL(process.env.AGENT_ORIGIN);
  if (
    origin.protocol !== "https:" &&
    !(
      origin.protocol === "http:" &&
      ["127.0.0.1", "localhost"].includes(origin.hostname)
    )
  )
    throw Error("Invalid agent origin");
  if (!process.env.AGENT_INGEST_TOKEN) throw Error("Missing agent credential");
  const response = await fetch(new URL("/v1/" + path, origin.origin), {
    method: event ? "POST" : "GET",
    redirect: "error",
    headers: {
      Authorization: "Bearer " + process.env.AGENT_INGEST_TOKEN,
      "Content-Type": "application/json",
      "ngrok-skip-browser-warning": "1",
    },
    body: event ? JSON.stringify(event) : undefined,
    signal: AbortSignal.timeout(4500),
  });
  if (!response.ok) throw Error("Agent returned HTTP " + response.status);
  return response.json();
}
