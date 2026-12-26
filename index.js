require("dotenv").config();

const express = require("express");
const cors = require("cors");
const connectDatabase = require("./config/db");
const apiRoutes = require("./routes");
const docsRoutes = require("./routes/docsRoutes");
const { sendSuccess } = require("./utils/response");
const {
  buildCorsOptions,
  requestIdMiddleware,
  securityHeaders,
  createRateLimiter,
  parsePositiveIntEnv,
} = require("./middlewares/security");
const {
  notFoundHandler,
  errorHandler,
} = require("./middlewares/errorHandler");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

let dbReadyPromise = null;

function ensureDatabaseReady() {
  if (!dbReadyPromise) {
    dbReadyPromise = connectDatabase().catch((err) => {
      dbReadyPromise = null;
      throw err;
    });
  }

  return dbReadyPromise;
}

const apiRateLimiter = createRateLimiter({
  windowMs: parsePositiveIntEnv("API_RATE_LIMIT_WINDOW_MS", 15 * 60 * 1000),
  max: parsePositiveIntEnv("API_RATE_LIMIT_MAX", 200),
  message:
    "Batas permintaan API tercapai untuk sementara waktu, silakan coba beberapa saat lagi",
});

app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use(requestIdMiddleware);
app.use(securityHeaders);
app.use(cors(buildCorsOptions()));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

app.get("/", (req, res) => {
  return sendSuccess(res, {
    statusCode: 200,
    message: "Selamat datang di EventFlow REST API",
    data: {
      service: "EventFlow API",
      version: "1.0.0",
      health: "/api/health",
      docs: "/api-docs",
      openapi: "/api-docs.json",
    },
  });
});

app.use(docsRoutes);

app.use("/api", apiRateLimiter);

app.use("/api", async (req, res, next) => {
  try {
    await ensureDatabaseReady();
    return next();
  } catch (err) {
    return next(err);
  }
});

app.use("/api", apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

if (require.main === module) {
  ensureDatabaseReady()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`EventFlow API berjalan pada http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error("Gagal menjalankan server EventFlow:", err.message);
      process.exit(1);
    });
}

module.exports = app;
