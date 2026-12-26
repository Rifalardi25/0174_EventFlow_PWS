const crypto = require("crypto");
const AppError = require("../utils/appError");

const SAFE_REQUEST_ID_REGEX = /^[a-zA-Z0-9._-]{8,64}$/;

function parsePositiveIntEnv(envName, fallback) {
  const raw = process.env[envName];
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return fallback;
  }

  const parsed = Number.parseInt(String(raw).trim(), 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return fallback;
  }

  return parsed;
}

function normalizeOrigin(origin) {
  return origin.trim().replace(/\/+$/g, "");
}

function parseAllowedOrigins(rawOrigin) {
  if (typeof rawOrigin !== "string" || rawOrigin.trim() === "") {
    return { allowAll: true, origins: [] };
  }

  const origins = rawOrigin
    .split(",")
    .map(normalizeOrigin)
    .filter(Boolean);

  if (origins.length === 0 || origins.includes("*")) {
    return { allowAll: true, origins: [] };
  }

  return { allowAll: false, origins };
}

function buildCorsOptions() {
  const { allowAll, origins } = parseAllowedOrigins(process.env.CORS_ORIGIN);
  const allowedSet = new Set(origins);

  return {
    origin(origin, callback) {
      if (!origin || allowAll) {
        return callback(null, true);
      }

      const normalized = normalizeOrigin(origin);
      if (allowedSet.has(normalized)) {
        return callback(null, true);
      }

      return callback(
        new AppError("Origin tidak diizinkan oleh kebijakan CORS", 403)
      );
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
    exposedHeaders: [
      "X-Request-Id",
      "Retry-After",
      "X-RateLimit-Limit",
      "X-RateLimit-Remaining",
      "X-RateLimit-Reset",
    ],
    credentials: !allowAll,
    maxAge: 600,
    optionsSuccessStatus: 204,
  };
}

function requestIdMiddleware(req, res, next) {
  const incoming = req.headers["x-request-id"];
  const requestId =
    typeof incoming === "string" && SAFE_REQUEST_ID_REGEX.test(incoming.trim())
      ? incoming.trim()
      : crypto.randomUUID();

  req.requestId = requestId;
  res.setHeader("X-Request-Id", requestId);
  return next();
}

function securityHeaders(req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");

  const forwardedProto = req.headers["x-forwarded-proto"];
  const isHttps =
    req.secure ||
    (typeof forwardedProto === "string" &&
      forwardedProto.split(",")[0].trim().toLowerCase() === "https");

  if (process.env.NODE_ENV === "production" && isHttps) {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains"
    );
  }

  return next();
}

function noStoreCache(req, res, next) {
  res.setHeader(
    "Cache-Control",
    "no-store, no-cache, must-revalidate, private"
  );
  res.setHeader("Pragma", "no-cache");
  return next();
}

function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 100,
  message = "Terlalu banyak permintaan dari alamat IP ini, silakan coba beberapa saat lagi",
  maxEntries = 10000,
} = {}) {
  const hits = new Map();

  function pruneExpired(now) {
    for (const [key, entry] of hits.entries()) {
      if (entry.resetAt <= now) {
        hits.delete(key);
      }
    }
  }

  return (req, res, next) => {
    const now = Date.now();
    const clientIp = req.ip || (req.socket && req.socket.remoteAddress) || "unknown";

    if (hits.size >= maxEntries) {
      pruneExpired(now);
      if (hits.size >= maxEntries) {
        const oldestKey = hits.keys().next().value;
        if (oldestKey !== undefined) {
          hits.delete(oldestKey);
        }
      }
    }

    let entry = hits.get(clientIp);
    if (!entry || entry.resetAt <= now) {
      entry = {
        count: 0,
        resetAt: now + windowMs,
      };
      hits.set(clientIp, entry);
    }

    entry.count += 1;

    const remaining = Math.max(0, max - entry.count);
    const retryAfterSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));

    res.setHeader("X-RateLimit-Limit", String(max));
    res.setHeader("X-RateLimit-Remaining", String(remaining));
    res.setHeader(
      "X-RateLimit-Reset",
      String(Math.ceil(entry.resetAt / 1000))
    );

    if (entry.count > max) {
      res.setHeader("Retry-After", String(retryAfterSeconds));
      return next(new AppError(message, 429));
    }

    return next();
  };
}

module.exports = {
  parsePositiveIntEnv,
  buildCorsOptions,
  requestIdMiddleware,
  securityHeaders,
  noStoreCache,
  createRateLimiter,
};
