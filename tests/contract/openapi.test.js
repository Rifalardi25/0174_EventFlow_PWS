const fs = require("fs");
const path = require("path");
const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const app = require("../../index");
const db = require("../../models");
const { buildPaginationMeta } = require("../../utils/validator");

const ROOT_DIR = path.resolve(__dirname, "../..");

const ROUTE_FILES = [
  ["index.js", ""],
  ["routes/index.js", "/api"],
  ["routes/authRoutes.js", "/api/auth"],
  ["routes/categoryRoutes.js", "/api/categories"],
  ["routes/eventRoutes.js", "/api/events"],
  ["routes/announcementRoutes.js", "/api/events/:eventId/announcements"],
  ["routes/registrationRoutes.js", "/api/registrations"],
  ["routes/userRoutes.js", "/api/users"],
  ["routes/dashboardRoutes.js", "/api/dashboard"],
  ["routes/assistantRoutes.js", "/api/assistant"],
];

function resolvePointer(spec, pointer) {
  if (typeof pointer !== "string" || !pointer.startsWith("#/")) {
    return undefined;
  }

  return pointer
    .slice(2)
    .split("/")
    .reduce(
      (acc, segment) =>
        acc && acc[segment] !== undefined ? acc[segment] : undefined,
      spec
    );
}

function collectExpressRoutes() {
  const expressRoutes = new Set();
  const routeRegex =
    /\b(?:app|router)\.(get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]/g;

  for (const [relativeFile, prefix] of ROUTE_FILES) {
    const source = fs.readFileSync(path.join(ROOT_DIR, relativeFile), "utf8");
    for (const match of source.matchAll(routeRegex)) {
      const method = match[1].toUpperCase();
      const subPath = match[2];
      const rawFull =
        prefix === "" ? subPath : subPath === "/" ? prefix : prefix + subPath;
      const normalized = rawFull.replace(
        /:([a-zA-Z0-9_]+)/g,
        (_, paramName) => `{${paramName}}`
      );
      expressRoutes.add(`${method} ${normalized}`);
    }
  }

  return expressRoutes;
}

