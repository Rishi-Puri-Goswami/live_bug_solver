import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";

const scenarios = [
  { title: "Expired coupon", detail: "Apply an expired coupon. The discount should be 0%.", route: "/api/coupons/discount", body: { code: "EXPIRED" } },
  { title: "Partly filled carton", detail: "Pack five items into cartons of four. The cartons should hold four items and one item.", route: "/api/packing/cartons", body: { items: 5, capacity: 4 } },
  { title: "Fractional price", detail: "Convert a catalog price of $1.25 to 125 cents.", route: "/api/catalog/price", body: { dollars: "1.25" } },
  { title: "Awaiting first scan", detail: "Track a parcel before its first scan. Its status should be pending.", route: "/api/tracking/status", body: { events: [] } },
  { title: "Empty cart", detail: "Calculate a total with no items.", route: "/api/cart/total", body: { prices: [] } },
  { title: "Unscheduled shipment", detail: "Ask for an estimate before a date is set.", route: "/api/shipments/estimate", body: {} },
  { title: "Missing checkout note", detail: "Place an order without a delivery note.", route: "/api/orders", body: {} },
];
const steps = ["Send request", "Investigate", "Review fix", "Test & publish"];
const walkthrough = [
  { step: 0, title: "An empty cart reached checkout", next: "The total should be zero. In this example the cart controller throws an error and sends the incident to the agent." },
  { step: 1, title: "Codex found the cause", next: "The logs show zero items. The cart adds prices without a starting value, so the sum fails on an empty list. The developer replies “Fix it” in WhatsApp." },
  { step: 2, title: "The developer reviews the proposal", next: "Codex proposes starting the sum at zero and adding an empty-cart test. The developer checks the change and approves testing and opening a pull request." },
  { step: 3, title: "The tested fix is ready to merge", next: "In this example the regression fails on the original code, passes after the fix, and the route suite passes. The agent opens a pull request. After merge and deployment, the developer reruns the same request to verify a zero total." },
];

function describe(receipt, agent, busy, error) {
  if (busy) return { step: 0, title: "Sending the request", next: "Waiting for the Orders API to respond." };
  if (!receipt) return { step: -1, title: error ? "Request could not be sent" : "Ready for a request", next: error || "Choose a scenario and run it to see what happens." };
  if (receipt.http >= 200 && receipt.http < 300)
    return { step: 0, title: "The request succeeded", next: "The deployed code handled this scenario. You can inspect the response below or try another scenario." };
  if (!receipt.incidentId)
    return { step: 0, title: receipt.http === 401 ? "Check your access code" : "Incident delivery unconfirmed", next: receipt.http === 401 ? "Enter the demo’s presenter code and run the scenario again." : receipt.error || "The server did not return an incident ID." };
  if (!agent) return { step: 0, title: "The agent received the error", next: "The API returned an error and the local agent saved the incident. Waiting for its first update." };
  if (agent.status === "failed") return { step: -1, title: "The investigation stopped", next: "Check the latest activity and the failure notification in WhatsApp before retrying." };
  if (agent.mergeStatus === "merged") return { step: 3, title: "The pull request was merged", next: "Once the new commit is deployed, run this scenario again to verify the response." };
  if (agent.mergeStatus === "closed") return { step: 3, title: "The pull request was closed", next: "Open the GitHub result to see the discussion." };
  if (agent.status === "done") return { step: 3, title: agent.result?.includes("/pull/") ? "Pull request opened" : "Investigation complete", next: agent.result ? "Open the GitHub result for the latest outcome." : "Check the final update in the activity log or WhatsApp." };
  if (agent.status === "waiting") return { step: 2, title: "Your approval is needed", next: "Open the private review to inspect the proposed change, or reply to the proposal in WhatsApp." };
  if (agent.status === "diagnosed") return { step: 1, title: "Codex found a cause", next: "Read the diagnosis below. Reply “Fix it” to the diagnosis in WhatsApp to request a proposed change." };
  if (agent.stage === "tests") return { step: 3, title: "Checking the approved fix", next: "Follow the baseline regression and patched tests in the activity log." };
  if (agent.status === "decided") return { step: 2, title: "Decision received", next: "The agent is processing the developer’s instruction." };
  if (agent.stage === "patch") return { step: 2, title: "Preparing a proposed fix", next: "Codex is drafting the change and its regression test for review." };
  const stageTitles = { logs: "Reading the request logs", source: "Opening the deployed code", model: "Analyzing the error", starting: "Starting the investigation" };
  return { step: 1, title: stageTitles[agent.stage] || (agent.status === "queued" ? "Incident queued" : "Investigation in progress"), next: "Updates from the local agent appear here automatically." };
}

function Progress({ view }) {
  return <div className="progress">
    <ol aria-label="Incident workflow">{steps.map((name, i) => <li key={name} aria-current={view.step === i ? "step" : undefined}><span className="dot" aria-hidden="true" />{name}</li>)}</ol>
    <div role="status"><h3>{view.title}</h3><p>{view.next}</p></div>
  </div>;
}

