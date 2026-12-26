const express = require("express");
const authController = require("../controllers/authController");
const { authenticate } = require("../middlewares/auth");
const {
  createRateLimiter,
  parsePositiveIntEnv,
} = require("../middlewares/security");

const router = express.Router();

const authWindowMs = parsePositiveIntEnv(
  "AUTH_RATE_LIMIT_WINDOW_MS",
  15 * 60 * 1000
);
const authMax = parsePositiveIntEnv("AUTH_RATE_LIMIT_MAX", 15);
const refreshMax = parsePositiveIntEnv(
  "AUTH_REFRESH_RATE_LIMIT_MAX",
  Math.max(authMax * 2, 30)
);

const registerRateLimiter = createRateLimiter({
  windowMs: authWindowMs,
  max: authMax,
  message:
    "Terlalu banyak percobaan registrasi dari alamat IP ini, silakan coba kembali nanti",
});

const loginRateLimiter = createRateLimiter({
  windowMs: authWindowMs,
  max: authMax,
  message:
    "Terlalu banyak percobaan login dari alamat IP ini, silakan coba kembali nanti",
});

const refreshRateLimiter = createRateLimiter({
  windowMs: authWindowMs,
  max: refreshMax,
  message:
    "Terlalu banyak permintaan pembaruan token, silakan coba kembali nanti",
});

router.post("/register", registerRateLimiter, authController.register);
router.post("/login", loginRateLimiter, authController.login);
router.post("/refresh", refreshRateLimiter, authController.refresh);
router.post("/logout", authenticate, authController.logout);
router.get("/me", authenticate, authController.me);

module.exports = router;
