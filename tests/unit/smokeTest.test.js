const http = require("http");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { buildOpenApiSpec } = require("../../docs/openapi");
const { normalizeBaseUrl, runSmokeChecks } = require("../../scripts/smokeTest");

function startMockServer(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, "127.0.0.1", () => {
      const baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve({
        baseUrl,
        close: () =>
          new Promise((done) => {
            if (typeof server.closeAllConnections === "function") {
              server.closeAllConnections();
            }
            server.close(done);
          }),
      });
    });
  });
}

function createStandardHandler({ leakDraft = false, omitNoStore = false } = {}) {
  return (req, res) => {
    const urlPath = (req.url || "/").split("?")[0];
    const origin = `http://${req.headers.host}`;

    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("X-Request-Id", req.headers["x-request-id"] || "mock-req-id");

    if (urlPath === "/") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(
        JSON.stringify({
          success: true,
          data: {
            service: "EventFlow API",
            health: "/api/health",
            docs: "/api-docs",
            openapi: "/api-docs.json",
          },
        })
      );
    }

    if (urlPath === "/api/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(
        JSON.stringify({
          success: true,
          data: { status: "ok", environment: "test" },
        })
      );
    }

    if (urlPath === "/api-docs") {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(
        "<script>SwaggerUIBundle({ url: '/api-docs.json' });</script>"
      );
    }

    if (urlPath === "/api-docs.json") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(buildOpenApiSpec(origin)));
    }

    if (urlPath === "/api/categories") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(
        JSON.stringify({
          success: true,
          data: [],
          meta: { current_page: 1 },
        })
      );
    }

    if (urlPath === "/api/events") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(
        JSON.stringify({
          success: true,
          data: leakDraft ? [{ id: "1", status: "draft" }] : [{ id: "1", status: "open" }],
        })
      );
    }

    if (urlPath === "/api/auth/me") {
      if (!omitNoStore) {
        res.setHeader("Cache-Control", "no-store, private");
      }
      res.writeHead(401, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ success: false, message: "Unauthorized" }));
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ success: false, message: "Not found" }));
  };
}

describe("scripts/smokeTest unit tests", () => {
  it("normalizeBaseUrl menormalkan trailing slash dan menolak URL atau protokol tidak sah", () => {
    assert.equal(
      normalizeBaseUrl("  https://eventflow.vercel.app///  "),
      "https://eventflow.vercel.app"
    );
    assert.equal(
      normalizeBaseUrl("http://localhost:3000/"),
      "http://localhost:3000"
    );
    assert.throws(() => normalizeBaseUrl(""), /kosong/i);
    assert.throws(() => normalizeBaseUrl("bukan-url"), /tidak valid/i);
    assert.throws(() => normalizeBaseUrl("ftp://eventflow.id"), /http atau https/i);
  });

  it("runSmokeChecks meluluskan seluruh 8 titik uji baca-saja terhadap server sehat", async () => {
    const mock = await startMockServer(createStandardHandler());
    try {
      const result = await runSmokeChecks(mock.baseUrl);
      assert.equal(result.ok, true);
      assert.equal(result.passed, 8);
      assert.equal(result.failed, 0);
      assert.equal(result.checks.length, 8);
    } finally {
      await mock.close();
    }
  });

  it("runSmokeChecks mendeteksi kebocoran draft dan hilangnya header no-store sebagai kegagalan", async () => {
    const brokenMock = await startMockServer(
      createStandardHandler({ leakDraft: true, omitNoStore: true })
    );
    try {
      const result = await runSmokeChecks(brokenMock.baseUrl);
      assert.equal(result.ok, false);
      assert.equal(result.passed, 6);
      assert.equal(result.failed, 2);

      const failedChecks = result.checks.filter((c) => !c.ok);
      assert.ok(failedChecks.some((c) => c.error.includes("draft")));
      assert.ok(failedChecks.some((c) => c.error.includes("no-store")));
    } finally {
      await brokenMock.close();
    }
  });
});
