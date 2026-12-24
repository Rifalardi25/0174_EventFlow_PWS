const crypto = require("crypto");
const { Op, fn, col } = require("sequelize");
const { Event, Category, User, Registration } = require("../models");
const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/response");
const {
  isValidUUID,
  parsePagination,
  buildPaginationMeta,
  slugify,
} = require("../utils/validator");

const EVENT_TYPES = ["offline", "online", "hybrid"];
const EVENT_STATUSES = ["draft", "open", "closed", "completed", "cancelled"];
const ALLOWED_CREATE_STATUSES = ["draft", "open"];
const TERMINAL_STATUSES = ["completed", "cancelled"];
const ACTIVE_REGISTRATION_STATUSES = ["registered", "attended"];
const ALLOWED_SORT_FIELDS = [
  "start_time",
  "registration_deadline",
  "created_at",
  "title",
  "quota",
];
const ALLOWED_SORT_ORDERS = ["asc", "desc"];

const ALLOWED_STATUS_TRANSITIONS = {
  draft: ["open", "cancelled"],
  open: ["closed", "completed", "cancelled"],
  closed: ["open", "completed", "cancelled"],
  completed: [],
  cancelled: [],
};

const EVENT_INCLUDE = [
  {
    model: Category,
    as: "category",
    attributes: ["id", "name", "slug"],
  },
  {
    model: User,
    as: "organizer",
    attributes: ["id", "full_name", "email"],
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

function parseDateInput(value, fieldName, errors) {
  if (typeof value !== "string" || value.trim().length === 0) {
    errors.push({
      field: fieldName,
      message: `${fieldName} wajib berupa string tanggal ISO 8601 yang valid`,
    });
    return null;
  }

  const parsed = new Date(value.trim());
  if (Number.isNaN(parsed.getTime())) {
    errors.push({
      field: fieldName,
      message: `Format tanggal pada ${fieldName} tidak valid`,
    });
    return null;
  }

  return parsed;
}

function parseQuotaInput(value, errors) {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > 100000
  ) {
    errors.push({
      field: "quota",
      message: "quota wajib berupa bilangan bulat antara 1 hingga 100000",
    });
    return null;
  }

  return value;
}

function serializeEvent(event, registeredCount = 0) {
  const plain =
    typeof event.get === "function" ? event.get({ plain: true }) : event;
  const quota = Number(plain.quota) || 0;
  const activeCount = Number(registeredCount) || 0;

  return {
    id: plain.id,
    category_id: plain.category_id,
    organizer_id: plain.organizer_id,
    title: plain.title,
    slug: plain.slug,
    description: plain.description,
    location: plain.location,
    event_type: plain.event_type,
    start_time: plain.start_time,
    end_time: plain.end_time,
    registration_deadline: plain.registration_deadline,
    quota,
    registered_count: activeCount,
    remaining_quota: Math.max(0, quota - activeCount),
    status: plain.status,
    category: plain.category || null,
    organizer: plain.organizer || null,
    created_at: plain.created_at,
    updated_at: plain.updated_at,
  };
}

async function countActiveRegistrations(eventId) {
  return Registration.count({
    where: {
      event_id: eventId,
      status: { [Op.in]: ACTIVE_REGISTRATION_STATUSES },
    },
  });
}

async function countActiveRegistrationsMap(eventIds) {
  const countMap = new Map();
  if (!Array.isArray(eventIds) || eventIds.length === 0) {
    return countMap;
  }

  const groupedCounts = await Registration.findAll({
    attributes: [
      "event_id",
      [fn("COUNT", col("id")), "active_count"],
    ],
    where: {
      event_id: { [Op.in]: eventIds },
      status: { [Op.in]: ACTIVE_REGISTRATION_STATUSES },
    },
    group: ["event_id"],
    raw: true,
  });

  for (const row of groupedCounts) {
    countMap.set(row.event_id, Number.parseInt(row.active_count, 10) || 0);
  }

  return countMap;
}

async function resolveUniqueAutoSlug(baseSlug) {
  const cleanBase = baseSlug.slice(0, 150).replace(/-+$/g, "");
  let candidate = cleanBase;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const existing = await Event.findOne({
      where: { slug: candidate },
      attributes: ["id"],
    });

    if (!existing) {
      return candidate;
    }

    const suffix = crypto.randomBytes(3).toString("hex");
    candidate = `${cleanBase.slice(0, 143).replace(/-+$/g, "")}-${suffix}`;
  }

  throw new AppError(
    "Gagal membentuk slug unik secara otomatis, silakan kirim slug khusus",
    409
  );
}

