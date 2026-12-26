const { URL } = require("url");

const DEFAULT_TIMEOUT_MS = 15000;

function normalizeBaseUrl(rawUrl) {
  if (typeof rawUrl !== "string" || rawUrl.trim() === "") {
    throw new Error("URL target smoke test tidak boleh kosong");
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error(`Format URL tidak valid: ${rawUrl}`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(
      `Protokol URL harus http atau https, diterima: ${parsed.protocol}`
    );
  }

  return parsed.toString().replace(/\/+$/g, "");
}

async function fetchWithTimeout(url, timeoutMs, fetchImpl) {
  const startedAt = Date.now();
  const res = await fetchImpl(url, {
    method: "GET",
    headers: {
      Accept: "application/json, text/html;q=0.9",
      "X-Request-Id": `smoke-eventflow-${startedAt}`,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });

  const text = await res.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  return {
    status: res.status,
    headers: res.headers,
    text,
    json,
    durationMs: Date.now() - startedAt,
  };
}

async function runProbe(name, fn) {
  const startedAt = Date.now();
  try {
    const details = await fn();
    return {
      name,
      ok: true,
      durationMs:
        details && typeof details.durationMs === "number"
          ? details.durationMs
          : Date.now() - startedAt,
      status: details ? details.status : null,
      detail: details ? details.detail : "ok",
    };
  } catch (err) {
    return {
      name,
      ok: false,
      durationMs: Date.now() - startedAt,
      status: null,
      error: err.message,
    };
  }
}

async function runSmokeChecks(
  rawBaseUrl,
  { timeoutMs = DEFAULT_TIMEOUT_MS, fetchImpl = fetch } = {}
) {
  const baseUrl = normalizeBaseUrl(rawBaseUrl);
  const expectedOrigin = new URL(baseUrl).origin;
  const startedAt = Date.now();

  const probes = [
    [
      "GET / (service info dan security headers)",
      async () => {
        const res = await fetchWithTimeout(`${baseUrl}/`, timeoutMs, fetchImpl);
        if (res.status !== 200 || !res.json || res.json.success !== true) {
          throw new Error(`Status/body root tidak valid (${res.status})`);
        }
        if (
          res.json.data?.health !== "/api/health" ||
          res.json.data?.docs !== "/api-docs" ||
          res.json.data?.openapi !== "/api-docs.json"
        ) {
          throw new Error("Tautan health/docs/openapi pada root tidak lengkap");
        }
        if (res.headers.get("x-powered-by") !== null) {
          throw new Error("Header x-powered-by masih terekspos");
        }
        if (res.headers.get("x-content-type-options") !== "nosniff") {
          throw new Error("Header x-content-type-options bukan nosniff");
        }
        if (res.headers.get("x-frame-options") !== "DENY") {
          throw new Error("Header x-frame-options bukan DENY");
        }
        if (!res.headers.get("x-request-id")) {
          throw new Error("Header x-request-id tidak ditemukan");
        }
        return {
          status: res.status,
          durationMs: res.durationMs,
          detail: res.json.data.service || "ok",
        };
      },
    ],
    [
      "GET /api/health (koneksi Express dan PostgreSQL)",
      async () => {
        const res = await fetchWithTimeout(
          `${baseUrl}/api/health`,
          timeoutMs,
          fetchImpl
        );
        if (
          res.status !== 200 ||
          !res.json ||
          res.json.success !== true ||
          res.json.data?.status !== "ok"
        ) {
          throw new Error(`Health check gagal (${res.status})`);
        }
        return {
          status: res.status,
          durationMs: res.durationMs,
          detail: `env=${res.json.data.environment || "unknown"}`,
        };
      },
    ],
    [
      "GET /api-docs (Swagger UI HTML bebas rate limit)",
      async () => {
        const res = await fetchWithTimeout(
          `${baseUrl}/api-docs`,
          timeoutMs,
          fetchImpl
        );
        const contentType = res.headers.get("content-type") || "";
        if (res.status !== 200 || !contentType.includes("text/html")) {
          throw new Error(`Swagger UI tidak merender HTML (${res.status})`);
        }
        if (
          !res.text.includes("SwaggerUIBundle") ||
          !res.text.includes("/api-docs.json")
        ) {
          throw new Error("Inisialisasi SwaggerUIBundle tidak ditemukan");
        }
        if (res.headers.get("x-ratelimit-limit") !== null) {
          throw new Error("Rute /api-docs seharusnya tidak terkena rate limit");
        }
        return {
          status: res.status,
          durationMs: res.durationMs,
          detail: "html-ready",
        };
      },
    ],
    [
      "GET /api-docs.json (OpenAPI 3.0.3, 37 operasi, server origin dinamis)",
      async () => {
        const res = await fetchWithTimeout(
          `${baseUrl}/api-docs.json`,
          timeoutMs,
          fetchImpl
        );
        if (res.status !== 200 || !res.json || res.json.openapi !== "3.0.3") {
          throw new Error(`Spesifikasi OpenAPI 3.0.3 tidak valid (${res.status})`);
        }
        const pathEntries = Object.entries(res.json.paths || {});
        const operationCount = pathEntries.reduce(
          (acc, [, item]) => acc + Object.keys(item || {}).length,
          0
        );
        if (pathEntries.length !== 27 || operationCount !== 37) {
          throw new Error(
            `Jumlah path/operasi tidak sesuai (${pathEntries.length} path, ${operationCount} operasi)`
          );
        }
        const serverUrl = res.json.servers?.[0]?.url;
        if (!serverUrl || new URL(serverUrl).origin !== expectedOrigin) {
          throw new Error(
            `Origin server OpenAPI (${serverUrl}) tidak cocok dengan target (${expectedOrigin})`
          );
        }
        return {
          status: res.status,
          durationMs: res.durationMs,
          detail: `paths=${pathEntries.length}, ops=${operationCount}`,
        };
      },
    ],
    [
      "GET /api/categories (baca katalog kategori dengan paginasi)",
      async () => {
        const res = await fetchWithTimeout(
          `${baseUrl}/api/categories?limit=5`,
          timeoutMs,
          fetchImpl
        );
        if (
          res.status !== 200 ||
          !res.json ||
          res.json.success !== true ||
          !Array.isArray(res.json.data) ||
          res.json.meta?.current_page !== 1
        ) {
          throw new Error(`Respons daftar kategori tidak valid (${res.status})`);
        }
        return {
          status: res.status,
          durationMs: res.durationMs,
          detail: `items=${res.json.data.length}`,
        };
      },
    ],
    [
      "GET /api/events (baca katalog publik tanpa kebocoran status draft)",
      async () => {
        const res = await fetchWithTimeout(
          `${baseUrl}/api/events?limit=5`,
          timeoutMs,
          fetchImpl
        );
        if (
          res.status !== 200 ||
          !res.json ||
          res.json.success !== true ||
          !Array.isArray(res.json.data)
        ) {
          throw new Error(`Respons katalog event tidak valid (${res.status})`);
        }
        const leakedDraft = res.json.data.some((ev) => ev.status === "draft");
        if (leakedDraft) {
          throw new Error("Terdeteksi kebocoran event berstatus draft ke tamu publik");
        }
        return {
          status: res.status,
          durationMs: res.durationMs,
          detail: `items=${res.json.data.length}`,
        };
      },
    ],
    [
      "GET /api/auth/me tanpa token (penolakan 401 dan header no-store)",
      async () => {
        const res = await fetchWithTimeout(
          `${baseUrl}/api/auth/me`,
          timeoutMs,
          fetchImpl
        );
        const cacheControl = res.headers.get("cache-control") || "";
        if (res.status !== 401 || !res.json || res.json.success !== false) {
          throw new Error(`Rute privat seharusnya mengembalikan 401 (${res.status})`);
        }
        if (!cacheControl.includes("no-store")) {
          throw new Error("Header Cache-Control no-store hilang pada rute privat");
        }
        return {
          status: res.status,
          durationMs: res.durationMs,
          detail: "auth-guard-active",
        };
      },
    ],
    [
      "GET /api/__smoke_not_found__ (respons 404 JSON konsisten)",
      async () => {
        const res = await fetchWithTimeout(
          `${baseUrl}/api/__smoke_not_found__`,
          timeoutMs,
          fetchImpl
        );
        if (res.status !== 404 || !res.json || res.json.success !== false) {
          throw new Error(`Handler 404 JSON tidak konsisten (${res.status})`);
        }
        return {
          status: res.status,
          durationMs: res.durationMs,
          detail: "not-found-json-ok",
        };
      },
    ],
  ];

  const checks = [];
  for (const [name, fn] of probes) {
    checks.push(await runProbe(name, fn));
  }

  const passed = checks.filter((c) => c.ok).length;
  const failed = checks.length - passed;

  return {
    ok: failed === 0,
    baseUrl,
    totalDurationMs: Date.now() - startedAt,
    passed,
    failed,
    checks,
  };
}

async function main() {
  const cliTarget = process.argv[2] || process.env.SMOKE_BASE_URL || "";

  if (cliTarget.trim() !== "") {
    const result = await runSmokeChecks(cliTarget);
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.ok ? 0 : 1);
  }

  const app = require("../index");
  const db = require("../models");
  const server = app.listen(0, "127.0.0.1");

  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const localUrl = `http://127.0.0.1:${server.address().port}`;
    const result = await runSmokeChecks(localUrl);
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.ok ? 0 : 1;
  } finally {
    if (typeof server.closeAllConnections === "function") {
      server.closeAllConnections();
    }
    await new Promise((resolve) => server.close(resolve));
    await db.sequelize.close();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error("Smoke test gagal dijalankan:", err.message);
    process.exit(1);
  });
}

module.exports = {
  normalizeBaseUrl,
  runSmokeChecks,
};
