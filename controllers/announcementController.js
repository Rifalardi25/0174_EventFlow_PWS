const { Op } = require("sequelize");
const { Announcement, Event, User } = require("../models");
const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/response");
const {
  parsePagination,
  buildPaginationMeta,
} = require("../utils/validator");

const ANNOUNCEMENT_INCLUDE = [
  {
    model: User,
    as: "author",
    attributes: ["id", "full_name", "email"],
  },
  {
    model: Event,
    as: "event",
    attributes: ["id", "title", "slug", "status"],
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

function serializeAnnouncement(announcement) {
  const plain =
    typeof announcement.get === "function"
      ? announcement.get({ plain: true })
      : announcement;

  return {
    id: plain.id,
    event_id: plain.event_id,
    created_by: plain.created_by,
    title: plain.title,
    content: plain.content,
    is_pinned: Boolean(plain.is_pinned),
    published_at: plain.published_at,
    author: plain.author || null,
    event: plain.event || null,
    created_at: plain.created_at,
    updated_at: plain.updated_at,
  };
}

async function loadParentEvent(eventId) {
  const event = await Event.findByPk(eventId, {
    attributes: ["id", "organizer_id", "title", "slug", "status"],
  });

  if (!event) {
    throw new AppError("Event tidak ditemukan", 404);
  }

  return event;
}

function assertEventVisible(event, user) {
  const isOwnerOrganizer = Boolean(
    user && user.role === "organizer" && event.organizer_id === user.id
  );

  if (event.status === "draft" && !isOwnerOrganizer) {
    throw new AppError("Event tidak ditemukan", 404);
  }
}

function assertEventOwnership(event, userId) {
  if (event.organizer_id !== userId) {
    throw new AppError(
      "Anda tidak memiliki izin untuk mengelola pengumuman pada event milik organizer lain",
      403
    );
  }
}

async function listEventAnnouncements(req, res, next) {
  try {
    const event = await loadParentEvent(req.params.eventId);
    assertEventVisible(event, req.user);

    const { page, limit, offset } = parsePagination(req.query, 10, 100);
    const errors = [];

    const search = readSingleQueryString(req.query, "search", errors);
    const isPinnedRaw = readSingleQueryString(req.query, "is_pinned", errors);
    const isPinned = parseBooleanQuery(isPinnedRaw, "is_pinned", errors);

    if (errors.length > 0) {
      throw new AppError(
        "Parameter pencarian pengumuman tidak valid",
        400,
        errors
      );
    }

    const andConditions = [{ event_id: event.id }];

    if (isPinned !== null) {
      andConditions.push({ is_pinned: isPinned });
    }

    if (search) {
      const pattern = `%${escapeLikePattern(search)}%`;
      andConditions.push({
        [Op.or]: [
          { title: { [Op.iLike]: pattern } },
          { content: { [Op.iLike]: pattern } },
        ],
      });
    }

    const { rows, count } = await Announcement.findAndCountAll({
      where: { [Op.and]: andConditions },
      include: ANNOUNCEMENT_INCLUDE,
      order: [
        ["is_pinned", "DESC"],
        ["published_at", "DESC"],
        ["created_at", "DESC"],
        ["id", "ASC"],
      ],
      limit,
      offset,
      distinct: true,
    });

    return sendSuccess(res, {
      statusCode: 200,
      message: "Daftar pengumuman event berhasil diambil",
      data: rows.map(serializeAnnouncement),
      meta: buildPaginationMeta(count, page, limit),
    });
  } catch (err) {
    return next(err);
  }
}

async function getEventAnnouncementById(req, res, next) {
  try {
    const event = await loadParentEvent(req.params.eventId);
    assertEventVisible(event, req.user);

    const announcement = await Announcement.findOne({
      where: {
        id: req.params.announcementId,
        event_id: event.id,
      },
      include: ANNOUNCEMENT_INCLUDE,
    });

    if (!announcement) {
      throw new AppError("Pengumuman tidak ditemukan pada event ini", 404);
    }

    return sendSuccess(res, {
      statusCode: 200,
      message: "Detail pengumuman event berhasil diambil",
      data: serializeAnnouncement(announcement),
    });
  } catch (err) {
    return next(err);
  }
}

async function createAnnouncement(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      throw new AppError("Body permintaan harus berupa objek JSON", 400);
    }

    const event = await loadParentEvent(req.params.eventId);
    assertEventOwnership(event, req.user.id);

    const body = req.body;
    const errors = [];

    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title || title.length < 3 || title.length > 150) {
      errors.push({
        field: "title",
        message: "title wajib diisi antara 3 hingga 150 karakter",
      });
    }

    const content = typeof body.content === "string" ? body.content.trim() : "";
    if (!content || content.length < 5 || content.length > 10000) {
      errors.push({
        field: "content",
        message: "content wajib diisi antara 5 hingga 10000 karakter",
      });
    }

    let isPinned = false;
    if (hasOwn(body, "is_pinned") && body.is_pinned !== undefined) {
      if (typeof body.is_pinned !== "boolean") {
        errors.push({
          field: "is_pinned",
          message: "is_pinned harus berupa nilai boolean (true atau false)",
        });
      } else {
        isPinned = body.is_pinned;
      }
    }

    if (errors.length > 0) {
      throw new AppError("Validasi pembuatan pengumuman gagal", 400, errors);
    }

    const created = await Announcement.create({
      event_id: event.id,
      created_by: req.user.id,
      title,
      content,
      is_pinned: isPinned,
      published_at: new Date(),
    });

    const fullAnnouncement = await Announcement.findByPk(created.id, {
      include: ANNOUNCEMENT_INCLUDE,
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: "Pengumuman event berhasil dibuat",
      data: serializeAnnouncement(fullAnnouncement),
    });
  } catch (err) {
    return next(err);
  }
}

