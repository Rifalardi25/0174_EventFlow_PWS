const jwt = require("jsonwebtoken");
const { User } = require("../models");
const AppError = require("../utils/appError");
const { isValidUUID } = require("../utils/validator");

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || typeof authHeader !== "string") {
      throw new AppError("Header Authorization tidak ditemukan", 401);
    }

    const parts = authHeader.trim().split(/\s+/);
    if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer" || !parts[1]) {
      throw new AppError(
        "Format header Authorization harus berupa Bearer <token>",
        401
      );
    }

    const token = parts[1];
    const accessSecret = process.env.JWT_ACCESS_SECRET;

    if (!accessSecret) {
      throw new AppError(
        "Konfigurasi JWT_ACCESS_SECRET belum diatur di server",
        500
      );
    }

    const decoded = jwt.verify(token, accessSecret);

    if (!decoded || decoded.type !== "access" || !isValidUUID(decoded.sub)) {
      throw new AppError("Payload access token tidak valid", 401);
    }

    const user = await User.findByPk(decoded.sub, {
      attributes: [
        "id",
        "full_name",
        "email",
        "nim_or_id",
        "phone_number",
        "role",
        "is_active",
      ],
    });

    if (!user) {
      throw new AppError("Akun pemilik token tidak ditemukan", 401);
    }

    if (!user.is_active) {
      throw new AppError("Akun Anda sedang dinonaktifkan", 403);
    }

    req.user = user.toJSON();
    return next();
  } catch (err) {
    return next(err);
  }
}

async function optionalAuthenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (
    authHeader === undefined ||
    authHeader === null ||
    (typeof authHeader === "string" && authHeader.trim() === "")
  ) {
    req.user = null;
    return next();
  }

  return authenticate(req, res, next);
}

function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(
        new AppError("Autentikasi diperlukan untuk mengakses resource ini", 401)
      );
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          "Anda tidak memiliki izin untuk mengakses resource ini",
          403
        )
      );
    }

    return next();
  };
}

module.exports = {
  authenticate,
  optionalAuthenticate,
  authorizeRoles,
};
