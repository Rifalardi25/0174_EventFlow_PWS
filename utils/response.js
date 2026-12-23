function sendSuccess(
  res,
  { statusCode = 200, message = "Permintaan berhasil diproses", data = null, meta = null } = {}
) {
  const payload = {
    success: true,
    message,
    data,
  };

  if (meta !== null && meta !== undefined) {
    payload.meta = meta;
  }

  return res.status(statusCode).json(payload);
}

function sendError(
  res,
  { statusCode = 500, message = "Terjadi kesalahan pada server", errors = null } = {}
) {
  const payload = {
    success: false,
    message,
  };

  if (errors !== null && errors !== undefined) {
    payload.errors = errors;
  }

  return res.status(statusCode).json(payload);
}

module.exports = {
  sendSuccess,
  sendError,
};
