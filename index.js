require("dotenv").config();

const express = require("express");
const cors = require("cors");
const connectDatabase = require("./config/db");
const apiRoutes = require("./routes");
const { sendSuccess } = require("./utils/response");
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

app.disable("x-powered-by");
app.use(cors());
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
    },
  });
});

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