function Evidence({ receipt, agent }) {
  if (!receipt) return null;
  const { scenario, http, ...response } = receipt;
  return <div className="evidence">
    {agent?.diagnosis && <div className="diagnosis"><h3>What Codex found</h3><p>{agent.diagnosis}</p></div>}
    {agent?.reviewUrl && <a className="action-link" href={agent.reviewUrl} target="_blank" rel="noreferrer">Review proposed fix ↗</a>}
    {agent?.result && <a className="action-link" href={agent.result} target="_blank" rel="noreferrer">Open GitHub result ↗</a>}
    {agent?.status === "failed" && <p>Read the failure in the agent terminal with <code>npm run cloud:status -- {receipt.incidentId}</code>.</p>}
    {agent?.timeline?.length > 0 && <details open><summary>Agent activity ({agent.timeline.length})</summary><ol className="events">{agent.timeline.map((s, i) => <li key={i}><time>{new Date(s.time).toLocaleTimeString()}</time><span><strong>{s.component}</strong> · {s.message}</span></li>)}</ol></details>}
    {agent?.logs?.length > 0 && <details><summary>Server logs ({agent.logs.length})</summary><ul>{agent.logs.map((l, i) => <li key={i}><code>{l.message}</code></li>)}</ul></details>}
    <details><summary>Request and response <span className="http">HTTP {http}</span></summary><p>{scenario.title}</p><pre>POST {scenario.route}{"\n"}{JSON.stringify(scenario.body)}{"\n\n"}{JSON.stringify(response, null, 2)}</pre></details>
  </div>;
}

function Workspace() {
  const [mode, setMode] = useState("Live");
  const [example, setExample] = useState(0);
  const [scenario, setScenario] = useState(scenarios[0]);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [agent, setAgent] = useState(null);
  const [error, setError] = useState("");
  const [pollError, setPollError] = useState("");
  const [refreshCount, setRefreshCount] = useState(0);
  useEffect(() => {
    if (!receipt?.incidentId || mode !== "Live") return;
    const controller = new AbortController();
    let timer;
    async function poll() {
      try {
        const r = await fetch("/api/incidents/" + receipt.incidentId, { headers: { authorization: "Bearer " + code }, signal: controller.signal });
        if (!r.ok) throw Error();
        const data = await r.json();
        if (controller.signal.aborted) return;
        setAgent(data);
        setPollError("");
        if (data.mergeStatus || (data.status === "done" && data.result?.includes("/issues/"))) return;
      } catch {
        if (controller.signal.aborted) return;
        setPollError("Live updates are unavailable. Check the access code and agent tunnel. Reconnecting…");
      }
      timer = setTimeout(poll, 3500);
    }
    poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [receipt, code, mode, refreshCount]);

  async function run(event) {
    event.preventDefault();
    setBusy(true);
    setReceipt(null);
    setAgent(null);
    setError("");
    setPollError("");
    try {
      const r = await fetch(scenario.route, { method: "POST", headers: { "Content-Type": "application/json", authorization: "Bearer " + code }, body: JSON.stringify(scenario.body) });
      const data = await r.json();
      setReceipt({ ...data, http: r.status, scenario });
    } catch {
      setError("The Orders API did not return a readable response. Check the demo server and try again.");
    } finally {
      setBusy(false);
    }
  }

  const live = mode === "Live";
  return <>
    <header><div className="wrap nav"><b><span aria-hidden="true">≋</span> Relay</b><span className="service">Orders service</span></div></header>
    <main className="wrap">
      <div className="heading"><div><h1>Live bug solver</h1><p>Follow a backend error from the first request to a reviewed fix.</p></div>
        <div className="modes" role="group" aria-label="Demo mode">{["Live", "Walkthrough"].map(m => <button type="button" aria-pressed={mode === m} key={m} onClick={() => setMode(m)}>{m}</button>)}</div>
      </div>
      <div className="grid">
        <section className="panel"><h2>{live ? "Run a scenario" : "Guided walkthrough"}</h2>
          {live ? <form onSubmit={run}>
            <label className="scenario-label" htmlFor="scenario">Choose a request</label>
            <select id="scenario" disabled={busy} value={scenario.route} aria-describedby="scenario-detail"
              onChange={event => setScenario(scenarios.find(item => item.route === event.target.value))}>
              {scenarios.map(item => <option key={item.route} value={item.route}>{item.title}</option>)}
            </select>
            <p id="scenario-detail">{scenario.detail}</p>
            <label className="code-label" htmlFor="code">Demo access code</label>
            <input id="code" type="password" autoComplete="off" required value={code} onChange={e => setCode(e.target.value)} />
            <button className="primary" disabled={busy || !code.trim()}>{busy ? "Sending…" : receipt?.scenario === scenario ? "Run again" : "Run scenario"} <span aria-hidden="true">→</span></button>
          </form> : <div className="pad"><h3>Empty cart</h3><p>Step through a sample incident. This walkthrough runs entirely in your browser.</p><div className="controls">
            <button onClick={() => setExample(example - 1)} disabled={!example}>Back</button>
            <button className="primary" onClick={() => setExample((example + 1) % walkthrough.length)}>{example === walkthrough.length - 1 ? "Start again" : "Next step →"}</button>
          </div></div>}
        </section>
        <section className="panel"><h2>{live ? "Live investigation" : "Example investigation"}</h2><div className="pad">
          {live && receipt && <div className="receipt-heading"><p className="subject">{receipt.scenario.title} · HTTP {receipt.http}</p>
            {receipt.incidentId && <button type="button" onClick={() => setRefreshCount(count => count + 1)}>Refresh status</button>}
          </div>}
          <Progress view={live ? describe(receipt, agent, busy, error) : walkthrough[example]} />
          {live && pollError && <p role="alert" className="error">{pollError}</p>}
          {live && <Evidence receipt={receipt} agent={agent} />}
        </div></section>
      </div>
    </main>
  </>;
}
createRoot(document.getElementById("root")).render(<Workspace />);
