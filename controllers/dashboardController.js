const { Op, fn, col, literal } = require("sequelize");
const {
  Event,
  Category,
  User,
  Registration,
  Announcement,
} = require("../models");
const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/response");

const PUBLISHED_EVENT_STATUSES = ["open", "closed", "completed"];
const UPCOMING_EVENT_STATUSES = ["open", "closed"];
const ACTIVE_REGISTRATION_STATUSES = ["registered", "attended"];

const CATEGORY_INCLUDE = {
  model: Category,
  as: "category",
  attributes: ["id", "name", "slug"],
};

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function calculatePercent(numerator, denominator) {
  if (!denominator || denominator <= 0) {
    return 0;
  }

  return Number(((numerator / denominator) * 100).toFixed(2));
}

function parseListLimit(rawLimit) {
  if (rawLimit === undefined) {
    return 5;
  }

  if (typeof rawLimit !== "string" || !/^\d+$/.test(rawLimit.trim())) {
    throw new AppError("Parameter limit tidak valid", 400, [
      {
        field: "limit",
        message: "Parameter limit harus berupa bilangan bulat antara 1 hingga 20",
      },
    ]);
  }

  const parsed = Number.parseInt(rawLimit.trim(), 10);
  if (parsed < 1 || parsed > 20) {
    throw new AppError("Parameter limit di luar rentang yang diizinkan", 400, [
      {
        field: "limit",
        message: "Parameter limit harus bernilai antara 1 hingga 20",
      },
    ]);
  }

  return parsed;
}

function serializeDashboardEventItem(event, activeCount) {
  const plain =
    typeof event.get === "function" ? event.get({ plain: true }) : event;
  const quota = Number(plain.quota) || 0;
  const active = Number(activeCount) || 0;

  return {
    id: plain.id,
    title: plain.title,
    slug: plain.slug,
    status: plain.status,
    event_type: plain.event_type,
    start_time: plain.start_time,
    end_time: plain.end_time,
    registration_deadline: plain.registration_deadline,
    quota,
    registered_count: active,
    remaining_quota: Math.max(0, quota - active),
    fill_rate_percent: calculatePercent(active, quota),
    category: plain.category || null,
  };
}

async function countActiveRegistrationsMap(eventIds) {
  const countMap = new Map();
  if (!Array.isArray(eventIds) || eventIds.length === 0) {
    return countMap;
  }

  const grouped = await Registration.findAll({
    attributes: ["event_id", [fn("COUNT", col("id")), "active_count"]],
    where: {
      event_id: { [Op.in]: eventIds },
      status: { [Op.in]: ACTIVE_REGISTRATION_STATUSES },
    },
    group: ["event_id"],
    raw: true,
  });

  for (const row of grouped) {
    countMap.set(row.event_id, Number.parseInt(row.active_count, 10) || 0);
  }

  return countMap;
}

