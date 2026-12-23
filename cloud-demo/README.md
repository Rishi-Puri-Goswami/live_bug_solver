# Relay orders demo

A standalone MongoDB, Express, React and Node.js test app for a local Live Bug Solver. Select **Walkthrough** for a browser-only rehearsal of an empty-cart incident. For a live run, select **Live**, choose a scenario, enter the presenter code, and click **Run scenario**. The investigation panel shows the next step, reported diagnosis, and available activity, logs, and review links.

| Scenario | Request | Expected after the fix |
| --- | --- | --- |
| Expired coupon | `POST /api/coupons/discount` with `{"code":"EXPIRED"}` | 200 with `percentOff: 0` |
| Partly filled carton | `POST /api/packing/cartons` with `{"items":5,"capacity":4}` | 200 with `cartons: [4,1]` |
| Fractional price | `POST /api/catalog/price` with `{"dollars":"1.25"}` | 200 with `cents: 125` |
| Awaiting first scan | `POST /api/tracking/status` with `{"events":[]}` | 200 with `status: "pending"` |
| Missing checkout note | `POST /api/orders` with `{}` | 201 with an empty order note |
| Empty cart | `POST /api/cart/total` with `{"prices":[]}` | 200 with `totalCents: 0` |
| Unscheduled shipment | `POST /api/shipments/estimate` with `{}` | 200 with `estimatedAt: null` |

The receipt identifies the selected scenario and its incident. Use **Refresh status** to fetch the current incident. After deploying a fix, choose **Run again** to send the same input and verify the response.

## Deploy on Vercel

Publish the contents of this folder as the **root of a separate GitHub repository**. Include the lockfile, route inventory and GitHub workflow. Keep private settings out of the repository. Import that repository into Vercel as a Git-connected Node.js 24 project using the included vercel.json. Use the “Other” preset if prompted. The build produces static React assets in public/ and an Express function for /api/*.

Set these environment variables in the Vercel production project and redeploy after changing them.

| Variable | Value |
| --- | --- |
| MONGODB_URI | Atlas connection URI with database name, e.g. orders_demo. Use a database user with read/write access to this database and configure Atlas network access for your deployment. |
| AGENT_ORIGIN | HTTPS forwarding origin from the agent laptop's ngrok session. Omit paths. |
| AGENT_INGEST_TOKEN | Same private value as the local agent. |
| CLOUD_LOG_TOKEN | Same private value as the local agent's log-reader credential. |
| DEMO_ACCESS_CODE | Presenter code entered in the browser. Use a separate value from the two service credentials. |

Enable Vercel system environment variables for the deployment so VERCEL_GIT_COMMIT_SHA identifies the exact GitHub revision. For a local checkout set DEPLOY_SHA to the full SHA of that same revision. No model key belongs in this app. Keep the production log endpoint reachable from the agent over HTTPS. Vercel deployment protection that intercepts API requests will prevent the agent from reading logs.

## Run locally

Use Node.js 24. Copy .env.example to .env and fill in the values, or use the solver's cloud:setup command before exporting this directory. Install with npm ci, run npm test, then npm run build and npm start. Open http://127.0.0.1:3100. Set AGENT_ORIGIN to http://127.0.0.1:8080 when testing both processes on one machine.

## Delivery contract

Each scenario requires the presenter code as a Bearer token. Each failed request saves request-correlated JSON log lines in MongoDB, then posts its event to AGENT_ORIGIN/v1/events. The backend waits for a durable receipt and retries once using the same event ID. HTTP 500 with an incident ID is expected on the buggy release. HTTP 502 means delivery was unconfirmed, and HTTP 503 indicates a configuration or storage problem. The cloud function finishes all delivery attempts before returning. There is no background resend after both attempts fail.

The agent reads GET /api/logs/:requestId with CLOUD_LOG_TOKEN and verifies the deployed SHA. Logs expire after seven days. The browser polls GET /api/incidents/:id using the presenter code. The server proxies that request to the local agent and exposes progress, diagnosis and the resulting GitHub link. All repository writes and approvals remain with the local solver. Once the fix is merged and Vercel has deployed the new commit, rerun the scenario to check the expected response in the table above.
