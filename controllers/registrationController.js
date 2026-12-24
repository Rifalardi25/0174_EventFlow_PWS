const crypto = require("crypto");
const { Op, fn, col } = require("sequelize");
const {
  sequelize,
  Event,
  Category,
  User,
  Registration,
} = require("../models");
const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/response");
const {
  isValidUUID,
  parsePagination,
  buildPaginationMeta,
} = require("../utils/validator");

const REGISTRATION_STATUSES = ["registered", "attended", "cancelled"];
const ACTIVE_REGISTRATION_STATUSES = ["registered", "attended"];
const CHECKIN_ALLOWED_EVENT_STATUSES = ["open", "closed"];

const EVENT_SUMMARY_ATTRIBUTES = [
  "id",
  "organizer_id",
  "title",
  "slug",
  "location",
  "event_type",
  "start_time",
  "end_time",
  "registration_deadline",
  "quota",
  "status",
];

const PARTICIPANT_SUMMARY_ATTRIBUTES = [
  "id",
  "full_name",
  "email",
  "nim_or_id",
  "phone_number",
];

const REGISTRATION_INCLUDE = [
  {
    model: Event,
    as: "event",
    attributes: EVENT_SUMMARY_ATTRIBUTES,
    include: [
      {
        model: Category,
        as: "category",
        attributes: ["id", "name", "slug"],
      },
    ],
  },
  {
    model: User,
    as: "participant",
    attributes: PARTICIPANT_SUMMARY_ATTRIBUTES,
  },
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

function buildTicketCode(date = new Date()) {
  const yyyy = String(date.getUTCFullYear());
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const randomPart = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `EF-${yyyy}${mm}${dd}-${randomPart}`;
}

async function generateUniqueTicketCode(transaction, now) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = buildTicketCode(now);
    const existing = await Registration.findOne({
      where: { ticket_code: candidate },
      attributes: ["id"],
      transaction,
    });

    if (!existing) {
      return candidate;
    }
  }

  throw new AppError(
    "Gagal membentuk kode tiket unik, silakan coba kembali",
    500
  );
}

function serializeRegistration(registration) {
  const plain =
    typeof registration.get === "function"
      ? registration.get({ plain: true })
      : registration;

  return {
    id: plain.id,
    user_id: plain.user_id,
    event_id: plain.event_id,
    ticket_code: plain.ticket_code,
    status: plain.status,
    notes: plain.notes,
    registered_at: plain.registered_at,
    checked_in_at: plain.checked_in_at,
    event: plain.event || null,
    participant: plain.participant || null,
    created_at: plain.created_at,
    updated_at: plain.updated_at,
  };
}

async function getEventRegistrationSummary(event) {
  const grouped = await Registration.findAll({
    attributes: ["status", [fn("COUNT", col("id")), "total"]],
    where: { event_id: event.id },
    group: ["status"],
    raw: true,
  });

  const counts = {
    registered: 0,
    attended: 0,
    cancelled: 0,
  };

  for (const row of grouped) {
    if (Object.prototype.hasOwnProperty.call(counts, row.status)) {
      counts[row.status] = Number.parseInt(row.total, 10) || 0;
    }
  }

  const activeCount = counts.registered + counts.attended;
  const quota = Number(event.quota) || 0;

  return {
    quota,
    registered: counts.registered,
    attended: counts.attended,
    cancelled: counts.cancelled,
    active_count: activeCount,
    remaining_quota: Math.max(0, quota - activeCount),
  };
}

