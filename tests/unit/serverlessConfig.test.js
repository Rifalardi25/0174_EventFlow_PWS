const fs = require("fs");
const path = require("path");
const { describe, it, after } = require("node:test");
const assert = require("node:assert/strict");
const app = require("../../index");
const vercelEntrypoint = require("../../api/index");
const db = require("../../models");
const dbConfig = require("../../config/config");

const ROOT_DIR = path.resolve(__dirname, "../..");

describe("Kesiapan serverless Vercel, konfigurasi Supabase, dan static bundling model", () => {
  after(async () => {
    await db.sequelize.close();
  });

  it("vercel.json menggunakan rewrites modern ke /api/index tanpa konfigurasi legacy builds", () => {
    const raw = fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8");
    const vercelIgnoreRaw = fs.readFileSync(
      path.join(ROOT_DIR, ".vercelignore"),
      "utf8"
    );
    assert.equal(raw.charCodeAt(0) === 0xfeff, false);
    assert.equal(vercelIgnoreRaw.charCodeAt(0) === 0xfeff, false);
    const parsed = JSON.parse(raw);

    assert.equal(parsed.builds, undefined);
    assert.ok(Array.isArray(parsed.rewrites));
    assert.ok(
      parsed.rewrites.some(
        (rule) =>
          rule.source === "/(.*)" && rule.destination === "/api/index"
      )
    );
    assert.ok(parsed.functions && parsed.functions["api/index.js"]);
  });

  it("api/index.js mengekspor instance Express yang sama dengan index.js", () => {
    assert.equal(typeof vercelEntrypoint, "function");
    assert.equal(vercelEntrypoint, app);
  });

  it("package.json mengunci engines.node pada Node.js 22.x", () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(ROOT_DIR, "package.json"), "utf8")
    );
    assert.equal(pkg.engines && pkg.engines.node, "22.x");
  });

  it("models/index.js memuat seluruh model secara statis dengan nama berkas persis sesuai casing disk", () => {
    const source = fs.readFileSync(
      path.join(ROOT_DIR, "models", "index.js"),
      "utf8"
    );

    assert.equal(source.includes("readdirSync"), false);
    assert.ok(source.includes('require("../config/config")'));

    const actualModelFiles = fs
      .readdirSync(path.join(ROOT_DIR, "models"))
      .filter(
        (f) => f !== "index.js" && f.endsWith(".js") && !f.endsWith(".test.js")
      )
      .sort();

    assert.equal(actualModelFiles.length, 5);

    for (const file of actualModelFiles) {
      assert.ok(
        source.includes(`require("./${file}")`),
        `models/index.js belum memuat require statis persis untuk ./${file}`
      );
    }
  });

  it("config/config.js menyediakan profil development, test, dan production yang aman untuk serverless", () => {
    assert.ok(dbConfig.development);
    assert.ok(dbConfig.test);
    assert.ok(dbConfig.production);

    assert.equal(dbConfig.production.dialect, "postgres");
    assert.equal(dbConfig.production.use_env_variable, "POSTGRES_URL");
    assert.ok(
      Array.isArray(dbConfig.production.fallback_env_variables) &&
        dbConfig.production.fallback_env_variables.includes("DATABASE_URL")
    );
    assert.ok(dbConfig.production.pool.max >= 1 && dbConfig.production.pool.max <= 5);
    assert.equal(dbConfig.production.pool.min, 0);
  });

  it(".env.example mendokumentasikan variabel koneksi produksi Vercel dan Supabase", () => {
    const example = fs.readFileSync(
      path.join(ROOT_DIR, ".env.example"),
      "utf8"
    );

    for (const key of [
      "NODE_ENV=",
      "POSTGRES_URL=",
      "DATABASE_URL=",
      "DB_POOL_MAX=",
      "DB_SYNC_ON_START=",
      "CORS_ORIGIN=",
    ]) {
      assert.ok(
        example.includes(key),
        `Variabel ${key} belum terdokumentasi di .env.example`
      );
    }
  });
});
