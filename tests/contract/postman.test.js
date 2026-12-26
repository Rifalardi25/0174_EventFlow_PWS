const fs = require("fs");
const path = require("path");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { buildOpenApiSpec } = require("../../docs/openapi");

const ROOT_DIR = path.resolve(__dirname, "../..");
const COLLECTION_FILE = path.join(
  ROOT_DIR,
  "postman",
  "EventFlow.postman_collection.json"
);
const LOCAL_ENV_FILE = path.join(
  ROOT_DIR,
  "postman",
  "EventFlow.local.postman_environment.json"
);
const PROD_ENV_FILE = path.join(
  ROOT_DIR,
  "postman",
  "EventFlow.production.postman_environment.json"
);

function readJsonWithoutBom(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  assert.equal(
    raw.charCodeAt(0) === 0xfeff,
    false,
    `Berkas ${path.basename(filePath)} tidak boleh mengandung UTF-8 BOM`
  );
  return { raw, data: JSON.parse(raw) };
}

function flattenRequests(items, acc = []) {
  for (const item of items || []) {
    if (Array.isArray(item.item)) {
      flattenRequests(item.item, acc);
    } else if (item.request) {
      acc.push(item);
    }
  }
  return acc;
}

function normalizePostmanPath(urlObj) {
  const segments = Array.isArray(urlObj.path)
    ? urlObj.path.filter((seg) => seg !== "")
    : [];
  if (segments.length === 0) {
    return "/";
  }
  return (
    "/" +
    segments
      .map((seg) => (/^\{\{[^}]+\}\}$/.test(seg) ? "{param}" : seg))
      .join("/")
  );
}

function normalizeOpenApiPath(pathKey) {
  return pathKey.replace(/\{[^}]+\}/g, "{param}");
}

describe("Kontrak Postman Collection v2.1 dan berkas Environment EventFlow", () => {
  const { raw: collectionRaw, data: collection } =
    readJsonWithoutBom(COLLECTION_FILE);
  const { raw: localEnvRaw, data: localEnv } =
    readJsonWithoutBom(LOCAL_ENV_FILE);
  const { raw: prodEnvRaw, data: prodEnv } =
    readJsonWithoutBom(PROD_ENV_FILE);
  const allRequests = flattenRequests(collection.item);

  it("Menggunakan skema Postman Collection v2.1.0, 8 folder domain, dan URL berbasis {{base_url}}", () => {
    assert.equal(
      collection.info.schema,
      "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
    );
    assert.equal(collection.item.length, 8);
    assert.equal(allRequests.length, 38);

    for (const item of allRequests) {
      assert.ok(
        typeof item.request.url.raw === "string" &&
          item.request.url.raw.startsWith("{{base_url}}/"),
        `URL tidak memakai {{base_url}}/ pada ${item.name}`
      );
      assert.deepEqual(item.request.url.host, ["{{base_url}}"]);
    }
  });

  it("Memiliki paritas penuh dua arah terhadap seluruh 37 endpoint OpenAPI 3.0.3", () => {
    const spec = buildOpenApiSpec("http://localhost:3000");
    const openApiRoutes = new Set();

    for (const [pathKey, pathItem] of Object.entries(spec.paths)) {
      const normalized = normalizeOpenApiPath(pathKey);
      for (const method of Object.keys(pathItem)) {
        openApiRoutes.add(`${method.toUpperCase()} ${normalized}`);
      }
    }

    const postmanRoutes = new Set();
    for (const item of allRequests) {
      const method = String(item.request.method || "").toUpperCase();
      const normalized = normalizePostmanPath(item.request.url);
      postmanRoutes.add(`${method} ${normalized}`);
    }

    const missingInPostman = [...openApiRoutes].filter(
      (route) => !postmanRoutes.has(route)
    );
    const extraInPostman = [...postmanRoutes].filter(
      (route) => !openApiRoutes.has(route)
    );

    assert.equal(openApiRoutes.size, 37);
    assert.equal(postmanRoutes.size, 37);
    assert.deepEqual(missingInPostman, []);
    assert.deepEqual(extraInPostman, []);
  });

  it("Seluruh skrip prerequest dan test di dalam koleksi Postman valid secara sintaksis JavaScript", () => {
    let scriptCount = 0;
    let hasLoginRoleCapture = false;
    let hasDynamicEventDate = false;

    for (const item of allRequests) {
      for (const ev of item.event || []) {
        assert.ok(ev.script && Array.isArray(ev.script.exec));
        const code = ev.script.exec.join("\n");
        assert.doesNotThrow(
          () => new Function("pm", code),
          `Sintaksis skrip ${ev.listen} rusak pada ${item.name}`
        );
        scriptCount += 1;

        if (
          code.includes("organizer_access_token") &&
          code.includes("participant_access_token")
        ) {
          hasLoginRoleCapture = true;
        }
        if (
          ev.listen === "prerequest" &&
          code.includes("event_start_time") &&
          code.includes("event_reg_deadline")
        ) {
          hasDynamicEventDate = true;
        }
      }
    }

    assert.ok(scriptCount >= 10);
    assert.equal(hasLoginRoleCapture, true);
    assert.equal(hasDynamicEventDate, true);
  });

  it("Seluruh placeholder variabel {{...}} pada koleksi tersedia di environment lokal dan produksi", () => {
    const referencedVars = new Set();
    for (const match of collectionRaw.matchAll(/\{\{([^}]+)\}\}/g)) {
      const varName = match[1].trim();
      if (!varName.startsWith("$")) {
        referencedVars.add(varName);
      }
    }

    const localKeys = new Set(localEnv.values.map((v) => v.key));
    const prodKeys = new Set(prodEnv.values.map((v) => v.key));

    const missingInLocal = [...referencedVars].filter((k) => !localKeys.has(k));
    const missingInProd = [...referencedVars].filter((k) => !prodKeys.has(k));

    assert.deepEqual(missingInLocal, []);
    assert.deepEqual(missingInProd, []);
  });

  it("Menandai seluruh variabel sensitif sebagai secret dan bebas kebocoran rahasia .env", () => {
    for (const envObj of [localEnv, prodEnv]) {
      assert.equal(envObj._postman_variable_scope, "environment");
      for (const entry of envObj.values) {
        if (
          entry.key.endsWith("_password") ||
          entry.key.endsWith("_token")
        ) {
          assert.equal(
            entry.type,
            "secret",
            `Variabel ${entry.key} pada ${envObj.name} harus bertipe secret`
          );
        }
      }
    }

    for (const entry of prodEnv.values) {
      if (entry.key !== "base_url") {
        assert.equal(
          entry.value,
          "",
          `Variabel produksi ${entry.key} tidak boleh berisi nilai hardcoded`
        );
      }
    }

    const envSecrets = [
      process.env.JWT_ACCESS_SECRET,
      process.env.JWT_REFRESH_SECRET,
      process.env.POSTGRES_URL,
    ].filter((v) => typeof v === "string" && v.trim().length >= 8);

    for (const secret of envSecrets) {
      assert.equal(localEnvRaw.includes(secret), false);
      assert.equal(prodEnvRaw.includes(secret), false);
    }
  });
});