async function performCheckIn(whereClause, organizerId) {
  const registrationId = await sequelize.transaction(async (transaction) => {
    const registration = await Registration.findOne({
      where: whereClause,
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    if (!registration) {
      throw new AppError("Data pendaftaran atau tiket tidak ditemukan", 404);
    }

    const event = await Event.findByPk(registration.event_id, {
      transaction,
    });

    if (!event) {
      throw new AppError("Event terkait tiket ini tidak ditemukan", 404);
    }

    if (event.organizer_id !== organizerId) {
      throw new AppError(
        "Anda tidak memiliki izin untuk melakukan check-in pada event milik organizer lain",
        403
      );
    }

    if (!CHECKIN_ALLOWED_EVENT_STATUSES.includes(event.status)) {
      throw new AppError(
        `Check-in tidak dapat dilakukan karena status event saat ini adalah ${event.status}`,
        409
      );
    }

    if (registration.status === "cancelled") {
      throw new AppError(
        "Tiket ini sudah dibatalkan dan tidak dapat digunakan untuk check-in",
        409
      );
    }

    if (registration.status === "attended") {
      throw new AppError("Peserta sudah melakukan check-in sebelumnya", 409);
    }

    await registration.update(
      {
        status: "attended",
        checked_in_at: new Date(),
      },
      { transaction }
    );

    return registration.id;
  });

  return Registration.findByPk(registrationId, {
    include: REGISTRATION_INCLUDE,
  });
}

async function registerToEvent(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      throw new AppError("Body permintaan harus berupa objek JSON", 400);
    }

    const body = req.body;
    const errors = [];

    const eventId =
      typeof body.event_id === "string" ? body.event_id.trim() : "";
    if (!isValidUUID(eventId)) {
      errors.push({
        field: "event_id",
        message: "event_id wajib berupa UUID yang valid",
      });
    }

    let notes = null;
    if (
      hasOwn(body, "notes") &&
      body.notes !== undefined &&
      body.notes !== null
    ) {
      if (typeof body.notes !== "string") {
        errors.push({
          field: "notes",
          message: "notes harus berupa teks atau null",
        });
      } else {
        const trimmed = body.notes.trim();
        if (trimmed.length > 500) {
          errors.push({
            field: "notes",
            message: "notes maksimal 500 karakter",
          });
        } else {
          notes = trimmed.length === 0 ? null : trimmed;
        }
      }
    }

    if (errors.length > 0) {
      throw new AppError("Validasi pendaftaran event gagal", 400, errors);
    }

    const txResult = await sequelize.transaction(async (transaction) => {
      const event = await Event.findByPk(eventId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!event || event.status === "draft") {
        throw new AppError("Event tidak ditemukan", 404);
      }

      if (event.status !== "open") {
        throw new AppError(
          `Pendaftaran tidak tersedia karena status event saat ini adalah ${event.status}`,
          409
        );
      }

      const now = new Date();
      if (new Date(event.registration_deadline) <= now) {
        throw new AppError("Batas waktu pendaftaran event telah berakhir", 409);
      }

      if (new Date(event.start_time) <= now) {
        throw new AppError(
          "Pendaftaran ditutup karena event sudah dimulai",
          409
        );
      }

      const existing = await Registration.findOne({
        where: {
          user_id: req.user.id,
          event_id: event.id,
        },
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (existing && existing.status !== "cancelled") {
        throw new AppError("Anda sudah terdaftar pada event ini", 409);
      }

      const activeCount = await Registration.count({
        where: {
          event_id: event.id,
          status: { [Op.in]: ACTIVE_REGISTRATION_STATUSES },
        },
        transaction,
      });

      if (activeCount >= event.quota) {
        throw new AppError("Kuota peserta untuk event ini sudah penuh", 409);
      }

      const ticketCode = await generateUniqueTicketCode(transaction, now);

      if (existing) {
        await existing.update(
          {
            ticket_code: ticketCode,
            status: "registered",
            notes,
            registered_at: now,
            checked_in_at: null,
          },
          { transaction }
        );

        return { registrationId: existing.id, reactivated: true };
      }

      const created = await Registration.create(
        {
          user_id: req.user.id,
          event_id: event.id,
          ticket_code: ticketCode,
          status: "registered",
          notes,
          registered_at: now,
        },
        { transaction }
      );

      return { registrationId: created.id, reactivated: false };
    });

    const fullRegistration = await Registration.findByPk(
      txResult.registrationId,
      {
        include: REGISTRATION_INCLUDE,
      }
    );

    return sendSuccess(res, {
      statusCode: 201,
      message: txResult.reactivated
        ? "Pendaftaran ulang event berhasil"
        : "Pendaftaran event berhasil",
      data: serializeRegistration(fullRegistration),
    });
  } catch (err) {
    return next(err);
  }
}

async function listMyRegistrations(req, res, next) {
  try {
    const { page, limit, offset } = parsePagination(req.query, 10, 100);
    const errors = [];

    const status = readSingleQueryString(req.query, "status", errors);
    const search = readSingleQueryString(req.query, "search", errors);

    if (status && !REGISTRATION_STATUSES.includes(status)) {
      errors.push({
        field: "status",
        message: `Parameter status harus salah satu dari: ${REGISTRATION_STATUSES.join(", ")}`,
      });
    }

    if (errors.length > 0) {
      throw new AppError("Parameter pencarian tiket tidak valid", 400, errors);
    }

    const andConditions = [{ user_id: req.user.id }];

    if (status) {
      andConditions.push({ status });
    }

    if (search) {
      const pattern = `%${escapeLikePattern(search)}%`;
      andConditions.push({
        [Op.or]: [
          { ticket_code: { [Op.iLike]: pattern } },
          { "$event.title$": { [Op.iLike]: pattern } },
        ],
      });
    }

    const { rows, count } = await Registration.findAndCountAll({
      where: { [Op.and]: andConditions },
      include: [
        {
          model: Event,
          as: "event",
          attributes: EVENT_SUMMARY_ATTRIBUTES,
          required: true,
          include: [
            {
              model: Category,
              as: "category",
              attributes: ["id", "name", "slug"],
            },
          ],
        },
        {
          model: User,
          as: "participant",
          attributes: PARTICIPANT_SUMMARY_ATTRIBUTES,
          required: true,
        },
      ],
      order: [
        ["registered_at", "DESC"],
        ["id", "ASC"],
      ],
      limit,
      offset,
      subQuery: false,
      distinct: true,
    });

    return sendSuccess(res, {
      statusCode: 200,
      message: "Riwayat pendaftaran peserta berhasil diambil",
      data: rows.map(serializeRegistration),
      meta: buildPaginationMeta(count, page, limit),
    });
  } catch (err) {
    return next(err);
  }
}

async function getRegistrationById(req, res, next) {
  try {
    const registration = await Registration.findByPk(req.params.id, {
      include: REGISTRATION_INCLUDE,
    });

    if (!registration) {
      throw new AppError("Data pendaftaran tidak ditemukan", 404);
    }

    const isOwnerParticipant =
      req.user.role === "participant" && registration.user_id === req.user.id;
    const isOwnerOrganizer =
      req.user.role === "organizer" &&
      registration.event &&
      registration.event.organizer_id === req.user.id;

    if (!isOwnerParticipant && !isOwnerOrganizer) {
      throw new AppError(
        "Anda tidak memiliki izin untuk melihat detail pendaftaran ini",
        403
      );
    }

    return sendSuccess(res, {
      statusCode: 200,
      message: "Detail pendaftaran berhasil diambil",
      data: serializeRegistration(registration),
    });
  } catch (err) {
    return next(err);
  }
}

async function listEventRegistrations(req, res, next) {
  try {
    const event = await Event.findByPk(req.params.id, {
      attributes: ["id", "organizer_id", "quota"],
    });

    if (!event) {
      throw new AppError("Event tidak ditemukan", 404);
    }

    if (event.organizer_id !== req.user.id) {
      throw new AppError(
        "Anda tidak memiliki izin untuk melihat daftar pendaftar event milik organizer lain",
        403
      );
    }

    const { page, limit, offset } = parsePagination(req.query, 10, 100);
    const errors = [];

    const status = readSingleQueryString(req.query, "status", errors);
    const search = readSingleQueryString(req.query, "search", errors);

    if (status && !REGISTRATION_STATUSES.includes(status)) {
      errors.push({
        field: "status",
        message: `Parameter status harus salah satu dari: ${REGISTRATION_STATUSES.join(", ")}`,
      });
    }

    if (errors.length > 0) {
      throw new AppError(
        "Parameter filter daftar pendaftar tidak valid",
        400,
        errors
      );
    }

    const andConditions = [{ event_id: event.id }];

    if (status) {
      andConditions.push({ status });
    }

    if (search) {
      const pattern = `%${escapeLikePattern(search)}%`;
      andConditions.push({
        [Op.or]: [
          { ticket_code: { [Op.iLike]: pattern } },
          { "$participant.full_name$": { [Op.iLike]: pattern } },
          { "$participant.email$": { [Op.iLike]: pattern } },
          { "$participant.nim_or_id$": { [Op.iLike]: pattern } },
        ],
      });
    }

    const [{ rows, count }, summary] = await Promise.all([
      Registration.findAndCountAll({
        where: { [Op.and]: andConditions },
        include: [
          {
            model: Event,
            as: "event",
            attributes: EVENT_SUMMARY_ATTRIBUTES,
            required: true,
            include: [
              {
                model: Category,
                as: "category",
                attributes: ["id", "name", "slug"],
              },
            ],
          },
          {
            model: User,
            as: "participant",
            attributes: PARTICIPANT_SUMMARY_ATTRIBUTES,
            required: true,
          },
        ],
        order: [
          ["registered_at", "DESC"],
          ["id", "ASC"],
        ],
        limit,
        offset,
        subQuery: false,
        distinct: true,
      }),
      getEventRegistrationSummary(event),
    ]);

    return sendSuccess(res, {
      statusCode: 200,
      message: "Daftar pendaftar event berhasil diambil",
      data: rows.map(serializeRegistration),
      meta: {
        ...buildPaginationMeta(count, page, limit),
        summary,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function cancelRegistration(req, res, next) {
  try {
    const registrationId = await sequelize.transaction(async (transaction) => {
      const registration = await Registration.findByPk(req.params.id, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!registration) {
        throw new AppError("Data pendaftaran tidak ditemukan", 404);
      }

      if (registration.user_id !== req.user.id) {
        throw new AppError(
          "Anda tidak memiliki izin untuk membatalkan pendaftaran milik peserta lain",
          403
        );
      }

      if (registration.status === "cancelled") {
        throw new AppError("Pendaftaran ini sudah dibatalkan sebelumnya", 409);
      }

      if (registration.status === "attended") {
        throw new AppError(
          "Pendaftaran yang sudah melakukan check-in tidak dapat dibatalkan",
          409
        );
      }

      const event = await Event.findByPk(registration.event_id, {
        transaction,
      });

      if (event && event.status === "completed") {
        throw new AppError(
          "Pendaftaran tidak dapat dibatalkan karena event sudah selesai",
          409
        );
      }

      if (event && new Date(event.start_time) <= new Date()) {
        throw new AppError(
          "Pendaftaran tidak dapat dibatalkan karena event sudah dimulai",
          409
        );
      }

      await registration.update({ status: "cancelled" }, { transaction });
      return registration.id;
    });

    const updatedRegistration = await Registration.findByPk(registrationId, {
      include: REGISTRATION_INCLUDE,
    });

    return sendSuccess(res, {
      statusCode: 200,
      message: "Pendaftaran event berhasil dibatalkan",
      data: serializeRegistration(updatedRegistration),
    });
  } catch (err) {
    return next(err);
  }
}

async function checkInById(req, res, next) {
  try {
    const updated = await performCheckIn({ id: req.params.id }, req.user.id);

    return sendSuccess(res, {
      statusCode: 200,
      message: "Check-in peserta berhasil dicatat",
      data: serializeRegistration(updated),
    });
  } catch (err) {
    return next(err);
  }
}

async function checkInByTicketCode(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      throw new AppError("Body permintaan harus berupa objek JSON", 400);
    }

    const rawCode =
      typeof req.body.ticket_code === "string"
        ? req.body.ticket_code.trim()
        : "";
    if (!rawCode || rawCode.length > 50) {
      throw new AppError("Validasi kode tiket gagal", 400, [
        {
          field: "ticket_code",
          message: "ticket_code wajib diisi maksimal 50 karakter",
        },
      ]);
    }

    const normalizedCode = rawCode.toUpperCase();
    const updated = await performCheckIn(
      { ticket_code: normalizedCode },
      req.user.id
    );

    return sendSuccess(res, {
      statusCode: 200,
      message: "Check-in peserta berdasarkan kode tiket berhasil dicatat",
      data: serializeRegistration(updated),
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  registerToEvent,
  listMyRegistrations,
  getRegistrationById,
  listEventRegistrations,
  cancelRegistration,
  checkInById,
  checkInByTicketCode,
};