async function ensureSlugAvailable(slug, excludeId = null) {
  const whereClause = { slug };
  if (excludeId) {
    whereClause.id = { [Op.ne]: excludeId };
  }

  const existing = await Event.findOne({
    where: whereClause,
    attributes: ["id"],
  });

  if (existing) {
    throw new AppError("Slug event sudah digunakan", 409, [
      { field: "slug", message: "Slug event sudah digunakan oleh event lain" },
    ]);
  }
}

function assertEventOwnership(event, userId) {
  if (event.organizer_id !== userId) {
    throw new AppError(
      "Anda tidak memiliki izin untuk mengelola event milik organizer lain",
      403
    );
  }
}

async function listEvents(req, res, next) {
  try {
    const { page, limit, offset } = parsePagination(req.query, 10, 100);
    const errors = [];

    const search = readSingleQueryString(req.query, "search", errors);
    const categoryId = readSingleQueryString(req.query, "category_id", errors);
    const categorySlug = readSingleQueryString(req.query, "category", errors);
    const organizerId = readSingleQueryString(
      req.query,
      "organizer_id",
      errors
    );
    const eventType = readSingleQueryString(req.query, "event_type", errors);
    const status = readSingleQueryString(req.query, "status", errors);
    const upcomingRaw = readSingleQueryString(req.query, "upcoming", errors);
    const mineRaw = readSingleQueryString(req.query, "mine", errors);
    const sortByRaw = readSingleQueryString(req.query, "sort_by", errors);
    const sortOrderRaw = readSingleQueryString(req.query, "sort_order", errors);

    if (categoryId && !isValidUUID(categoryId)) {
      errors.push({
        field: "category_id",
        message: "Parameter category_id harus berupa UUID yang valid",
      });
    }

    if (organizerId && !isValidUUID(organizerId)) {
      errors.push({
        field: "organizer_id",
        message: "Parameter organizer_id harus berupa UUID yang valid",
      });
    }

    if (eventType && !EVENT_TYPES.includes(eventType)) {
      errors.push({
        field: "event_type",
        message: `Parameter event_type harus salah satu dari: ${EVENT_TYPES.join(", ")}`,
      });
    }

    if (status && !EVENT_STATUSES.includes(status)) {
      errors.push({
        field: "status",
        message: `Parameter status harus salah satu dari: ${EVENT_STATUSES.join(", ")}`,
      });
    }

    const upcoming = parseBooleanQuery(upcomingRaw, "upcoming", errors);
    const mine = parseBooleanQuery(mineRaw, "mine", errors);

    const sortBy = sortByRaw || "start_time";
    if (!ALLOWED_SORT_FIELDS.includes(sortBy)) {
      errors.push({
        field: "sort_by",
        message: `Parameter sort_by harus salah satu dari: ${ALLOWED_SORT_FIELDS.join(", ")}`,
      });
    }

    const sortOrderNormalized = sortOrderRaw ? sortOrderRaw.toLowerCase() : "asc";
    if (!ALLOWED_SORT_ORDERS.includes(sortOrderNormalized)) {
      errors.push({
        field: "sort_order",
        message: "Parameter sort_order harus bernilai asc atau desc",
      });
    }

    if (errors.length > 0) {
      throw new AppError("Parameter pencarian event tidak valid", 400, errors);
    }

    const isOrganizer = Boolean(req.user && req.user.role === "organizer");

    if (mine === true) {
      if (!req.user) {
        throw new AppError(
          "Autentikasi organizer diperlukan untuk melihat daftar event milik sendiri",
          401
        );
      }
      if (!isOrganizer) {
        throw new AppError(
          "Hanya organizer yang dapat menggunakan filter mine=true",
          403
        );
      }
    }

    if (status === "draft") {
      if (!req.user) {
        throw new AppError(
          "Autentikasi organizer diperlukan untuk melihat event berstatus draft",
          401
        );
      }
      if (!isOrganizer) {
        throw new AppError(
          "Anda tidak memiliki izin untuk melihat event berstatus draft",
          403
        );
      }
    }

    const andConditions = [];

    if (status === "draft") {
      andConditions.push({
        status: "draft",
        organizer_id: req.user.id,
      });
    } else if (status) {
      andConditions.push({ status });
    } else if (isOrganizer) {
      andConditions.push({
        [Op.or]: [
          { status: { [Op.ne]: "draft" } },
          { status: "draft", organizer_id: req.user.id },
        ],
      });
    } else {
      andConditions.push({ status: { [Op.ne]: "draft" } });
    }

    if (mine === true) {
      andConditions.push({ organizer_id: req.user.id });
    }

    if (organizerId) {
      andConditions.push({ organizer_id: organizerId });
    }

    if (categoryId) {
      andConditions.push({ category_id: categoryId });
    }

    if (eventType) {
      andConditions.push({ event_type: eventType });
    }

    if (upcoming === true) {
      andConditions.push({ start_time: { [Op.gt]: new Date() } });
    } else if (upcoming === false) {
      andConditions.push({ start_time: { [Op.lte]: new Date() } });
    }

    if (search) {
      const pattern = `%${escapeLikePattern(search)}%`;
      andConditions.push({
        [Op.or]: [
          { title: { [Op.iLike]: pattern } },
          { description: { [Op.iLike]: pattern } },
          { location: { [Op.iLike]: pattern } },
        ],
      });
    }

    const include = EVENT_INCLUDE.map((item) => {
      if (item.as === "category" && categorySlug) {
        return {
          ...item,
          where: { slug: categorySlug.toLowerCase() },
          required: true,
        };
      }
      return item;
    });

    const sortOrder = sortOrderNormalized.toUpperCase();
    const order =
      sortBy === "created_at"
        ? [
            ["created_at", sortOrder],
            ["id", "ASC"],
          ]
        : [
            [sortBy, sortOrder],
            ["created_at", "DESC"],
          ];

    const { rows, count } = await Event.findAndCountAll({
      where: andConditions.length > 0 ? { [Op.and]: andConditions } : {},
      include,
      order,
      limit,
      offset,
      distinct: true,
    });

    const countMap = await countActiveRegistrationsMap(rows.map((row) => row.id));
    const data = rows.map((row) =>
      serializeEvent(row, countMap.get(row.id) || 0)
    );

    return sendSuccess(res, {
      statusCode: 200,
      message: "Daftar event berhasil diambil",
      data,
      meta: buildPaginationMeta(count, page, limit),
    });
  } catch (err) {
    return next(err);
  }
}

