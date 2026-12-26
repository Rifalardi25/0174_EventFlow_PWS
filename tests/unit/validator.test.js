const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const AppError = require("../../utils/appError");
const {
  isValidUUID,
  isValidEmail,
  slugify,
  parsePagination,
  buildPaginationMeta,
} = require("../../utils/validator");

describe("utils/appError dan utils/validator unit tests", () => {
  it("AppError menyimpan message, statusCode, dan daftar errors secara akurat", () => {
    const details = [{ field: "email", message: "Format email tidak valid" }];
    const err = new AppError("Validasi gagal", 400, details);

    assert.ok(err instanceof Error);
    assert.equal(err.message, "Validasi gagal");
    assert.equal(err.statusCode, 400);
    assert.deepEqual(err.errors, details);
  });

  it("isValidUUID membedakan UUID RFC 4122 valid dan input tidak sah", () => {
    assert.equal(isValidUUID("550e8400-e29b-41d4-a716-446655440000"), true);
    assert.equal(isValidUUID("  550E8400-E29B-41D4-A716-446655440000  "), true);
    assert.equal(isValidUUID("550e8400-e29b-61d4-a716-446655440000"), false);
    assert.equal(isValidUUID("bukan-uuid"), false);
    assert.equal(isValidUUID(""), false);
    assert.equal(isValidUUID(null), false);
    assert.equal(isValidUUID(12345), false);
  });

  it("isValidEmail memvalidasi format email dasar secara konsisten", () => {
    assert.equal(isValidEmail("raka.pratama@eventflow.id"), true);
    assert.equal(isValidEmail("  Admin@Kampus.AC.ID  "), true);
    assert.equal(isValidEmail("tanpa-at.com"), false);
    assert.equal(isValidEmail("spasi di@email.com"), false);
    assert.equal(isValidEmail(""), false);
    assert.equal(isValidEmail(null), false);
  });

  it("slugify menormalisasi judul menjadi slug aman sesuai aturan sanitasi validator", () => {
    assert.equal(
      slugify("  Workshop REST API & PostgreSQL 2026!  "),
      "workshop-rest-api-postgresql-2026"
    );
    assert.equal(
      slugify("Seminar - - Nasional   Kampus"),
      "seminar-nasional-kampus"
    );
    assert.equal(slugify("Event_Khusus_2026"), "eventkhusus2026");
    assert.equal(slugify("-Judul Awal Akhir-"), "judul-awal-akhir");
    assert.equal(slugify("!!!@@@###"), "");
    assert.equal(slugify(null), "");
    assert.equal(slugify(123), "");
  });

  it("parsePagination menerapkan nilai bawaan, batas maxLimit, dan fallback aman", () => {
    assert.deepEqual(parsePagination({}, 10, 100), {
      page: 1,
      limit: 10,
      offset: 0,
    });
    assert.deepEqual(parsePagination({ page: "3", limit: "15" }, 10, 100), {
      page: 3,
      limit: 15,
      offset: 30,
    });
    assert.deepEqual(parsePagination({ page: "0", limit: "-5" }, 10, 100), {
      page: 1,
      limit: 10,
      offset: 0,
    });
    assert.deepEqual(parsePagination({ page: "abc", limit: "500" }, 10, 100), {
      page: 1,
      limit: 100,
      offset: 0,
    });
  });

  it("buildPaginationMeta menghitung total halaman, current_page, dan flag navigasi secara tepat", () => {
    assert.deepEqual(buildPaginationMeta(35, 2, 10), {
      total_items: 35,
      total_pages: 4,
      current_page: 2,
      limit: 10,
      has_next_page: true,
      has_prev_page: true,
    });

    assert.deepEqual(buildPaginationMeta(20, 2, 10), {
      total_items: 20,
      total_pages: 2,
      current_page: 2,
      limit: 10,
      has_next_page: false,
      has_prev_page: true,
    });

    assert.deepEqual(buildPaginationMeta(0, 1, 10), {
      total_items: 0,
      total_pages: 0,
      current_page: 1,
      limit: 10,
      has_next_page: false,
      has_prev_page: false,
    });
  });
});
