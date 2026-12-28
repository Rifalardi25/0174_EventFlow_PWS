require("dotenv").config();

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { buildOpenApiSpec } = require("../docs/openapi");

const DEFAULT_ROOT = path.resolve(__dirname, "..");

const IGNORED_DIRS = new Set(["node_modules", ".git", ".vercel"]);

const REQUIRED_FILES = [
  "index.js",
  "api/index.js",
  "vercel.json",
  ".vercelignore",
  ".gitignore",
  ".env.example",
  "package.json",
  "package-lock.json",
  "README.md",
  ".github/workflows/ci.yml",
  "scripts/smokeTest.js",
  "postman/EventFlow.postman_collection.json",
  "postman/EventFlow.local.postman_environment.json",
  "postman/EventFlow.production.postman_environment.json",
];

const NO_BOM_FILES = [
  "package.json",
  "vercel.json",
  ".vercelignore",
  ".gitignore",
  ".env.example",
  "README.md",
  ".github/workflows/ci.yml",
  "postman/EventFlow.postman_collection.json",
  "postman/EventFlow.local.postman_environment.json",
  "postman/EventFlow.production.postman_environment.json",
];

const SECRET_SCAN_FILES = [
  ".env.example",
  "README.md",
  "vercel.json",
  ".github/workflows/ci.yml",
  "postman/EventFlow.postman_collection.json",
  "postman/EventFlow.local.postman_environment.json",
  "postman/EventFlow.production.postman_environment.json",
];

const IGNORED_PLACEHOLDERS = new Set([
  "Organizer123!",
  "Participant123!",
  "passwordmu",
  "ganti_dengan_secret_access_token_yang_panjang",
  "ganti_dengan_secret_refresh_token_yang_berbeda",
  "ci-access-secret-eventflow-testing-only-2026",
  "ci-refresh-secret-eventflow-testing-only-2026",
  "isi_dengan_api_key_google_ai_studio_anda",
]);

function walkJsFiles(rootDir, currentDir = rootDir, acc = []) {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) {
      continue;
    }

    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      walkJsFiles(rootDir, fullPath, acc);
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      acc.push(path.relative(rootDir, fullPath).replace(/\\/g, "/"));
    }
  }
  return acc.sort();
}

function runPreflightChecks(rootDir = DEFAULT_ROOT) {
  const issues = [];

  const missingFiles = REQUIRED_FILES.filter(
    (relPath) => !fs.existsSync(path.join(rootDir, relPath))
  );
  for (const file of missingFiles) {
    issues.push(`Berkas wajib tidak ditemukan: ${file}`);
  }

  const jsFiles = walkJsFiles(rootDir);
  const syntaxErrors = [];
  for (const relPath of jsFiles) {
    const raw = fs.readFileSync(path.join(rootDir, relPath), "utf8");
    const cleaned = raw.replace(/^\uFEFF/, "").replace(/^#!.*\r?\n/, "");
    try {
      new vm.Script(
        `(function (exports, require, module, __filename, __dirname) {\n${cleaned}\n});`,
        { filename: relPath }
      );
    } catch (err) {
      syntaxErrors.push(`${relPath}: ${err.message}`);
    }
  }
  for (const errMsg of syntaxErrors) {
    issues.push(`Galat sintaksis JavaScript pada ${errMsg}`);
  }

  const bomFiles = [];
  for (const relPath of NO_BOM_FILES) {
    const fullPath = path.join(rootDir, relPath);
    if (!fs.existsSync(fullPath)) {
      continue;
    }
    const buf = fs.readFileSync(fullPath);
    if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
      bomFiles.push(relPath);
    }
  }
  for (const file of bomFiles) {
    issues.push(`Berkas mengandung UTF-8 BOM: ${file}`);
  }

  const gitignorePath = path.join(rootDir, ".gitignore");
  if (fs.existsSync(gitignorePath)) {
    const gitignoreLines = fs
      .readFileSync(gitignorePath, "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim());

    if (!gitignoreLines.includes(".env")) {
      issues.push(".gitignore wajib mengabaikan berkas .env");
    }
    if (
      !gitignoreLines.includes("node_modules/") &&
      !gitignoreLines.includes("node_modules")
    ) {
      issues.push(".gitignore wajib mengabaikan folder node_modules/");
    }
  }

  const readmePath = path.join(rootDir, "README.md");
  const pkgPath = path.join(rootDir, "package.json");
  let endpointsChecked = 0;
  let scriptsChecked = 0;

  if (fs.existsSync(readmePath) && fs.existsSync(pkgPath)) {
    const readmeRaw = fs.readFileSync(readmePath, "utf8");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    const spec = buildOpenApiSpec("http://localhost:3000");

    for (const [pathKey, pathItem] of Object.entries(spec.paths)) {
      for (const method of Object.keys(pathItem)) {
        endpointsChecked += 1;
        const expectedRow = `| \`${method.toUpperCase()}\` | \`${pathKey}\` |`;
        if (!readmeRaw.includes(expectedRow)) {
          issues.push(
            `README.md belum mendokumentasikan endpoint ${method.toUpperCase()} ${pathKey}`
          );
        }
      }
    }

    for (const scriptName of Object.keys(pkg.scripts || {})) {
      scriptsChecked += 1;
      const invocation =
        scriptName === "start" || scriptName === "test"
          ? `npm ${scriptName}`
          : `npm run ${scriptName}`;
      if (!readmeRaw.includes(invocation)) {
        issues.push(`README.md belum mendokumentasikan perintah ${invocation}`);
      }
    }
  }

  const secretCandidates = [
    process.env.JWT_ACCESS_SECRET,
    process.env.JWT_REFRESH_SECRET,
    process.env.POSTGRES_URL,
    process.env.DATABASE_URL,
    process.env.SEED_ORGANIZER_PASSWORD,
    process.env.GEMINI_API_KEY,
  ].filter(
    (val) =>
      typeof val === "string" &&
      val.trim().length >= 8 &&
      !IGNORED_PLACEHOLDERS.has(val.trim())
  );

  for (const relPath of SECRET_SCAN_FILES) {
    const fullPath = path.join(rootDir, relPath);
    if (!fs.existsSync(fullPath)) {
      continue;
    }
    const text = fs.readFileSync(fullPath, "utf8");
    for (const secret of secretCandidates) {
      if (text.includes(secret.trim())) {
        issues.push(`Terdeteksi potensi kebocoran rahasia .env pada ${relPath}`);
      }
    }
  }

  return {
    ok: issues.length === 0,
    stats: {
      requiredFilesChecked: REQUIRED_FILES.length,
      jsFilesChecked: jsFiles.length,
      noBomFilesChecked: NO_BOM_FILES.length,
      readmeEndpointsChecked: endpointsChecked,
      readmeScriptsChecked: scriptsChecked,
    },
    issues,
  };
}

if (require.main === module) {
  const result = runPreflightChecks();
  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) {
    process.exit(1);
  }
}

module.exports = {
  runPreflightChecks,
};