const categoryPaths = {
  "/api/categories": {
    get: {
      tags: ["Categories"],
      summary: "Daftar kategori event publik",
      description:
        "Menampilkan daftar kategori event secara alfabetis dengan dukungan pencarian aman (wildcard LIKE dinetralkan) serta paginasi.",
      parameters: [
        { $ref: "#/components/parameters/PageQuery" },
        { $ref: "#/components/parameters/LimitQuery" },
        {
          name: "search",
          in: "query",
          required: false,
          description: "Kata kunci pencarian pada nama atau deskripsi kategori.",
          schema: { type: "string", example: "workshop" },
        },
      ],
      responses: {
        200: {
          description: "Daftar kategori berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Daftar kategori berhasil diambil",
                  },
                  data: {
                    type: "array",
                    items: { $ref: "#/components/schemas/Category" },
                  },
                  meta: { $ref: "#/components/schemas/PaginationMeta" },
                },
              },
            },
          },
        },
        400: { $ref: "#/components/responses/BadRequest" },
        429: { $ref: "#/components/responses/TooManyRequests" },
      },
    },
    post: {
      tags: ["Categories"],
      summary: "Membuat kategori event baru (Khusus Organizer)",
      description:
        "Menambahkan kategori baru dengan pengecekan keunikan nama (case-insensitive) dan slug. Slug otomatis dibentuk dari nama apabila tidak dikirim.",
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["name"],
              properties: {
                name: {
                  type: "string",
                  minLength: 2,
                  maxLength: 80,
                  example: "Kuliah Umum",
                },
                slug: {
                  type: "string",
                  maxLength: 100,
                  example: "kuliah-umum",
                },
                description: {
                  type: "string",
                  nullable: true,
                  example: "Sesi perkuliahan terbuka bersama pakar tamu.",
                },
              },
            },
          },
        },
      },
      responses: {
        201: {
          description: "Kategori berhasil dibuat",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Kategori berhasil dibuat",
                  },
                  data: { $ref: "#/components/schemas/Category" },
                },
              },
            },
          },
        },
        400: { $ref: "#/components/responses/BadRequest" },
        401: { $ref: "#/components/responses/Unauthorized" },
        403: { $ref: "#/components/responses/Forbidden" },
        409: { $ref: "#/components/responses/Conflict" },
      },
    },
  },
  "/api/categories/{id}": {
    get: {
      tags: ["Categories"],
      summary: "Detail kategori berdasarkan UUID",
      parameters: [{ $ref: "#/components/parameters/UuidPathId" }],
      responses: {
        200: {
          description: "Detail kategori berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Detail kategori berhasil diambil",
                  },
                  data: { $ref: "#/components/schemas/Category" },
                },
              },
            },
          },
        },
        400: { $ref: "#/components/responses/BadRequest" },
        404: { $ref: "#/components/responses/NotFound" },
      },
    },
    put: {
      tags: ["Categories"],
      summary: "Memperbarui kategori event (Khusus Organizer)",
      description:
        "Mendukung pembaruan parsial pada name, slug, atau description. Nilai slug lama dipertahankan jika tidak dikirim eksplisit agar tautan klien tetap stabil.",
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: "#/components/parameters/UuidPathId" }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                name: {
                  type: "string",
                  minLength: 2,
                  maxLength: 80,
                  example: "Kuliah Umum Nasional",
                },
                slug: {
                  type: "string",
                  maxLength: 100,
                  example: "kuliah-umum-nasional",
                },
                description: {
                  type: "string",
                  nullable: true,
                  example: "Deskripsi baru kategori.",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Kategori berhasil diperbarui",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Kategori berhasil diperbarui",
                  },
                  data: { $ref: "#/components/schemas/Category" },
                },
              },
            },
          },
        },
        400: { $ref: "#/components/responses/BadRequest" },
        401: { $ref: "#/components/responses/Unauthorized" },
        403: { $ref: "#/components/responses/Forbidden" },
        404: { $ref: "#/components/responses/NotFound" },
        409: { $ref: "#/components/responses/Conflict" },
      },
    },
    delete: {
      tags: ["Categories"],
      summary: "Menghapus kategori event (Khusus Organizer)",
      description:
        "Menghapus kategori hanya apabila belum digunakan oleh satu pun event (aturan ON DELETE RESTRICT mengembalikan 409 Conflict jika masih terpakai).",
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: "#/components/parameters/UuidPathId" }],
      responses: {
        200: {
          description: "Kategori berhasil dihapus",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Kategori berhasil dihapus",
                  },
                  data: { type: "object", nullable: true, example: null },
                },
              },
            },
          },
        },
        400: { $ref: "#/components/responses/BadRequest" },
        401: { $ref: "#/components/responses/Unauthorized" },
        403: { $ref: "#/components/responses/Forbidden" },
        404: { $ref: "#/components/responses/NotFound" },
        409: { $ref: "#/components/responses/Conflict" },
      },
    },
  },
};

module.exports = categoryPaths;
