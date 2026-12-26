process.env.AUTH_RATE_LIMIT_MAX = "200";
process.env.API_RATE_LIMIT_MAX = "1000";

const app = require("../../../index");
const db = require("../../../models");

async function startTestServer() {
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function requestJson(
    path,
    { method = "GET", token = null, body = undefined, headers = {} } = {}
  ) {
    const reqHeaders = { ...headers };
    if (token) {
      reqHeaders.Authorization = `Bearer ${token}`;
    }

    const fetchOptions = {
      method,
      headers: reqHeaders,
    };

    if (body !== undefined) {
      reqHeaders["Content-Type"] = "application/json";
      fetchOptions.body = JSON.stringify(body);
    }

    const res = await fetch(`${baseUrl}${path}`, fetchOptions);
    const rawText = await res.text();
    let parsedBody = null;
    if (rawText) {
      try {
        parsedBody = JSON.parse(rawText);
      } catch {
        parsedBody = rawText;
      }
    }

    return {
      status: res.status,
      headers: res.headers,
      body: parsedBody,
    };
  }

  async function close() {
    if (typeof server.closeAllConnections === "function") {
      server.closeAllConnections();
    }
    await new Promise((resolve) => server.close(resolve));
    await db.sequelize.close();
  }

  return {
    baseUrl,
    requestJson,
    close,
    db,
  };
}

module.exports = {
  startTestServer,
};
