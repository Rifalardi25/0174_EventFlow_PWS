const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const AppError = require("../../utils/appError");
const {
  parsePositiveIntEnv,
  buildCorsOptions,
  requestIdMiddleware,
  securityHeaders,
  noStoreCache,
  createRateLimiter,
} = require("../../middlewares/security");

function createMockRes() {
  const headers = new Map();
  return {
    headers,
    setHeader(name, value) {
      headers.set(name.toLowerCase(), value);
    },
    getHeader(name) {
      return headers.get(name.toLowerCase());
    },
  };
}

describe("middlewares/security unit tests", () => {
  it("parsePositiveIntEnv mengembalikan nilai valid atau fallback untuk input ilegal", () => {
    const key = "__TEST_EVENTFLOW_INT__";
    const original = process.env[key];

    try {
      delete process.env[key];
      assert.equal(parsePositiveIntEnv(key, 42), 42);

      process.env[key] = " 120 ";
      assert.equal(parsePositiveIntEnv(key, 42), 120);

      process.env[key] = "0";
      assert.equal(parsePositiveIntEnv(key, 42), 42);

      process.env[key] = "-5";
      assert.equal(parsePositiveIntEnv(key, 42), 42);

      process.env[key] = "bukan-angka";
      assert.equal(parsePositiveIntEnv(key, 42), 42);
    } finally {
      if (original === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = original;
      }
    }
  });

  it("buildCorsOptions menonaktifkan credentials saat mode wildcard dan mengizinkan origin apa pun", () => {
    const original = process.env.CORS_ORIGIN;

    try {
      process.env.CORS_ORIGIN = "*";
      const options = buildCorsOptions();
      assert.equal(options.credentials, false);

      let callbackResult = null;
      options.origin("https://sembarang.example.com", (err, allowed) => {
        callbackResult = { err, allowed };
      });

      assert.equal(callbackResult.err, null);
      assert.equal(callbackResult.allowed, true);
    } finally {
      if (original === undefined) {
        delete process.env.CORS_ORIGIN;
      } else {
        process.env.CORS_ORIGIN = original;
      }
    }
  });

  it("buildCorsOptions menerapkan allowlist ketat, normalisasi trailing slash, dan menolak origin asing dengan 403", () => {
    const original = process.env.CORS_ORIGIN;

    try {
      process.env.CORS_ORIGIN =
        " https://app.eventflow.id/ , https://admin.eventflow.id/// ";
      const options = buildCorsOptions();
      assert.equal(options.credentials, true);

      let noOriginRes = null;
      options.origin(undefined, (err, allowed) => {
        noOriginRes = { err, allowed };
      });
      assert.equal(noOriginRes.err, null);
      assert.equal(noOriginRes.allowed, true);

      let allowedRes = null;
      options.origin("https://app.eventflow.id", (err, allowed) => {
        allowedRes = { err, allowed };
      });
      assert.equal(allowedRes.err, null);
      assert.equal(allowedRes.allowed, true);

      let blockedRes = null;
      options.origin("https://evil.example.com", (err, allowed) => {
        blockedRes = { err, allowed };
      });
      assert.ok(blockedRes.err instanceof AppError);
      assert.equal(blockedRes.err.statusCode, 403);
      assert.equal(blockedRes.allowed, undefined);
    } finally {
      if (original === undefined) {
        delete process.env.CORS_ORIGIN;
      } else {
        process.env.CORS_ORIGIN = original;
      }
    }
  });

  it("requestIdMiddleware meneruskan X-Request-Id aman dan mengganti header berbahaya dengan UUID baru", () => {
    const validReq = { headers: { "x-request-id": "req-eventflow-001" } };
    const validRes = createMockRes();
    let validNextCalled = false;

    requestIdMiddleware(validReq, validRes, () => {
      validNextCalled = true;
    });

    assert.equal(validNextCalled, true);
    assert.equal(validReq.requestId, "req-eventflow-001");
    assert.equal(validRes.getHeader("x-request-id"), "req-eventflow-001");

    const unsafeReq = {
      headers: { "x-request-id": "<script>alert(1)</script>\r\nInjected" },
    };
    const unsafeRes = createMockRes();
    requestIdMiddleware(unsafeReq, unsafeRes, () => {});

    assert.notEqual(unsafeReq.requestId, unsafeReq.headers["x-request-id"]);
    assert.match(
      unsafeReq.requestId,
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    );
    assert.equal(unsafeRes.getHeader("x-request-id"), unsafeReq.requestId);
  });

  it("securityHeaders memasang header keamanan dasar dan hanya mengirim HSTS saat produksi HTTPS", () => {
    const originalEnv = process.env.NODE_ENV;

    try {
      process.env.NODE_ENV = "development";
      const devRes = createMockRes();
      securityHeaders({ headers: {}, secure: false }, devRes, () => {});
      assert.equal(devRes.getHeader("x-content-type-options"), "nosniff");
      assert.equal(devRes.getHeader("x-frame-options"), "DENY");
      assert.equal(devRes.getHeader("referrer-policy"), "no-referrer");
      assert.equal(devRes.getHeader("strict-transport-security"), undefined);

      process.env.NODE_ENV = "production";
      const prodHttpRes = createMockRes();
      securityHeaders(
        { headers: { "x-forwarded-proto": "http" }, secure: false },
        prodHttpRes,
        () => {}
      );
      assert.equal(
        prodHttpRes.getHeader("strict-transport-security"),
        undefined
      );

      const prodHttpsRes = createMockRes();
      securityHeaders(
        { headers: { "x-forwarded-proto": "https, http" }, secure: false },
        prodHttpsRes,
        () => {}
      );
      assert.equal(
        prodHttpsRes.getHeader("strict-transport-security"),
        "max-age=31536000; includeSubDomains"
      );
    } finally {
      if (originalEnv === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = originalEnv;
      }
    }
  });

  it("noStoreCache memasang Cache-Control no-store dan Pragma no-cache", () => {
    const res = createMockRes();
    let nextCalled = false;

    noStoreCache({}, res, () => {
      nextCalled = true;
    });

    assert.equal(nextCalled, true);
    assert.ok(res.getHeader("cache-control").includes("no-store"));
    assert.equal(res.getHeader("pragma"), "no-cache");
  });

  it("createRateLimiter membatasi per IP, mengirim 429 + Retry-After, dan menjaga batas maxEntries", () => {
    const limiter = createRateLimiter({
      windowMs: 60000,
      max: 2,
      maxEntries: 2,
      message: "Batas uji tercapai",
    });

    const invoke = (ip) => {
      const res = createMockRes();
      let capturedErr = null;
      limiter({ ip, socket: {} }, res, (err) => {
        capturedErr = err || null;
      });
      return { res, err: capturedErr };
    };

    const r1 = invoke("10.0.0.1");
    assert.equal(r1.err, null);
    assert.equal(r1.res.getHeader("x-ratelimit-limit"), "2");
    assert.equal(r1.res.getHeader("x-ratelimit-remaining"), "1");

    const r2 = invoke("10.0.0.1");
    assert.equal(r2.err, null);
    assert.equal(r2.res.getHeader("x-ratelimit-remaining"), "0");

    const r3 = invoke("10.0.0.1");
    assert.ok(r3.err instanceof AppError);
    assert.equal(r3.err.statusCode, 429);
    assert.equal(r3.err.message, "Batas uji tercapai");
    assert.ok(Number(r3.res.getHeader("retry-after")) >= 1);

    const otherIp = invoke("10.0.0.2");
    assert.equal(otherIp.err, null);
    assert.equal(otherIp.res.getHeader("x-ratelimit-remaining"), "1");

    const thirdIp = invoke("10.0.0.3");
    assert.equal(thirdIp.err, null);
    assert.equal(thirdIp.res.getHeader("x-ratelimit-remaining"), "1");
  });
});
