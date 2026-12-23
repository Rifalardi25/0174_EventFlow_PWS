const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidUUID(value) {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

function isValidEmail(value) {
  return typeof value === "string" && EMAIL_REGEX.test(value.trim());
}

function parsePagination(query = {}, defaultLimit = 10, maxLimit = 100) {
  const rawPage = Number.parseInt(query.page, 10);
  const rawLimit = Number.parseInt(query.limit, 10);

  const page = Number.isNaN(rawPage) || rawPage < 1 ? 1 : rawPage;
  const limit =
    Number.isNaN(rawLimit) || rawLimit < 1
      ? defaultLimit
      : Math.min(rawLimit, maxLimit);

  const offset = (page - 1) * limit;

  return { page, limit, offset };
}

function buildPaginationMeta(totalItems, page, limit) {
  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / limit);

  return {
    total_items: totalItems,
    total_pages: totalPages,
    current_page: page,
    limit,
    has_next_page: page < totalPages,
    has_prev_page: page > 1,
  };
}

function slugify(text) {
  if (typeof text !== "string") {
    return "";
  }

  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

module.exports = {
  isValidUUID,
  isValidEmail,
  parsePagination,
  buildPaginationMeta,
  slugify,
};