async function getEventById(req, res, next) {
  try {
    const event = await Event.findByPk(req.params.id, {
      include: EVENT_INCLUDE,
    });

    if (!event) {
      throw new AppError("Event tidak ditemukan", 404);
    }

    const isOwnerOrganizer = Boolean(
      req.user &&
        req.user.role === "organizer" &&
        event.organizer_id === req.user.id
    );

    if (event.status === "draft" && !isOwnerOrganizer) {
      throw new AppError("Event tidak ditemukan", 404);
    }

    const activeRegistrations = await countActiveRegistrations(event.id);

    return sendSuccess(res, {
      statusCode: 200,
      message: "Detail event berhasil diambil",
      data: serializeEvent(event, activeRegistrations),
    });
  } catch (err) {
    return next(err);
  }
}

async function createEvent(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      throw new AppError("Body permintaan harus berupa objek JSON", 400);
    }

    const body = req.body;
    const errors = [];

    const categoryId =
      typeof body.category_id === "string" ? body.category_id.trim() : "";
    if (!isValidUUID(categoryId)) {
      errors.push({
        field: "category_id",
        message: "category_id wajib berupa UUID yang valid",
      });
    }

    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title || title.length < 3 || title.length > 150) {
      errors.push({
        field: "title",
        message: "title wajib diisi antara 3 hingga 150 karakter",
      });
    }

    const description =
      typeof body.description === "string" ? body.description.trim() : "";
    if (!description || description.length < 10 || description.length > 10000) {
      errors.push({
        field: "description",
        message: "description wajib diisi antara 10 hingga 10000 karakter",
      });
    }

    const location =
      typeof body.location === "string" ? body.location.trim() : "";
    if (!location || location.length < 2 || location.length > 200) {
      errors.push({
        field: "location",
        message: "location wajib diisi antara 2 hingga 200 karakter",
      });
    }

    let eventType = "offline";
    if (hasOwn(body, "event_type") && body.event_type !== undefined) {
      if (
        typeof body.event_type !== "string" ||
        !EVENT_TYPES.includes(body.event_type.trim())
      ) {
        errors.push({
          field: "event_type",
          message: `event_type harus salah satu dari: ${EVENT_TYPES.join(", ")}`,
        });
      } else {
        eventType = body.event_type.trim();
      }
    }

    let status = "draft";
    if (hasOwn(body, "status") && body.status !== undefined) {
      if (
        typeof body.status !== "string" ||
        !ALLOWED_CREATE_STATUSES.includes(body.status.trim())
      ) {
        errors.push({
          field: "status",
          message: `status saat pembuatan event hanya boleh: ${ALLOWED_CREATE_STATUSES.join(", ")}`,
        });
      } else {
        status = body.status.trim();
      }
    }

    const quota = parseQuotaInput(body.quota, errors);
    const startTime = parseDateInput(body.start_time, "start_time", errors);
    const endTime = parseDateInput(body.end_time, "end_time", errors);
    const registrationDeadline = parseDateInput(
      body.registration_deadline,
      "registration_deadline",
      errors
    );

    const hasCustomSlug =
      hasOwn(body, "slug") &&
      body.slug !== undefined &&
      body.slug !== null &&
      !(typeof body.slug === "string" && body.slug.trim() === "");

    let slugCandidate = "";
    if (hasCustomSlug) {
      if (typeof body.slug !== "string") {
        errors.push({
          field: "slug",
          message: "slug harus berupa teks",
        });
      } else {
        slugCandidate = slugify(body.slug);
        if (!slugCandidate || slugCandidate.length > 160) {
          errors.push({
            field: "slug",
            message:
              "slug harus mengandung huruf atau angka dan maksimal 160 karakter",
          });
        }
      }
    } else if (title) {
      slugCandidate = slugify(title);
      if (!slugCandidate) {
        errors.push({
          field: "title",
          message: "title harus mengandung huruf atau angka untuk membentuk slug",
        });
      }
    }

    if (startTime && endTime && registrationDeadline) {
      const now = new Date();

      if (registrationDeadline <= now) {
        errors.push({
          field: "registration_deadline",
          message: "registration_deadline harus berada di masa depan",
        });
      }

      if (startTime <= now) {
        errors.push({
          field: "start_time",
          message: "start_time harus berada di masa depan",
        });
      }

      if (registrationDeadline >= startTime) {
        errors.push({
          field: "registration_deadline",
          message: "registration_deadline harus lebih awal daripada start_time",
        });
      }

      if (endTime <= startTime) {
        errors.push({
          field: "end_time",
          message: "end_time harus lebih akhir daripada start_time",
        });
      }
    }

    if (errors.length > 0) {
      throw new AppError("Validasi pembuatan event gagal", 400, errors);
    }

    const category = await Category.findByPk(categoryId, {
      attributes: ["id"],
    });
    if (!category) {
      throw new AppError("Kategori tidak ditemukan", 404);
    }

    let finalSlug = slugCandidate;
    if (hasCustomSlug) {
      await ensureSlugAvailable(finalSlug);
    } else {
      finalSlug = await resolveUniqueAutoSlug(slugCandidate);
    }

    const created = await Event.create({
      category_id: categoryId,
      organizer_id: req.user.id,
      title,
      slug: finalSlug,
      description,
      location,
      event_type: eventType,
      start_time: startTime,
      end_time: endTime,
      registration_deadline: registrationDeadline,
      quota,
      status,
    });

    const eventWithRelations = await Event.findByPk(created.id, {
      include: EVENT_INCLUDE,
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: "Event berhasil dibuat",
      data: serializeEvent(eventWithRelations, 0),
    });
  } catch (err) {
    return next(err);
  }
}

