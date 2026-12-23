const { Op, fn, col, where: sqlWhere } = require("sequelize");
const { Category, Event } = require("../models");
const AppError = require("../utils/appError");
const { sendSuccess } = require("../utils/response");
const {
  parsePagination,
  buildPaginationMeta,
  slugify,
} = require("../utils/validator");

const CATEGORY_ATTRIBUTES = [
  "id",
  "name",
  "slug",
  "description",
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

function serializeCategory(category) {
  const plain =
    typeof category.get === "function"
      ? category.get({ plain: true })
      : category;

  return {
    id: plain.id,
    name: plain.name,
    slug: plain.slug,
    description: plain.description,
    created_at: plain.created_at,
    updated_at: plain.updated_at,
  };
}

function parseDescription(value, errors) {
  if (value === null) {
    return null;
  }

  if (typeof value !== "string") {
    errors.push({
      field: "description",
      message: "description harus berupa teks atau null",
    });
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

async function ensureUniqueCategory({ name, slug, excludeId = null }) {
  const orConditions = [];

  if (name !== undefined) {
    orConditions.push(sqlWhere(fn("LOWER", col("name")), name.toLowerCase()));
  }

  if (slug !== undefined) {
    orConditions.push({ slug });
  }

  if (orConditions.length === 0) {
    return;
  }

  const whereClause = { [Op.or]: orConditions };
  if (excludeId) {
    whereClause.id = { [Op.ne]: excludeId };
  }

  const existing = await Category.findOne({
    where: whereClause,
    attributes: ["id", "name", "slug"],
  });

  if (!existing) {
    return;
  }

  const errors = [];
  if (name !== undefined && existing.name.toLowerCase() === name.toLowerCase()) {
    errors.push({
      field: "name",
      message: "Nama kategori sudah digunakan",
    });
  }

  if (slug !== undefined && existing.slug === slug) {
    errors.push({
      field: "slug",
      message: "Slug kategori sudah digunakan",
    });
  }

  throw new AppError(
    "Kategori dengan nama atau slug tersebut sudah ada",
    409,
    errors
  );
}

async function listCategories(req, res, next) {
  try {
    const { page, limit, offset } = parsePagination(req.query, 10, 100);
    const whereClause = {};

    if (req.query.search !== undefined) {
      if (typeof req.query.search !== "string") {
        throw new AppError("Parameter search harus berupa teks", 400, [
          {
            field: "search",
            message: "Parameter search tidak boleh berupa array",
          },
        ]);
      }

      const keyword = req.query.search.trim();
      if (keyword.length > 0) {
        const pattern = `%${escapeLikePattern(keyword)}%`;
        whereClause[Op.or] = [
          { name: { [Op.iLike]: pattern } },
          { description: { [Op.iLike]: pattern } },
        ];
      }
    }

    const { rows, count } = await Category.findAndCountAll({
      where: whereClause,
      attributes: CATEGORY_ATTRIBUTES,
      order: [
        ["name", "ASC"],
        ["created_at", "ASC"],
      ],
      limit,
      offset,
    });

    return sendSuccess(res, {
      statusCode: 200,
      message: "Daftar kategori berhasil diambil",
      data: rows.map(serializeCategory),
      meta: buildPaginationMeta(count, page, limit),
    });
  } catch (err) {
    return next(err);
  }
}

async function getCategoryById(req, res, next) {
  try {
    const category = await Category.findByPk(req.params.id, {
      attributes: CATEGORY_ATTRIBUTES,
    });

    if (!category) {
      throw new AppError("Kategori tidak ditemukan", 404);
    }

    return sendSuccess(res, {
      statusCode: 200,
      message: "Detail kategori berhasil diambil",
      data: serializeCategory(category),
    });
  } catch (err) {
    return next(err);
  }
}

async function createCategory(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      throw new AppError("Body permintaan harus berupa objek JSON", 400);
    }

    const body = req.body;
    const errors = [];

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length < 2 || name.length > 80) {
      errors.push({
        field: "name",
        message: "name wajib diisi antara 2 hingga 80 karakter",
      });
    }

    let slug = "";
    if (
      body.slug === undefined ||
      body.slug === null ||
      (typeof body.slug === "string" && body.slug.trim() === "")
    ) {
      slug = slugify(name);
    } else if (typeof body.slug !== "string") {
      errors.push({
        field: "slug",
        message: "slug harus berupa teks",
      });
    } else {
      slug = slugify(body.slug);
    }

    if (name && !errors.some((item) => item.field === "slug")) {
      if (!slug || slug.length > 100) {
        errors.push({
          field: "slug",
          message:
            "slug harus mengandung huruf atau angka dan maksimal 100 karakter",
        });
      }
    }

    let description = null;
    if (hasOwn(body, "description") && body.description !== undefined) {
      description = parseDescription(body.description, errors);
    }

    if (errors.length > 0) {
      throw new AppError("Validasi kategori gagal", 400, errors);
    }

    await ensureUniqueCategory({ name, slug });

    const category = await Category.create({
      name,
      slug,
      description,
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: "Kategori berhasil dibuat",
      data: serializeCategory(category),
    });
  } catch (err) {
    return next(err);
  }
}

async function updateCategory(req, res, next) {
  try {
    if (!isPlainObject(req.body)) {
      throw new AppError("Body permintaan harus berupa objek JSON", 400);
    }

    const body = req.body;
    const category = await Category.findByPk(req.params.id);

    if (!category) {
      throw new AppError("Kategori tidak ditemukan", 404);
    }

    const updates = {};
    const errors = [];

    if (hasOwn(body, "name")) {
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name || name.length < 2 || name.length > 80) {
        errors.push({
          field: "name",
          message: "name wajib diisi antara 2 hingga 80 karakter",
        });
      } else {
        updates.name = name;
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
        if (!slug || slug.length > 100) {
          errors.push({
            field: "slug",
            message:
              "slug harus mengandung huruf atau angka dan maksimal 100 karakter",
          });
        } else {
          updates.slug = slug;
        }
      }
    }

    if (hasOwn(body, "description") && body.description !== undefined) {
      updates.description = parseDescription(body.description, errors);
    }

    if (errors.length > 0) {
      throw new AppError("Validasi pembaruan kategori gagal", 400, errors);
    }

    if (Object.keys(updates).length === 0) {
      throw new AppError(
        "Minimal satu field (name, slug, atau description) harus dikirim untuk diperbarui",
        400
      );
    }

    await ensureUniqueCategory({
      name: updates.name,
      slug: updates.slug,
      excludeId: category.id,
    });

    await category.update(updates);

    return sendSuccess(res, {
      statusCode: 200,
      message: "Kategori berhasil diperbarui",
      data: serializeCategory(category),
    });
  } catch (err) {
    return next(err);
  }
}

async function deleteCategory(req, res, next) {
  try {
    const category = await Category.findByPk(req.params.id);

    if (!category) {
      throw new AppError("Kategori tidak ditemukan", 404);
    }

    const relatedEventsCount = await Event.count({
      where: { category_id: category.id },
    });

    if (relatedEventsCount > 0) {
      throw new AppError(
        `Kategori tidak dapat dihapus karena masih digunakan oleh ${relatedEventsCount} event`,
        409
      );
    }

    await category.destroy();

    return sendSuccess(res, {
      statusCode: 200,
      message: "Kategori berhasil dihapus",
      data: null,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory,
};