async function getOrganizerOverview(req, res, next) {
  try {
    const listLimit = parseListLimit(req.query.limit);
    const organizerId = req.user.id;
    const now = new Date();

    const [
      eventRows,
      upcomingCount,
      registrationRows,
      announcementRows,
      upcomingEventsRaw,
      topEventAggRows,
    ] = await Promise.all([
      Event.findAll({
        attributes: [
          "status",
          [fn("COUNT", col("id")), "total"],
          [fn("COALESCE", fn("SUM", col("quota")), 0), "total_quota"],
        ],
        where: { organizer_id: organizerId },
        group: ["status"],
        raw: true,
      }),
      Event.count({
        where: {
          organizer_id: organizerId,
          status: { [Op.in]: UPCOMING_EVENT_STATUSES },
          start_time: { [Op.gt]: now },
        },
      }),
      Registration.findAll({
        attributes: [
          [col("Registration.status"), "status"],
          [col("event.status"), "event_status"],
          [fn("COUNT", col("Registration.id")), "total"],
        ],
        include: [
          {
            model: Event,
            as: "event",
            attributes: [],
            where: { organizer_id: organizerId },
            required: true,
          },
        ],
        group: [col("Registration.status"), col("event.status")],
        raw: true,
      }),
      Announcement.findAll({
        attributes: [
          [col("Announcement.is_pinned"), "is_pinned"],
          [fn("COUNT", col("Announcement.id")), "total"],
        ],
        include: [
          {
            model: Event,
            as: "event",
            attributes: [],
            where: { organizer_id: organizerId },
            required: true,
          },
        ],
        group: [col("Announcement.is_pinned")],
        raw: true,
      }),
      Event.findAll({
        where: {
          organizer_id: organizerId,
          status: { [Op.in]: UPCOMING_EVENT_STATUSES },
          start_time: { [Op.gt]: now },
        },
        include: [CATEGORY_INCLUDE],
        order: [
          ["start_time", "ASC"],
          ["id", "ASC"],
        ],
        limit: listLimit,
      }),
      Registration.findAll({
        attributes: [
          [col("Registration.event_id"), "event_id"],
          [fn("COUNT", col("Registration.id")), "active_count"],
        ],
        where: {
          status: { [Op.in]: ACTIVE_REGISTRATION_STATUSES },
        },
        include: [
          {
            model: Event,
            as: "event",
            attributes: [],
            where: {
              organizer_id: organizerId,
              status: { [Op.in]: PUBLISHED_EVENT_STATUSES },
            },
            required: true,
          },
        ],
        group: [col("Registration.event_id")],
        order: [
          [fn("COUNT", col("Registration.id")), "DESC"],
          [col("Registration.event_id"), "ASC"],
        ],
        limit: listLimit,
        raw: true,
      }),
    ]);

    const eventsByStatus = {
      draft: 0,
      open: 0,
      closed: 0,
      completed: 0,
      cancelled: 0,
    };

    let totalEvents = 0;
    let totalQuotaAll = 0;
    let publishedQuota = 0;

    for (const row of eventRows) {
      const count = Number.parseInt(row.total, 10) || 0;
      const quotaSum = Number.parseInt(row.total_quota, 10) || 0;

      if (hasOwn(eventsByStatus, row.status)) {
        eventsByStatus[row.status] = count;
      }

      totalEvents += count;
      totalQuotaAll += quotaSum;

      if (PUBLISHED_EVENT_STATUSES.includes(row.status)) {
        publishedQuota += quotaSum;
      }
    }

    const regCounts = {
      registered: 0,
      attended: 0,
      cancelled: 0,
    };

    let publishedActiveRegistrations = 0;

    for (const row of registrationRows) {
      const count = Number.parseInt(row.total, 10) || 0;
      if (hasOwn(regCounts, row.status)) {
        regCounts[row.status] += count;
      }

      if (
        PUBLISHED_EVENT_STATUSES.includes(row.event_status) &&
        ACTIVE_REGISTRATION_STATUSES.includes(row.status)
      ) {
        publishedActiveRegistrations += count;
      }
    }

    const activeCount = regCounts.registered + regCounts.attended;
    const totalRegistrations = activeCount + regCounts.cancelled;

    let totalAnnouncements = 0;
    let pinnedAnnouncements = 0;

    for (const row of announcementRows) {
      const count = Number.parseInt(row.total, 10) || 0;
      totalAnnouncements += count;
      if (row.is_pinned === true || row.is_pinned === "true") {
        pinnedAnnouncements += count;
      }
    }

    const upcomingIds = upcomingEventsRaw.map((ev) => ev.id);
    const topEventIds = topEventAggRows.map((row) => row.event_id);

    const [upcomingCountMap, topEventRecords] = await Promise.all([
      countActiveRegistrationsMap(upcomingIds),
      topEventIds.length > 0
        ? Event.findAll({
            where: { id: { [Op.in]: topEventIds } },
            include: [CATEGORY_INCLUDE],
          })
        : Promise.resolve([]),
    ]);

    const topEventById = new Map(topEventRecords.map((ev) => [ev.id, ev]));

    const upcomingEvents = upcomingEventsRaw.map((ev) =>
      serializeDashboardEventItem(ev, upcomingCountMap.get(ev.id) || 0)
    );

    const topEvents = topEventAggRows
      .map((row) => {
        const eventRecord = topEventById.get(row.event_id);
        if (!eventRecord) {
          return null;
        }
        return serializeDashboardEventItem(
          eventRecord,
          Number.parseInt(row.active_count, 10) || 0
        );
      })
      .filter(Boolean);

    return sendSuccess(res, {
      statusCode: 200,
      message: "Ringkasan dasbor organizer berhasil diambil",
      data: {
        events: {
          total: totalEvents,
          by_status: eventsByStatus,
          upcoming_count: upcomingCount,
          total_quota_all: totalQuotaAll,
          published_quota: publishedQuota,
        },
        registrations: {
          total: totalRegistrations,
          registered: regCounts.registered,
          attended: regCounts.attended,
          cancelled: regCounts.cancelled,
          active_count: activeCount,
          fill_rate_percent: calculatePercent(
            publishedActiveRegistrations,
            publishedQuota
          ),
          attendance_rate_percent: calculatePercent(
            regCounts.attended,
            activeCount
          ),
          cancellation_rate_percent: calculatePercent(
            regCounts.cancelled,
            totalRegistrations
          ),
        },
        announcements: {
          total: totalAnnouncements,
          pinned: pinnedAnnouncements,
        },
        upcoming_events: upcomingEvents,
        top_events: topEvents,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getEventAnalytics(req, res, next) {
  try {
    const event = await Event.findByPk(req.params.id, {
      include: [CATEGORY_INCLUDE],
    });

    if (!event) {
      throw new AppError("Event tidak ditemukan", 404);
    }

    if (event.organizer_id !== req.user.id) {
      throw new AppError(
        "Anda tidak memiliki izin untuk melihat analitik event milik organizer lain",
        403
      );
    }

    const utcDateExpr = literal(
      "TO_CHAR(\"registered_at\" AT TIME ZONE 'UTC', 'YYYY-MM-DD')"
    );

    const [
      registrationRows,
      announcementRows,
      trendRows,
      recentCheckInsRaw,
    ] = await Promise.all([
      Registration.findAll({
        attributes: ["status", [fn("COUNT", col("id")), "total"]],
        where: { event_id: event.id },
        group: ["status"],
        raw: true,
      }),
      Announcement.findAll({
        attributes: ["is_pinned", [fn("COUNT", col("id")), "total"]],
        where: { event_id: event.id },
        group: ["is_pinned"],
        raw: true,
      }),
      Registration.findAll({
        attributes: [
          [utcDateExpr, "date"],
          [fn("COUNT", col("id")), "total"],
        ],
        where: {
          event_id: event.id,
          status: { [Op.in]: ACTIVE_REGISTRATION_STATUSES },
        },
        group: [utcDateExpr],
        order: [[utcDateExpr, "ASC"]],
        raw: true,
      }),
      Registration.findAll({
        where: {
          event_id: event.id,
          status: "attended",
        },
        attributes: ["id", "ticket_code", "checked_in_at"],
        include: [
          {
            model: User,
            as: "participant",
            attributes: ["id", "full_name", "email", "nim_or_id"],
          },
        ],
        order: [
          ["checked_in_at", "DESC"],
          ["id", "ASC"],
        ],
        limit: 5,
      }),
    ]);

    const regCounts = {
      registered: 0,
      attended: 0,
      cancelled: 0,
    };

    for (const row of registrationRows) {
      if (hasOwn(regCounts, row.status)) {
        regCounts[row.status] = Number.parseInt(row.total, 10) || 0;
      }
    }

    const activeCount = regCounts.registered + regCounts.attended;
    const totalRegistrations = activeCount + regCounts.cancelled;
    const quota = Number(event.quota) || 0;

    let totalAnnouncements = 0;
    let pinnedAnnouncements = 0;

    for (const row of announcementRows) {
      const count = Number.parseInt(row.total, 10) || 0;
      totalAnnouncements += count;
      if (row.is_pinned === true || row.is_pinned === "true") {
        pinnedAnnouncements += count;
      }
    }

    const registrationTrend = trendRows.map((row) => ({
      date: row.date,
      count: Number.parseInt(row.total, 10) || 0,
    }));

    const recentCheckIns = recentCheckInsRaw.map((item) => {
      const plain = item.get({ plain: true });
      return {
        registration_id: plain.id,
        ticket_code: plain.ticket_code,
        checked_in_at: plain.checked_in_at,
        participant: plain.participant || null,
      };
    });

    return sendSuccess(res, {
      statusCode: 200,
      message: "Analitik event berhasil diambil",
      data: {
        event: serializeDashboardEventItem(event, activeCount),
        metrics: {
          quota,
          total_registrations: totalRegistrations,
          registered: regCounts.registered,
          attended: regCounts.attended,
          cancelled: regCounts.cancelled,
          active_count: activeCount,
          remaining_quota: Math.max(0, quota - activeCount),
          fill_rate_percent: calculatePercent(activeCount, quota),
          attendance_rate_percent: calculatePercent(
            regCounts.attended,
            activeCount
          ),
          cancellation_rate_percent: calculatePercent(
            regCounts.cancelled,
            totalRegistrations
          ),
        },
        announcements: {
          total: totalAnnouncements,
          pinned: pinnedAnnouncements,
        },
        registration_trend: registrationTrend,
        recent_check_ins: recentCheckIns,
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getOrganizerOverview,
  getEventAnalytics,
};