describe("Kontrak HTTP root, Swagger UI, dan paritas spesifikasi OpenAPI 3.0.3", () => {
  let server;
  let baseUrl;
  let cachedSpec;

  before(async () => {
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    const res = await fetch(`${baseUrl}/api-docs.json`);
    assert.equal(res.status, 200);
    cachedSpec = await res.json();
  });

  after(async () => {
    if (server) {
      if (typeof server.closeAllConnections === "function") {
        server.closeAllConnections();
      }
      await new Promise((resolve) => server.close(resolve));
    }
    await db.sequelize.close();
  });

  it("GET / mengembalikan informasi layanan, tautan dokumentasi, dan header keamanan", async () => {
    const res = await fetch(`${baseUrl}/`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.success, true);
    assert.equal(body.data.health, "/api/health");
    assert.equal(body.data.docs, "/api-docs");
    assert.equal(body.data.openapi, "/api-docs.json");
    assert.equal(res.headers.get("x-powered-by"), null);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.ok(res.headers.get("x-request-id"));
  });

  it("GET /api-docs merender Swagger UI HTML tanpa terkena rate limiter", async () => {
    const res = await fetch(`${baseUrl}/api-docs`);
    const html = await res.text();

    assert.equal(res.status, 200);
    assert.ok((res.headers.get("content-type") || "").includes("text/html"));
    assert.equal(res.headers.get("x-ratelimit-limit"), null);
    assert.ok(html.includes("SwaggerUIBundle"));
    assert.ok(html.includes("/api-docs.json"));
    assert.ok(html.includes("persistAuthorization: true"));
  });

  it("GET /api-docs.json menggunakan OpenAPI 3.0.3 dengan URL server aktif dinamis dan bearerAuth", async () => {
    const res = await fetch(`${baseUrl}/api-docs.json`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("x-ratelimit-limit"), null);
    assert.equal(cachedSpec.openapi, "3.0.3");
    assert.equal(cachedSpec.servers[0].url, baseUrl);
    assert.equal(cachedSpec.components.securitySchemes.bearerAuth.type, "http");
    assert.equal(
      cachedSpec.components.securitySchemes.bearerAuth.scheme,
      "bearer"
    );
  });

  it("Seluruh referensi $ref dan parameter path di spesifikasi OpenAPI valid tanpa tautan rusak", () => {
    const brokenRefs = [];
    const walk = (node) => {
      if (!node || typeof node !== "object") {
        return;
      }
      if (Array.isArray(node)) {
        node.forEach(walk);
        return;
      }
      for (const [key, value] of Object.entries(node)) {
        if (key === "$ref") {
          if (resolvePointer(cachedSpec, value) === undefined) {
            brokenRefs.push(value);
          }
        } else {
          walk(value);
        }
      }
    };
    walk(cachedSpec);
    assert.deepEqual(brokenRefs, []);

    const missingPathParams = [];
    for (const [pathKey, pathItem] of Object.entries(cachedSpec.paths)) {
      const expectedParams = [...pathKey.matchAll(/\{([^}]+)\}/g)].map(
        (m) => m[1]
      );
      for (const [method, operation] of Object.entries(pathItem)) {
        const resolvedParams = (operation.parameters || [])
          .map((p) => (p.$ref ? resolvePointer(cachedSpec, p.$ref) : p))
          .filter(Boolean);

        for (const paramName of expectedParams) {
          const found = resolvedParams.some(
            (p) =>
              p.in === "path" && p.name === paramName && p.required === true
          );
          if (!found) {
            missingPathParams.push(`${method.toUpperCase()} ${pathKey}:${paramName}`);
          }
        }
      }
    }
    assert.deepEqual(missingPathParams, []);
  });

  it("Memiliki paritas penuh dua arah antara seluruh 38 rute Express dan spesifikasi OpenAPI", () => {
    const expressRoutes = collectExpressRoutes();
    const openApiRoutes = new Set();
    const usedTags = new Set();

    for (const [pathKey, pathItem] of Object.entries(cachedSpec.paths)) {
      for (const [method, operation] of Object.entries(pathItem)) {
        openApiRoutes.add(`${method.toUpperCase()} ${pathKey}`);
        (operation.tags || []).forEach((tag) => usedTags.add(tag));
      }
    }

    const undocumented = [...expressRoutes].filter((r) => !openApiRoutes.has(r));
    const extraInSpec = [...openApiRoutes].filter((r) => !expressRoutes.has(r));
    const unusedTags = cachedSpec.tags
      .map((t) => t.name)
      .filter((name) => !usedTags.has(name));

    assert.equal(expressRoutes.size, 38);
    assert.equal(openApiRoutes.size, 38);
    assert.deepEqual(undocumented, []);
    assert.deepEqual(extraInSpec, []);
    assert.deepEqual(unusedTags, []);
  });

  it("Skema PaginationMeta pada OpenAPI selaras persis dengan kunci keluaran buildPaginationMeta", () => {
    const schemaKeys = Object.keys(
      cachedSpec.components.schemas.PaginationMeta.properties
    ).sort();
    const runtimeKeys = Object.keys(buildPaginationMeta(10, 1, 10)).sort();

    assert.deepEqual(schemaKeys, runtimeKeys);
  });

  it("Mendeklarasikan optional auth pada empat endpoint baca Events dan Announcements", () => {
    const optionalAuthPaths = [
      "/api/events",
      "/api/events/{id}",
      "/api/events/{eventId}/announcements",
      "/api/events/{eventId}/announcements/{announcementId}",
    ];

    for (const pathKey of optionalAuthPaths) {
      const security = cachedSpec.paths[pathKey]?.get?.security;
      assert.ok(Array.isArray(security), `security hilang pada GET ${pathKey}`);
      assert.ok(
        security.some((item) => Object.keys(item).length === 0),
        `opsi tamu {} hilang pada GET ${pathKey}`
      );
      assert.ok(
        security.some((item) => Array.isArray(item.bearerAuth)),
        `opsi bearerAuth hilang pada GET ${pathKey}`
      );
    }
  });
}); 