async function updateAnnouncement(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      throw new AppError("Body permintaan harus berupa objek JSON", 400);
    }

    const event = await loadParentEvent(req.params.eventId);
    assertEventOwnership(event, req.user.id);

    const announcement = await Announcement.findOne({
      where: {
        id: req.params.announcementId,
        event_id: event.id,
      },
    });

    if (!announcement) {
      throw new AppError("Pengumuman tidak ditemukan pada event ini", 404);
    }

    const body = req.body;
    const updates = {};
    const errors = [];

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

    if (hasOwn(body, "content")) {
      const content =
        typeof body.content === "string" ? body.content.trim() : "";
      if (!content || content.length < 5 || content.length > 10000) {
        errors.push({
          field: "content",
          message: "content wajib diisi antara 5 hingga 10000 karakter",
        });
      } else {
        updates.content = content;
      }
    }

    if (hasOwn(body, "is_pinned")) {
      if (typeof body.is_pinned !== "boolean") {
        errors.push({
          field: "is_pinned",
          message: "is_pinned harus berupa nilai boolean (true atau false)",
        });
      } else {
        updates.is_pinned = body.is_pinned;
      }
    }

    if (errors.length > 0) {
      throw new AppError("Validasi pembaruan pengumuman gagal", 400, errors);
    }

    if (Object.keys(updates).length === 0) {
      throw new AppError(
        "Minimal satu field (title, content, atau is_pinned) harus dikirim untuk diperbarui",
        400
      );
    }

    await announcement.update(updates);

    const updatedAnnouncement = await Announcement.findByPk(announcement.id, {
      include: ANNOUNCEMENT_INCLUDE,
    });

    return sendSuccess(res, {
      statusCode: 200,
      message: "Pengumuman event berhasil diperbarui",
      data: serializeAnnouncement(updatedAnnouncement),
    });
  } catch (err) {
    return next(err);
  }
}

async function deleteAnnouncement(req, res, next) {
  try {
    const event = await loadParentEvent(req.params.eventId);
    assertEventOwnership(event, req.user.id);

    const announcement = await Announcement.findOne({
      where: {
        id: req.params.announcementId,
        event_id: event.id,
      },
    });

    if (!announcement) {
      throw new AppError("Pengumuman tidak ditemukan pada event ini", 404);
    }

    await announcement.destroy();

    return sendSuccess(res, {
      statusCode: 200,
      message: "Pengumuman event berhasil dihapus",
      data: null,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listEventAnnouncements,
  getEventAnnouncementById,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
};
