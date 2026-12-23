const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const AppError = require("./appError");
const { isValidUUID } = require("./validator");

const DURATION_MULTIPLIERS = {
  s: 1,
  m: 60,
  h: 3600,
  d: 86400,
};

const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/i;

function getJwtSecrets() {
  const accessSecret = process.env.JWT_ACCESS_SECRET;
  const refreshSecret = process.env.JWT_REFRESH_SECRET;

  if (!accessSecret || !refreshSecret) {
    throw new AppError(
      "Konfigurasi JWT_ACCESS_SECRET atau JWT_REFRESH_SECRET belum diatur di server",
      500
    );
  }

  if (accessSecret === refreshSecret) {
    throw new AppError(
      "JWT_ACCESS_SECRET dan JWT_REFRESH_SECRET harus memiliki nilai yang berbeda",
      500
    );
  }

  return { accessSecret, refreshSecret };
}

function parseDurationToSeconds(rawValue, envName) {
  if (typeof rawValue !== "string" && typeof rawValue !== "number") {
    throw new AppError(`Konfigurasi ${envName} tidak valid`, 500);
  }

  const normalized = String(rawValue).trim();
  const match = normalized.match(/^(\d+)([smhd])?$/i);

  if (!match) {
    throw new AppError(
      `Format ${envName} tidak valid. Gunakan angka detik atau satuan s, m, h, d`,
      500
    );
  }

  const amount = Number.parseInt(match[1], 10);
  const unit = match[2] ? match[2].toLowerCase() : "s";
  const seconds = amount * DURATION_MULTIPLIERS[unit];

  if (!Number.isSafeInteger(seconds) || seconds <= 0) {
    throw new AppError(`Nilai ${envName} harus lebih besar dari 0`, 500);
  }

  return seconds;
}

function signAccessToken(user) {
  const { accessSecret } = getJwtSecrets();
  const rawExpires = process.env.JWT_ACCESS_EXPIRES || "15m";
  const expiresIn = parseDurationToSeconds(rawExpires, "JWT_ACCESS_EXPIRES");

  const token = jwt.sign(
    {
      sub: user.id,
      role: user.role,
      type: "access",
    },
    accessSecret,
    { expiresIn }
  );

  return { token, expiresIn };
}

function signRefreshToken(user) {
  const { refreshSecret } = getJwtSecrets();
  const rawExpires = process.env.JWT_REFRESH_EXPIRES || "7d";
  const expiresIn = parseDurationToSeconds(rawExpires, "JWT_REFRESH_EXPIRES");

  const token = jwt.sign(
    {
      sub: user.id,
      role: user.role,
      type: "refresh",
      jti: crypto.randomUUID(),
    },
    refreshSecret,
    { expiresIn }
  );

  return { token, expiresIn };
}

function verifyRefreshToken(token) {
  if (typeof token !== "string" || token.trim().length === 0) {
    throw new AppError("Refresh token wajib diisi", 401);
  }

  const { refreshSecret } = getJwtSecrets();
  const decoded = jwt.verify(token, refreshSecret);

  if (!decoded || decoded.type !== "refresh" || !isValidUUID(decoded.sub)) {
    throw new AppError("Payload refresh token tidak valid", 401);
  }

  return decoded;
}

function hashToken(token) {
  if (typeof token !== "string" || token.trim().length === 0) {
    throw new AppError("Token yang akan di-hash tidak valid", 500);
  }

  return crypto.createHash("sha256").update(token).digest("hex");
}

function verifyTokenHash(token, storedHash) {
  if (
    typeof token !== "string" ||
    token.length === 0 ||
    typeof storedHash !== "string" ||
    !SHA256_HEX_REGEX.test(storedHash)
  ) {
    return false;
  }

  const computedHash = hashToken(token);
  const computedBuffer = Buffer.from(computedHash, "hex");
  const storedBuffer = Buffer.from(storedHash, "hex");

  if (computedBuffer.length !== storedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(computedBuffer, storedBuffer);
}

module.exports = {
  parseDurationToSeconds,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  verifyTokenHash,
};
