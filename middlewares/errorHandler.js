const AppError = require("../utils/appError");
const { sendError } = require("../utils/response");

function notFoundHandler(req, res, next) {
  return next(
    new AppError(`Endpoint ${req.method} ${req.originalUrl} tidak ditemukan`, 404)
  );
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError && err.isOperational) {
    return sendError(res, {
      statusCode: err.statusCode,
      message: err.message,
      errors: err.errors,
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return sendError(res, {
      statusCode: 400,
      message: "Format JSON pada body permintaan tidak valid",
    });
  }

  if (err.name === "TokenExpiredError") {
    return sendError(res, {
      statusCode: 401,
      message: "Token autentikasi telah kedaluwarsa",
    });
  }

  if (err.name === "JsonWebTokenError" || err.name === "NotBeforeError") {
    return sendError(res, {
      statusCode: 401,
      message: "Token autentikasi tidak valid",
    });
  }

  if (err.name === "SequelizeValidationError") {
    const errors = (err.errors || []).map((item) => ({
      field: item.path,
      message: item.message,
    }));

    return sendError(res, {
      statusCode: 400,
      message: "Validasi data gagal",
      errors,
    });
  }

  if (err.name === "SequelizeUniqueConstraintError") {
    const errors = (err.errors || []).map((item) => ({
      field: item.path,
      message: `Nilai pada field ${item.path} sudah digunakan`,
    }));

    return sendError(res, {
      statusCode: 409,
      message: "Data yang dikirim berbenturan dengan data yang sudah ada",
      errors,
    });
  }

  if (err.name === "SequelizeForeignKeyConstraintError") {
    const detail = err.parent && err.parent.detail ? err.parent.detail : "";
    const isStillReferenced = detail.includes("still referenced");

    return sendError(res, {
      statusCode: isStillReferenced ? 409 : 400,
      message: isStillReferenced
        ? "Data tidak dapat dihapus karena masih dirujuk oleh data lain"
        : "Referensi data relasi tidak ditemukan",
    });
  }

  if (err.name === "SequelizeDatabaseError") {
    const pgCode = err.parent ? err.parent.code : null;

    if (pgCode === "22P02") {
      return sendError(res, {
        statusCode: 400,
        message: "Format input tidak sesuai dengan tipe data yang diharapkan",
      });
    }

    if (pgCode === "22001") {
      return sendError(res, {
        statusCode: 400,
        message: "Panjang teks melebihi batas kolom basis data",
      });
    }
  }

  if (
    err.name === "SequelizeConnectionError" ||
    err.name === "SequelizeConnectionRefusedError" ||
    err.name === "SequelizeHostNotFoundError" ||
    err.name === "SequelizeConnectionTimedOutError"
  ) {
    console.error("[Database Connection Error]", err.message);
    return sendError(res, {
      statusCode: 503,
      message: "Layanan basis data sedang tidak tersedia",
    });
  }

  console.error("[Unhandled Error]", err);

  const isProduction = process.env.NODE_ENV === "production";
  return sendError(res, {
    statusCode: 500,
    message: "Terjadi kesalahan internal pada server",
    errors: isProduction ? null : { detail: err.message },
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
