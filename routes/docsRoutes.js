const express = require("express");
const { buildOpenApiSpec } = require("../docs/openapi");

const router = express.Router();

const SWAGGER_UI_CSS =
  "https://unpkg.com/swagger-ui-dist@5/swagger-ui.css";
const SWAGGER_UI_BUNDLE =
  "https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js";
const SWAGGER_UI_PRESET =
  "https://unpkg.com/swagger-ui-dist@5/swagger-ui-standalone-preset.js";

function resolveServerUrl(req) {
  const host = req.get("host");
  if (!host) {
    return null;
  }

  return `${req.protocol}://${host}`;
}

function renderSwaggerHtml() {
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>EventFlow REST API Docs</title>
  <link rel="stylesheet" href="${SWAGGER_UI_CSS}" />
  <style>
    html { box-sizing: border-box; overflow-y: scroll; }
    *, *::before, *::after { box-sizing: inherit; }
    body { margin: 0; background: #fafafa; }
    .swagger-ui .topbar { background-color: #111827; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="${SWAGGER_UI_BUNDLE}" crossorigin="anonymous"></script>
  <script src="${SWAGGER_UI_PRESET}" crossorigin="anonymous"></script>
  <script>
    window.onload = function () {
      window.ui = SwaggerUIBundle({
        url: "/api-docs.json",
        dom_id: "#swagger-ui",
        deepLinking: true,
        persistAuthorization: true,
        displayRequestDuration: true,
        presets: [
          SwaggerUIBundle.presets.apis,
          SwaggerUIStandalonePreset
        ],
        layout: "StandaloneLayout"
      });
    };
  </script>
</body>
</html>`;
}

router.get("/api-docs.json", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json(buildOpenApiSpec(resolveServerUrl(req)));
});

router.get(["/api-docs", "/api-docs/"], (req, res) => {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).send(renderSwaggerHtml());
});

module.exports = router;
