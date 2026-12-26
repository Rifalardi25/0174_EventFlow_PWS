const fs = require("fs");
const path = require("path");
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { runPreflightChecks } = require("../../scripts/preflight");

const ROOT_DIR = path.resolve(__dirname, "../..");

describe("Kontrak pra-rilis (preflight) dan alur kerja GitHub Actions CI", () => {
  it("runPreflightChecks lulus penuh tanpa galat sintaksis, BOM, kebocoran rahasia, atau drift README", () => {
    const result = runPreflightChecks(ROOT_DIR);

    assert.equal(result.ok, true, `Temuan preflight: ${result.issues.join("; ")}`);
    assert.deepEqual(result.issues, []);
    assert.ok(result.stats.jsFilesChecked >= 30);
    assert.equal(result.stats.readmeEndpointsChecked, 37);
    assert.ok(result.stats.readmeScriptsChecked >= 10);
  });

  it(".github/workflows/ci.yml menerapkan least-privilege, Node 22, preflight, unit/contract, dan PostgreSQL E2E", () => {
    const ciPath = path.join(ROOT_DIR, ".github", "workflows", "ci.yml");
    const raw = fs.readFileSync(ciPath, "utf8");

    assert.equal(raw.charCodeAt(0) === 0xfeff, false);
    assert.ok(raw.includes("contents: read"));
    assert.ok(raw.includes('node-version: "22"'));
    assert.ok(raw.includes("npm ci"));
    assert.ok(raw.includes("npm run check:preflight"));
    assert.ok(raw.includes("npm test"));
    assert.ok(raw.includes("postgres:16-alpine"));
    assert.ok(raw.includes("npm run test:integration"));
    assert.ok(raw.includes("npm run seed"));
    assert.ok(raw.includes("npm run seed:demo"));
    assert.ok(raw.includes("npm run smoke"));
  });

  it("package-lock.json tersedia agar instalasi npm ci di GitHub Actions bersifat deterministik", () => {
    const lockPath = path.join(ROOT_DIR, "package-lock.json");
    assert.equal(fs.existsSync(lockPath), true);
  });
});
