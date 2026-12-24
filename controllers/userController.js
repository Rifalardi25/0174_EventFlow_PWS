const bcrypt = require("bcrypt");
const { Op, fn, col } = require("sequelize");
const { User, Event, Registration } = require("../models");
const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/response");
const {
  parsePagination,
  buildPaginationMeta,
} = require("../utils/validator");

const USER_ROLES = ["organizer", "participant"];
const PHONE_REGEX = /^[0-9+\-\s()]{7,20}$/;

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

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function escapeLikePattern(value) {
  return value.replace(/[\\%_]/g, "\\$&");
}

function readSingleQueryString(query, fieldName, errors) {
  const value = query[fieldName];
  if (value === undefined) {
    return null;
  }

  if (typeof value !== "string") {
    errors.push({
      field: fieldName,
      message: `Parameter ${fieldName} harus berupa teks tunggal`,
    });
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function parseBooleanQuery(rawValue, fieldName, errors) {
  if (rawValue === null) {
    return null;
  }

  const lower = rawValue.toLowerCase();
  if (lower === "true") {
    return true;
  }
  if (lower === "false") {
    return false;
  }

  errors.push({
    field: fieldName,
    message: `Parameter ${fieldName} harus bernilai true atau false`,
  });
  return null;
}

function normalizeOptionalString(value, fieldName, maxLength, errors) {
  if (value === null) {
    return null;
  }

  if (typeof value !== "string") {
    errors.push({
      field: fieldName,
      message: `${fieldName} harus berupa teks atau null`,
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

function sanitizeUser(user) {
  const plain = typeof user.get === "function" ? user.get({ plain: true }) : user;

  return {
    id: plain.id,
    full_name: plain.full_name,
    email: plain.email,
    nim_or_id: plain.nim_or_id,
    phone_number: plain.phone_number,
    role: plain.role,
    is_active: Boolean(plain.is_active),
    created_at: plain.created_at,
    updated_at: plain.updated_at,
  };
}

async function buildUserActivitySummary(user) {
  if (user.role === "organizer") {
    const groupedEvents = await Event.findAll({
      attributes: ["status", [fn("COUNT", col("id")), "total"]],
      where: { organizer_id: user.id },
      group: ["status"],
      raw: true,
    });

    const eventsByStatus = {
      draft: 0,
      open: 0,
      closed: 0,
      completed: 0,
      cancelled: 0,
    };

    let totalEvents = 0;
    for (const row of groupedEvents) {
      if (hasOwn(eventsByStatus, row.status)) {
        const count = Number.parseInt(row.total, 10) || 0;
        eventsByStatus[row.status] = count;
        totalEvents += count;
      }
    }

    return {
      total_events: totalEvents,
      events_by_status: eventsByStatus,
    };
  }

  const groupedRegistrations = await Registration.findAll({
    attributes: ["status", [fn("COUNT", col("id")), "total"]],
    where: { user_id: user.id },
    group: ["status"],
    raw: true,
  });

  const registrationsByStatus = {
    registered: 0,
    attended: 0,
    cancelled: 0,
  };

  let totalRegistrations = 0;
  for (const row of groupedRegistrations) {
    if (hasOwn(registrationsByStatus, row.status)) {
      const count = Number.parseInt(row.total, 10) || 0;
      registrationsByStatus[row.status] = count;
      totalRegistrations += count;
    }
  }

  return {
    total_registrations: totalRegistrations,
    registrations_by_status: registrationsByStatus,
  };
}

async function getMyProfile(req, res, next) {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: PUBLIC_USER_ATTRIBUTES,
    });

    if (!user) {
      throw new AppError("Profil pengguna tidak ditemukan", 404);
    }

    const activitySummary = await buildUserActivitySummary(user);

    return sendSuccess(res, {
      statusCode: 200,
      message: "Profil pengguna berhasil diambil",
      data: {
        ...sanitizeUser(user),
        activity_summary: activitySummary,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateMyProfile(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      throw new AppError("Body permintaan harus berupa objek JSON", 400);
    }

    const user = await User.findByPk(req.user.id);
    if (!user) {
      throw new AppError("Profil pengguna tidak ditemukan", 404);
    }

    const body = req.body;
    const updates = {};
    const errors = [];

    if (hasOwn(body, "full_name")) {
      const fullName =
        typeof body.full_name === "string" ? body.full_name.trim() : "";
      if (!fullName || fullName.length < 2 || fullName.length > 120) {
        errors.push({
          field: "full_name",
          message: "full_name wajib diisi antara 2 hingga 120 karakter",
        });
      } else {
        updates.full_name = fullName;
      }
    }

    if (hasOwn(body, "nim_or_id") && body.nim_or_id !== undefined) {
      updates.nim_or_id = normalizeOptionalString(
        body.nim_or_id,
        "nim_or_id",
        30,
        errors
      );
    }

    if (hasOwn(body, "phone_number") && body.phone_number !== undefined) {
      const phone = normalizeOptionalString(
        body.phone_number,
        "phone_number",
        20,
        errors
      );
      if (phone && !PHONE_REGEX.test(phone)) {
        errors.push({
          field: "phone_number",
          message: "Format phone_number tidak valid",
        });
      } else {
        updates.phone_number = phone;
      }
    }

    if (errors.length > 0) {
      throw new AppError("Validasi pembaruan profil gagal", 400, errors);
    }

    if (Object.keys(updates).length === 0) {
      throw new AppError(
        "Minimal satu field (full_name, nim_or_id, atau phone_number) harus dikirim untuk diperbarui",
        400
      );
    }

    if (updates.nim_or_id) {
      const existingNim = await User.findOne({
        where: {
          nim_or_id: updates.nim_or_id,
          id: { [Op.ne]: user.id },
        },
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

    await user.update(updates);

    return sendSuccess(res, {
      statusCode: 200,
      message: "Profil pengguna berhasil diperbarui",
      data: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

async function changeMyPassword(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      throw new AppError("Body permintaan harus berupa objek JSON", 400);
    }

    const body = req.body;
    const errors = [];

    const currentPassword =
      typeof body.current_password === "string" ? body.current_password : "";
    const newPassword =
      typeof body.new_password === "string" ? body.new_password : "";

    if (!currentPassword) {
      errors.push({
        field: "current_password",
        message: "current_password wajib diisi",
      });
    }

    if (!newPassword || newPassword.length < 8) {
      errors.push({
        field: "new_password",
        message: "new_password minimal harus 8 karakter",
      });
    } else if (Buffer.byteLength(newPassword, "utf8") > 72) {
      errors.push({
        field: "new_password",
        message: "new_password maksimal 72 byte agar tidak terpotong oleh bcrypt",
      });
    }

    if (hasOwn(body, "confirm_password") && body.confirm_password !== undefined) {
      if (
        typeof body.confirm_password !== "string" ||
        body.confirm_password !== newPassword
      ) {
        errors.push({
          field: "confirm_password",
          message: "confirm_password harus sama persis dengan new_password",
        });
      }
    }

    if (errors.length > 0) {
      throw new AppError("Validasi perubahan password gagal", 400, errors);
    }

    const user = await User.findByPk(req.user.id);
    if (!user) {
      throw new AppError("Akun pengguna tidak ditemukan", 404);
    }

    const isCurrentValid = await bcrypt.compare(
      currentPassword,
      user.password_hash
    );
    if (!isCurrentValid) {
      throw new AppError("Password saat ini tidak sesuai", 400, [
        {
          field: "current_password",
          message: "Password saat ini yang dimasukkan salah",
        },
      ]);
    }

    if (currentPassword === newPassword) {
      throw new AppError(
        "Password baru harus berbeda dari password saat ini",
        400,
        [
          {
            field: "new_password",
            message: "Gunakan password baru yang berbeda dari password lama",
          },
        ]
      );
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 10);

    await user.update({
      password_hash: newPasswordHash,
      refresh_token_hash: null,
    });

    return sendSuccess(res, {
      statusCode: 200,
      message:
        "Password berhasil diperbarui. Seluruh sesi refresh token lama telah dicabut, silakan login ulang.",
      data: null,
    });
  } catch (err) {
    return next(err);
  }
}

async function listUsers(req, res, next) {
  try {
    const { page, limit, offset } = parsePagination(req.query, 10, 100);
    const errors = [];

    const role = readSingleQueryString(req.query, "role", errors);
    const isActiveRaw = readSingleQueryString(req.query, "is_active", errors);
    const search = readSingleQueryString(req.query, "search", errors);

    if (role && !USER_ROLES.includes(role)) {
      errors.push({
        field: "role",
        message: `Parameter role harus salah satu dari: ${USER_ROLES.join(", ")}`,
      });
    }

    const isActive = parseBooleanQuery(isActiveRaw, "is_active", errors);

    if (errors.length > 0) {
      throw new AppError("Parameter pencarian pengguna tidak valid", 400, errors);
    }

    const andConditions = [];

    if (role) {
      andConditions.push({ role });
    }

    if (isActive !== null) {
      andConditions.push({ is_active: isActive });
    }

    if (search) {
      const pattern = `%${escapeLikePattern(search)}%`;
      andConditions.push({
        [Op.or]: [
          { full_name: { [Op.iLike]: pattern } },
          { email: { [Op.iLike]: pattern } },
          { nim_or_id: { [Op.iLike]: pattern } },
        ],
      });
    }

    const { rows, count } = await User.findAndCountAll({
      where: andConditions.length > 0 ? { [Op.and]: andConditions } : {},
      attributes: PUBLIC_USER_ATTRIBUTES,
      order: [
        ["created_at", "DESC"],
        ["id", "ASC"],
      ],
      limit,
      offset,
    });

    return sendSuccess(res, {
      statusCode: 200,
      message: "Daftar pengguna berhasil diambil",
      data: rows.map(sanitizeUser),
      meta: buildPaginationMeta(count, page, limit),
    });
  } catch (err) {
    return next(err);
  }
}

async function updateUserStatus(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      throw new AppError("Body permintaan harus berupa objek JSON", 400);
    }

    if (typeof req.body.is_active !== "boolean") {
      throw new AppError("Validasi status pengguna gagal", 400, [
        {
          field: "is_active",
          message: "is_active wajib berupa nilai boolean (true atau false)",
        },
      ]);
    }

    const nextIsActive = req.body.is_active;

    if (req.params.id === req.user.id) {
      throw new AppError(
        "Anda tidak dapat mengubah status aktif akun Anda sendiri",
        409
      );
    }

    const targetUser = await User.findByPk(req.params.id);
    if (!targetUser) {
      throw new AppError("Pengguna tidak ditemukan", 404);
    }

    if (targetUser.role === "organizer") {
      throw new AppError(
        "Anda tidak memiliki izin untuk mengubah status aktif sesama organizer",
        403
      );
    }

    if (Boolean(targetUser.is_active) === nextIsActive) {
      throw new AppError(
        `Akun pengguna sudah dalam kondisi ${nextIsActive ? "aktif" : "nonaktif"}`,
        409
      );
    }

    const updatePayload = { is_active: nextIsActive };
    if (!nextIsActive) {
      updatePayload.refresh_token_hash = null;
    }

    await targetUser.update(updatePayload);

    return sendSuccess(res, {
      statusCode: 200,
      message: nextIsActive
        ? "Akun pengguna berhasil diaktifkan kembali"
        : "Akun pengguna berhasil dinonaktifkan dan sesi refresh dicabut",
      data: sanitizeUser(targetUser),
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getMyProfile,
  updateMyProfile,
  changeMyPassword,
  listUsers,
  updateUserStatus,
};
