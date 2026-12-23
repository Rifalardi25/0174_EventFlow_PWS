const bcrypt = require("bcrypt");
const { User } = require("../models");
const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/response");
const { isValidEmail } = require("../utils/validator");
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
  verifyTokenHash,
} = require("../utils/token");

const PUBLIC_USER_ATTRIBUTES = [
  "id",
  "full_name",
  "email",
  "nim_or_id",
  "phone_number",
  "role",
  "is_active",
  "created_at",
  "updated_at",
];

const PHONE_REGEX = /^[0-9+\-\s()]{7,20}$/;

function sanitizeUser(user) {
  const plain = typeof user.get === "function" ? user.get({ plain: true }) : user;

  return {
    id: plain.id,
    full_name: plain.full_name,
    email: plain.email,
    nim_or_id: plain.nim_or_id,
    phone_number: plain.phone_number,
    role: plain.role,
    is_active: plain.is_active,
    created_at: plain.created_at,
    updated_at: plain.updated_at,
  };
}

function normalizeOptionalString(value, fieldName, maxLength, errors) {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== "string") {
    errors.push({
      field: fieldName,
      message: `${fieldName} harus berupa teks`,
    });
    return null;
  }

  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }

  if (trimmed.length > maxLength) {
    errors.push({
      field: fieldName,
      message: `${fieldName} maksimal ${maxLength} karakter`,
    });
    return null;
  }

  return trimmed;
}

async function register(req, res, next) {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const errors = [];

    const fullName =
      typeof body.full_name === "string" ? body.full_name.trim() : "";
    if (!fullName || fullName.length < 2 || fullName.length > 120) {
      errors.push({
        field: "full_name",
        message: "full_name wajib diisi antara 2 hingga 120 karakter",
      });
    }

    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!email || !isValidEmail(email) || email.length > 150) {
      errors.push({
        field: "email",
        message: "Format email tidak valid atau melebihi 150 karakter",
      });
    }

    const password = typeof body.password === "string" ? body.password : "";
    if (!password || password.length < 8) {
      errors.push({
        field: "password",
        message: "password minimal harus 8 karakter",
      });
    } else if (Buffer.byteLength(password, "utf8") > 72) {
      errors.push({
        field: "password",
        message: "password maksimal 72 byte agar tidak terpotong oleh bcrypt",
      });
    }

    const nimOrId = normalizeOptionalString(
      body.nim_or_id,
      "nim_or_id",
      30,
      errors
    );
    const phoneNumber = normalizeOptionalString(
      body.phone_number,
      "phone_number",
      20,
      errors
    );

    if (phoneNumber && !PHONE_REGEX.test(phoneNumber)) {
      errors.push({
        field: "phone_number",
        message: "Format phone_number tidak valid",
      });
    }

    if (errors.length > 0) {
      throw new AppError("Validasi registrasi gagal", 400, errors);
    }

    const existingEmail = await User.findOne({
      where: { email },
      attributes: ["id"],
    });
    if (existingEmail) {
      throw new AppError("Email sudah terdaftar", 409, [
        { field: "email", message: "Email sudah digunakan oleh akun lain" },
      ]);
    }

    if (nimOrId) {
      const existingNim = await User.findOne({
        where: { nim_or_id: nimOrId },
        attributes: ["id"],
      });
      if (existingNim) {
        throw new AppError("NIM atau nomor identitas sudah terdaftar", 409, [
          {
            field: "nim_or_id",
            message: "NIM atau nomor identitas sudah digunakan oleh akun lain",
          },
        ]);
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await User.create({
      full_name: fullName,
      email,
      password_hash: passwordHash,
      nim_or_id: nimOrId,
      phone_number: phoneNumber,
      role: "participant",
      is_active: true,
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: "Registrasi berhasil",
      data: {
        user: sanitizeUser(user),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const errors = [];

    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";

    if (!email || !isValidEmail(email)) {
      errors.push({
        field: "email",
        message: "Format email wajib valid",
      });
    }

    if (!password) {
      errors.push({
        field: "password",
        message: "password wajib diisi",
      });
    }

    if (errors.length > 0) {
      throw new AppError("Validasi login gagal", 400, errors);
    }

    const user = await User.findOne({ where: { email } });
    if (!user) {
      throw new AppError("Email atau password salah", 401);
    }

    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      throw new AppError("Email atau password salah", 401);
    }

    if (!user.is_active) {
      throw new AppError("Akun Anda sedang dinonaktifkan", 403);
    }

    const access = signAccessToken(user);
    const refresh = signRefreshToken(user);
    const refreshTokenHash = hashToken(refresh.token);

    await user.update({ refresh_token_hash: refreshTokenHash });

    return sendSuccess(res, {
      statusCode: 200,
      message: "Login berhasil",
      data: {
        user: sanitizeUser(user),
        access_token: access.token,
        refresh_token: refresh.token,
        token_type: "Bearer",
        expires_in: access.expiresIn,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function refresh(req, res, next) {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const refreshToken =
      typeof body.refresh_token === "string" ? body.refresh_token.trim() : "";

    if (!refreshToken) {
      throw new AppError("refresh_token wajib diisi", 400, [
        { field: "refresh_token", message: "refresh_token wajib berupa teks" },
      ]);
    }

    const decoded = verifyRefreshToken(refreshToken);

    const user = await User.findByPk(decoded.sub);
    if (!user) {
      throw new AppError("Akun pemilik refresh token tidak ditemukan", 401);
    }

    if (!user.is_active) {
      throw new AppError("Akun Anda sedang dinonaktifkan", 403);
    }

    const storedHash = user.refresh_token_hash;
    if (!storedHash || !verifyTokenHash(refreshToken, storedHash)) {
      throw new AppError("Refresh token tidak valid atau sudah dicabut", 401);
    }

    const access = signAccessToken(user);
    const nextRefresh = signRefreshToken(user);
    const nextHash = hashToken(nextRefresh.token);

    const [affectedCount] = await User.update(
      { refresh_token_hash: nextHash },
      {
        where: {
          id: user.id,
          refresh_token_hash: storedHash,
        },
      }
    );

    if (affectedCount === 0) {
      throw new AppError("Refresh token sudah digunakan atau dicabut", 401);
    }

    return sendSuccess(res, {
      statusCode: 200,
      message: "Token berhasil diperbarui",
      data: {
        access_token: access.token,
        refresh_token: nextRefresh.token,
        token_type: "Bearer",
        expires_in: access.expiresIn,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function logout(req, res, next) {
  try {
    await User.update(
      { refresh_token_hash: null },
      { where: { id: req.user.id } }
    );

    return sendSuccess(res, {
      statusCode: 200,
      message: "Logout berhasil",
      data: null,
    });
  } catch (err) {
    return next(err);
  }
}

async function me(req, res, next) {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: PUBLIC_USER_ATTRIBUTES,
    });

    if (!user) {
      throw new AppError("Profil pengguna tidak ditemukan", 404);
    }

    return sendSuccess(res, {
      statusCode: 200,
      message: "Profil pengguna berhasil diambil",
      data: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  me,
};
