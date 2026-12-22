import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
const labels = {
  queued: "Queued",
  running: "Working",
  diagnosed: "Diagnosis ready",
  waiting: "Awaiting your approval",
  decided: "Approval received",
  done: "Completed",
  failed: "Investigation stopped",
};
const scenarios = [
  { title: "Missing checkout note", route: "/api/orders", body: {} },
  { title: "Empty cart total", route: "/api/cart/total", body: { prices: [] } },
  { title: "Unscheduled shipment", route: "/api/shipments/estimate", body: {} },
];
function Bench() {
  const [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [receipt, setReceipt] = useState(null),
    [agent, setAgent] = useState(null),
    [error, setError] = useState("");
  const id = receipt?.incidentId;
  useEffect(() => {
    if (!id) return;
    let active = true,
      timer;
    const poll = async () => {
      try {
        const r = await fetch("/api/incidents/" + id, {
          headers: { authorization: "Bearer " + code },
        });
        if (!r.ok)
          throw Error(
            "Could not read agent status. Check the access code and ngrok tunnel.",
          );
        const data = await r.json();
        if (!active) return;
        setAgent(data);
        setError("");
        if (
          data.mergeStatus ||
          (data.status === "done" && data.result?.includes("/issues/"))
        )
          return;
      } catch (e) {
        if (active) setError(e.message);
      }
      if (active) timer = setTimeout(poll, 3500);
    };
    poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [id, code]);
  async function send(scenario) {
    setBusy(scenario.title);
    setReceipt(null);
    setAgent(null);
    setError("");
    try {
      const r = await fetch(scenario.route, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          authorization: "Bearer " + code,
        },
        body: JSON.stringify(scenario.body),
      });
      const data = await r.json();
      setReceipt({ ...data, http: r.status, scenario: scenario.title });
      if (!data.incidentId && !r.ok) setError(data.error || "Request failed.");
    } catch {
      setError("The orders API could not be reached.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <header>
        <div className="wrap nav">
          <b>
            <i>≋</i> Relay
          </b>
          <span> / </span>Cloud test bench
        </div>
      </header>
      <main className="wrap">
        <h1>Orders service</h1>
        <p className="lead">
          Trigger a controller exception and trace its delivery to your local AI
          agent.
        </p>
        <div className="flow">
          <span>Orders API</span>
          <b>→</b>
          <span>ngrok tunnel</span>
          <b>→</b>
          <span>Local agent</span>
        </div>
        <div className="grid">
          <section>
            <h2>Trigger a demo bug</h2>
            <div className="body scenarios">
              <label htmlFor="code">Demo access code</label>
              <input
                id="code"
                type="password"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                autoComplete="off"
                placeholder="Enter the presenter’s code"
              />
              {scenarios.map((scenario) => (
                <button key={scenario.route} type="button" disabled={!code || Boolean(busy)}
                  onClick={() => send(scenario)}>
                  {busy === scenario.title ? "Sending request…" : scenario.title}
                  <span aria-hidden="true">→</span>
                  <small>POST {scenario.route}</small>
                </button>
              ))}
            </div>
          </section>
          <section aria-live="polite">
            <h2>Delivery receipt</h2>
            <div className="body">
              {receipt ? (
                <>
                  <div className="status">
                    {receipt.http >= 200 && receipt.http < 300
                      ? "Request succeeded"
                      : receipt.incidentId
                        ? "Local agent acknowledged"
                        : "Delivery unconfirmed"}
                  </div>
                  <dl>
                    <dt>Scenario</dt>
                    <dd>{receipt.scenario}</dd>
                    <dt>HTTP response</dt>
                    <dd>{receipt.http}</dd>
                    <dt>Request</dt>
                    <dd>{receipt.requestId || "—"}</dd>
                    <dt>Agent incident</dt>
                    <dd>{id || "—"}</dd>
                    <dt>Deployed commit</dt>
                    <dd>{receipt.commit?.slice(0, 12) || "—"}</dd>
                  </dl>
                </>
              ) : (
                <p>
                  Send a request to see the controller response and the agent’s
                  incident ID.
                </p>
              )}
            </div>
          </section>
        </div>
        <section className="investigation" aria-live="polite">
          <h2>Agent investigation</h2>
          <div className="body">
            <h3>
              {agent
                ? labels[agent.status] || agent.status
                : id
                  ? "Fetching agent status…"
                  : "Waiting for an incident"}
            </h3>
            {agent?.stage && (
              <p>
                Stage:{" "}
                {
                  {
                    starting: "Starting investigation",
                    logs: "Fetching request logs",
                    source: "Opening the deployed GitHub commit",
                    model: "Analyzing source with the AI model",
                    patch: "Preparing a patch",
                    requestFix:
                      "Waiting for your WhatsApp reply to prepare a fix",
                    review: "Developer review",
                    tests: "Verifying approved fix",
                    complete: "Completed",
                  }[agent.stage]
                }
              </p>
            )}
            {agent?.timeline?.length > 0 && (
              <details open>
                <summary>
                  Investigation timeline ({agent.timeline.length})
                </summary>
                <ol>
                  {agent.timeline.map((step, i) => (
                    <li key={i}>
                      <time dateTime={step.time}>
                        {new Date(step.time).toLocaleTimeString()}
                      </time>
                      {" · "}
                      <strong>{step.component}</strong>
                      {" · "}
                      {step.message}
                    </li>
                  ))}
                </ol>
              </details>
            )}
            {agent?.logs?.length > 0 && (
              <details open>
                <summary>Request logs ({agent.logs.length})</summary>
                <ul>
                  {agent.logs.map((line, i) => (
                    <li key={i}>
                      <code>{line.message}</code>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {agent?.reviewUrl && (
              <p>
                <a href={agent.reviewUrl} target="_blank" rel="noreferrer">
                  Open private patch review ↗
                </a>
              </p>
            )}
            {agent?.diagnosis && <p>{agent.diagnosis}</p>}
            {agent?.result && (
              <p>
                <a href={agent.result} target="_blank" rel="noreferrer">
                  Open GitHub result ↗
                </a>
              </p>
            )}
            {agent?.mergeStatus && <p>Pull request {agent.mergeStatus}.</p>}
            {agent?.status === "waiting" && (
              <p>Review the proposed change in your WhatsApp self-chat.</p>
            )}
            {agent?.status === "failed" && (
              <p>
                Read the exact failure with{" "}
                <code>npm run cloud:status -- {id}</code> in the agent terminal.
              </p>
            )}
          </div>
        </section>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<Bench />);