async function updateEvent(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      throw new AppError("Body permintaan harus berupa objek JSON", 400);
    }

    const event = await Event.findByPk(req.params.id);
    if (!event) {
      throw new AppError("Event tidak ditemukan", 404);
    }

    assertEventOwnership(event, req.user.id);

    if (TERMINAL_STATUSES.includes(event.status)) {
      throw new AppError(
        `Event dengan status ${event.status} bersifat final dan tidak dapat diubah lagi`,
        409
      );
    }

    const body = req.body;
    const updates = {};
    const errors = [];

    if (hasOwn(body, "category_id")) {
      const categoryId =
        typeof body.category_id === "string" ? body.category_id.trim() : "";
      if (!isValidUUID(categoryId)) {
        errors.push({
          field: "category_id",
          message: "category_id wajib berupa UUID yang valid",
        });
      } else {
        updates.category_id = categoryId;
      }
    }

    if (hasOwn(body, "title")) {
      const title = typeof body.title === "string" ? body.title.trim() : "";
      if (!title || title.length < 3 || title.length > 150) {
        errors.push({
          field: "title",
          message: "title wajib diisi antara 3 hingga 150 karakter",
        });
      } else {
        updates.title = title;
      }
    }

    if (hasOwn(body, "slug")) {
      if (typeof body.slug !== "string") {
        errors.push({
          field: "slug",
          message: "slug harus berupa teks",
        });
      } else {
        const slug = slugify(body.slug);
        if (!slug || slug.length > 160) {
          errors.push({
            field: "slug",
            message:
              "slug harus mengandung huruf atau angka dan maksimal 160 karakter",
          });
        } else {
          updates.slug = slug;
        }
      }
    }

    if (hasOwn(body, "description")) {
      const description =
        typeof body.description === "string" ? body.description.trim() : "";
      if (!description || description.length < 10 || description.length > 10000) {
        errors.push({
          field: "description",
          message: "description wajib diisi antara 10 hingga 10000 karakter",
        });
      } else {
        updates.description = description;
      }
    }

    if (hasOwn(body, "location")) {
      const location =
        typeof body.location === "string" ? body.location.trim() : "";
      if (!location || location.length < 2 || location.length > 200) {
        errors.push({
          field: "location",
          message: "location wajib diisi antara 2 hingga 200 karakter",
        });
      } else {
        updates.location = location;
      }
    }

    if (hasOwn(body, "event_type")) {
      if (
        typeof body.event_type !== "string" ||
        !EVENT_TYPES.includes(body.event_type.trim())
      ) {
        errors.push({
          field: "event_type",
          message: `event_type harus salah satu dari: ${EVENT_TYPES.join(", ")}`,
        });
      } else {
        updates.event_type = body.event_type.trim();
      }
    }

    if (hasOwn(body, "quota")) {
      const quota = parseQuotaInput(body.quota, errors);
      if (quota !== null) {
        updates.quota = quota;
      }
    }

    let statusTransitionError = null;
    if (hasOwn(body, "status")) {
      if (
        typeof body.status !== "string" ||
        !EVENT_STATUSES.includes(body.status.trim())
      ) {
        errors.push({
          field: "status",
          message: `status harus salah satu dari: ${EVENT_STATUSES.join(", ")}`,
        });
      } else {
        const nextStatus = body.status.trim();
        if (nextStatus !== event.status) {
          const allowed = ALLOWED_STATUS_TRANSITIONS[event.status] || [];
          if (!allowed.includes(nextStatus)) {
            statusTransitionError = `Transisi status dari ${event.status} ke ${nextStatus} tidak diizinkan`;
          } else {
            updates.status = nextStatus;
          }
        } else {
          updates.status = event.status;
        }
      }
    }

    const startTimeProvided = hasOwn(body, "start_time");
    const endTimeProvided = hasOwn(body, "end_time");
    const deadlineProvided = hasOwn(body, "registration_deadline");

    if (startTimeProvided) {
      const parsed = parseDateInput(body.start_time, "start_time", errors);
      if (parsed) {
        updates.start_time = parsed;
      }
    }

    if (endTimeProvided) {
      const parsed = parseDateInput(body.end_time, "end_time", errors);
      if (parsed) {
        updates.end_time = parsed;
      }
    }

    if (deadlineProvided) {
      const parsed = parseDateInput(
        body.registration_deadline,
        "registration_deadline",
        errors
      );
      if (parsed) {
        updates.registration_deadline = parsed;
      }
    }

    if (errors.length > 0) {
      throw new AppError("Validasi pembaruan event gagal", 400, errors);
    }

    if (statusTransitionError) {
      throw new AppError(statusTransitionError, 409);
    }

    if (Object.keys(updates).length === 0) {
      throw new AppError(
        "Minimal satu field yang valid harus dikirim untuk diperbarui",
        400
      );
    }

    const effectiveStart = updates.start_time || new Date(event.start_time);
    const effectiveEnd = updates.end_time || new Date(event.end_time);
    const effectiveDeadline =
      updates.registration_deadline || new Date(event.registration_deadline);
    const targetStatus = updates.status || event.status;

    const scheduleErrors = [];
    const now = new Date();

    if (effectiveDeadline >= effectiveStart) {
      scheduleErrors.push({
        field: "registration_deadline",
        message: "registration_deadline harus lebih awal daripada start_time",
      });
    }

    if (effectiveEnd <= effectiveStart) {
      scheduleErrors.push({
        field: "end_time",
        message: "end_time harus lebih akhir daripada start_time",
      });
    }

    if (targetStatus === "draft" || targetStatus === "open") {
      if (deadlineProvided && effectiveDeadline <= now) {
        scheduleErrors.push({
          field: "registration_deadline",
          message: "registration_deadline baru harus berada di masa depan",
        });
      }

      if (startTimeProvided && effectiveStart <= now) {
        scheduleErrors.push({
          field: "start_time",
          message: "start_time baru harus berada di masa depan",
        });
      }
    }

    if (scheduleErrors.length > 0) {
      throw new AppError("Validasi jadwal event gagal", 400, scheduleErrors);
    }

    if (event.status === "closed" && targetStatus === "open") {
      if (effectiveDeadline <= now) {
        throw new AppError(
          "Perpanjang registration_deadline ke masa depan sebelum membuka kembali event",
          409
        );
      }
    }

    if (updates.category_id && updates.category_id !== event.category_id) {
      const category = await Category.findByPk(updates.category_id, {
        attributes: ["id"],
      });
      if (!category) {
        throw new AppError("Kategori tidak ditemukan", 404);
      }
    }

    if (updates.slug && updates.slug !== event.slug) {
      await ensureSlugAvailable(updates.slug, event.id);
    }

    const activeRegistrations = await countActiveRegistrations(event.id);
    if (updates.quota !== undefined && updates.quota < activeRegistrations) {
      throw new AppError(
        `Kuota tidak dapat diturunkan menjadi ${updates.quota} karena sudah ada ${activeRegistrations} peserta aktif`,
        409
      );
    }

    await event.update(updates);

    const updatedEvent = await Event.findByPk(event.id, {
      include: EVENT_INCLUDE,
    });

    return sendSuccess(res, {
      statusCode: 200,
      message: "Event berhasil diperbarui",
      data: serializeEvent(updatedEvent, activeRegistrations),
    });
  } catch (err) {
    return next(err);
  }
}

