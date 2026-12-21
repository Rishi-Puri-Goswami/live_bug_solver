const { IncomingMessage, ServerResponse } = require("node:http");
const { Socket } = require("node:net");
// Dispatch a parsed request through the same exported Express app as the function.
exports.request = async function request(
  app,
  method,
  url,
  { body, token } = {},
) {
  const req = new IncomingMessage(new Socket());
  Object.assign(req, { method, url, body });
  if (token) req.headers.authorization = "Bearer " + token;
  const res = new ServerResponse(req),
    finished = Promise.withResolvers();
  res.end = (data) => {
    finished.resolve(data);
    return res;
  };
  app(req, res);
  const raw = String((await finished.promise) || "");
  return {
    status: res.statusCode,
    body: res.getHeader("content-type")?.includes("json")
      ? JSON.parse(raw)
      : raw,
  };
};
