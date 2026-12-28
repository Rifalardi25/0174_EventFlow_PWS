const express = require("express");
const assistantController = require("../controllers/assistantController");
const {
  createRateLimiter,
  parsePositiveIntEnv,
} = require("../middlewares/security");

const router = express.Router();

const assistantRateLimiter = createRateLimiter({
  windowMs: parsePositiveIntEnv("ASSISTANT_RATE_LIMIT_WINDOW_MS", 15 * 60 * 1000),
  max: parsePositiveIntEnv("ASSISTANT_RATE_LIMIT_MAX", 20),
  message:
    "Terlalu banyak pertanyaan ke asisten AI dari alamat IP ini, silakan coba kembali beberapa saat lagi",
});

router.post("/ask", assistantRateLimiter, assistantController.askAssistant);

module.exports = router;