async function updateEventStatus(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      throw new AppError("Body permintaan harus berupa objek JSON", 400);
    }

    const event = await Event.findByPk(req.params.id);
    if (!event) {
      throw new AppError("Event tidak ditemukan", 404);
    }

    assertEventOwnership(event, req.user.id);

    const nextStatus =
      typeof req.body.status === "string" ? req.body.status.trim() : "";
    if (!EVENT_STATUSES.includes(nextStatus)) {
      throw new AppError("Status event tidak valid", 400, [
        {
          field: "status",
          message: `status harus salah satu dari: ${EVENT_STATUSES.join(", ")}`,
        },
      ]);
    }

    if (nextStatus === event.status) {
      throw new AppError(`Event sudah berada pada status ${event.status}`, 409);
    }

    const allowed = ALLOWED_STATUS_TRANSITIONS[event.status] || [];
    if (!allowed.includes(nextStatus)) {
      throw new AppError(
        `Transisi status dari ${event.status} ke ${nextStatus} tidak diizinkan`,
        409
      );
    }

    if (event.status === "closed" && nextStatus === "open") {
      if (new Date(event.registration_deadline) <= new Date()) {
        throw new AppError(
          "Perpanjang registration_deadline ke masa depan sebelum membuka kembali event",
          409
        );
      }
    }

    await event.update({ status: nextStatus });

    const activeRegistrations = await countActiveRegistrations(event.id);
    const updatedEvent = await Event.findByPk(event.id, {
      include: EVENT_INCLUDE,
    });

    return sendSuccess(res, {
      statusCode: 200,
      message: `Status event berhasil diubah menjadi ${nextStatus}`,
      data: serializeEvent(updatedEvent, activeRegistrations),
    });
  } catch (err) {
    return next(err);
  }
}

async function deleteEvent(req, res, next) {
  try {
    const event = await Event.findByPk(req.params.id);
    if (!event) {
      throw new AppError("Event tidak ditemukan", 404);
    }

    assertEventOwnership(event, req.user.id);

    const activeRegistrations = await countActiveRegistrations(event.id);
    if (activeRegistrations > 0) {
      throw new AppError(
        `Event tidak dapat dihapus karena masih memiliki ${activeRegistrations} peserta aktif. Ubah status menjadi cancelled untuk membatalkan kegiatan.`,
        409
      );
    }

    const totalRegistrations = await Registration.count({
      where: { event_id: event.id },
    });
    if (totalRegistrations > 0) {
      throw new AppError(
        `Event tidak dapat dihapus karena memiliki ${totalRegistrations} riwayat registrasi. Ubah status menjadi cancelled agar data historis tetap terjaga.`,
        409
      );
    }

    await event.destroy();

    return sendSuccess(res, {
      statusCode: 200,
      message: "Event berhasil dihapus",
      data: null,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listEvents,
  getEventById,
  createEvent,
  updateEvent,
  updateEventStatus,
  deleteEvent,
};
