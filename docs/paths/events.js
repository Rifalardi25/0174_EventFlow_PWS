const eventPaths = {
  "/api/events": {
    get: {
      tags: ["Events"],
      summary: "Daftar katalog event dengan filter, pencarian, dan paginasi",
      description:
        "Terbuka untuk publik maupun pengguna terautentikasi (optional auth). Tamu dan participant hanya melihat event selain status draft; organizer yang login juga melihat draft miliknya sendiri. Parameter status=draft dan mine=true khusus untuk organizer.",
      security: [{}, { bearerAuth: [] }],
      parameters: [
        { $ref: "#/components/parameters/PageQuery" },
        { $ref: "#/components/parameters/LimitQuery" },
        {
          name: "search",
          in: "query",
          required: false,
          description: "Kata kunci pencarian pada title, description, atau location.",
          schema: { type: "string", example: "workshop" },
        },
        {
          name: "category_id",
          in: "query",
          required: false,
          description: "Filter berdasarkan UUID kategori.",
          schema: { type: "string", format: "uuid" },
        },
        {
          name: "category",
          in: "query",
          required: false,
          description: "Filter berdasarkan slug kategori.",
          schema: { type: "string", example: "workshop" },
        },
        {
          name: "organizer_id",
          in: "query",
          required: false,
          description: "Filter berdasarkan UUID organizer pembuat event.",
          schema: { type: "string", format: "uuid" },
        },
        {
          name: "event_type",
          in: "query",
          required: false,
          description: "Filter mode pelaksanaan event.",
          schema: {
            type: "string",
            enum: ["offline", "online", "hybrid"],
          },
        },
        {
          name: "status",
          in: "query",
          required: false,
          description:
            "Filter status event. Nilai draft hanya diizinkan bagi organizer terautentikasi.",
          schema: {
            type: "string",
            enum: ["draft", "open", "closed", "completed", "cancelled"],
          },
        },
        {
          name: "upcoming",
          in: "query",
          required: false,
          description:
            "Filter event yang belum dimulai (true) atau sudah lewat waktu mulainya (false).",
          schema: { type: "boolean" },
        },
        {
          name: "mine",
          in: "query",
          required: false,
          description:
            "Khusus organizer: jika bernilai true, hanya menampilkan event milik organizer yang login.",
          schema: { type: "boolean" },
        },
        {
          name: "sort_by",
          in: "query",
          required: false,
          description: "Kolom pengurutan hasil yang diizinkan.",
          schema: {
            type: "string",
            enum: [
              "start_time",
              "registration_deadline",
              "created_at",
              "title",
              "quota",
            ],
            default: "start_time",
          },
        },
        {
          name: "sort_order",
          in: "query",
          required: false,
          description: "Arah pengurutan hasil.",
          schema: {
            type: "string",
            enum: ["asc", "desc"],
            default: "asc",
          },
        },
      ],
      responses: {
        200: {
          description: "Daftar event berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Daftar event berhasil diambil",
                  },
                  data: {
                    type: "array",
                    items: { $ref: "#/components/schemas/Event" },
                  },
                  meta: { $ref: "#/components/schemas/PaginationMeta" },
                },
              },
            },
          },
        },
        400: { $ref: "#/components/responses/BadRequest" },
        401: { $ref: "#/components/responses/Unauthorized" },
        403: { $ref: "#/components/responses/Forbidden" },
        429: { $ref: "#/components/responses/TooManyRequests" },
      },
    },
    post: {
      tags: ["Events"],
      summary: "Membuat event baru (Khusus Organizer)",
      description:
        "Membuat event kampus dengan validasi kronologis registration_deadline < start_time < end_time (semua di masa depan). Nilai organizer_id selalu diambil dari token aktif. Jika slug tidak dikirim, slug unik dibentuk otomatis dari title.",
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: [
                "category_id",
                "title",
                "description",
                "location",
                "start_time",
                "end_time",
                "registration_deadline",
                "quota",
              ],
              properties: {
                category_id: { type: "string", format: "uuid" },
                title: {
                  type: "string",
                  minLength: 3,
                  maxLength: 150,
                  example: "Workshop Backend Node.js & PostgreSQL",
                },
                slug: {
                  type: "string",
                  maxLength: 160,
                  example: "workshop-backend-nodejs-2026",
                },
                description: {
                  type: "string",
                  minLength: 10,
                  maxLength: 10000,
                  example:
                    "Praktik membangun REST API modular lengkap dengan autentikasi JWT dan transaksi database.",
                },
                location: {
                  type: "string",
                  minLength: 2,
                  maxLength: 200,
                  example: "Lab RPL Gedung F Lt. 3",
                },
                event_type: {
                  type: "string",
                  enum: ["offline", "online", "hybrid"],
                  default: "offline",
                },
                start_time: {
                  type: "string",
                  format: "date-time",
                  example: "2027-01-15T09:00:00.000Z",
                },
                end_time: {
                  type: "string",
                  format: "date-time",
                  example: "2027-01-15T12:00:00.000Z",
                },
                registration_deadline: {
                  type: "string",
                  format: "date-time",
                  example: "2027-01-13T23:59:00.000Z",
                },
                quota: {
                  type: "integer",
                  minimum: 1,
                  maximum: 100000,
                  example: 50,
                },
                status: {
                  type: "string",
                  enum: ["draft", "open"],
                  default: "draft",
                },
              },
            },
          },
        },
      },
      responses: {
        201: {
          description: "Event berhasil dibuat",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: { type: "string", example: "Event berhasil dibuat" },
                  data: { $ref: "#/components/schemas/Event" },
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
  "/api/events/{id}": {
    get: {
      tags: ["Events"],
      summary: "Detail satu event beserta sisa kuota aktif",
      description:
        "Menampilkan detail event lengkap dengan relasi category, organizer, registered_count, dan remaining_quota. Event berstatus draft hanya dapat dilihat oleh organizer pemiliknya; pihak lain menerima 404 Not Found.",
      security: [{}, { bearerAuth: [] }],
      parameters: [{ $ref: "#/components/parameters/UuidPathId" }],
      responses: {
        200: {
          description: "Detail event berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Detail event berhasil diambil",
                  },
                  data: { $ref: "#/components/schemas/Event" },
                },
              },
            },
          },
        },
        400: { $ref: "#/components/responses/BadRequest" },
        401: { $ref: "#/components/responses/Unauthorized" },
        403: { $ref: "#/components/responses/Forbidden" },
        404: { $ref: "#/components/responses/NotFound" },
      },
    },
    put: {
      tags: ["Events"],
      summary: "Memperbarui detail event (Khusus Organizer Pemilik)",
      description:
        "Mendukung pembaruan parsial selama status event belum final (completed/cancelled). Kuota baru tidak boleh lebih kecil daripada jumlah peserta aktif, dan transisi status wajib mengikuti aturan state machine.",
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: "#/components/parameters/UuidPathId" }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                category_id: { type: "string", format: "uuid" },
                title: { type: "string", minLength: 3, maxLength: 150 },
                slug: { type: "string", maxLength: 160 },
                description: { type: "string", minLength: 10, maxLength: 10000 },
                location: { type: "string", minLength: 2, maxLength: 200 },
                event_type: {
                  type: "string",
                  enum: ["offline", "online", "hybrid"],
                },
                start_time: { type: "string", format: "date-time" },
                end_time: { type: "string", format: "date-time" },
                registration_deadline: { type: "string", format: "date-time" },
                quota: { type: "integer", minimum: 1, maximum: 100000 },
                status: {
                  type: "string",
                  enum: ["draft", "open", "closed", "completed", "cancelled"],
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Event berhasil diperbarui",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Event berhasil diperbarui",
                  },
                  data: { $ref: "#/components/schemas/Event" },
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
      tags: ["Events"],
      summary: "Menghapus event secara permanen (Khusus Organizer Pemilik)",
      description:
        "Hanya mengizinkan penghapusan permanen apabila event belum memiliki pendaftar aktif maupun riwayat registrasi. Event yang sudah memiliki riwayat registrasi diarahkan mengubah status menjadi cancelled (409 Conflict).",
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: "#/components/parameters/UuidPathId" }],
      responses: {
        200: {
          description: "Event berhasil dihapus",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: { type: "string", example: "Event berhasil dihapus" },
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
  "/api/events/{id}/status": {
    patch: {
      tags: ["Events"],
      summary: "Mengubah status siklus hidup event (Khusus Organizer Pemilik)",
      description:
        "Transisi yang diizinkan: draft -> open/cancelled, open -> closed/completed/cancelled, closed -> open/completed/cancelled. Pembukaan kembali closed -> open mensyaratkan registration_deadline masih di masa depan. Status completed dan cancelled bersifat final.",
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: "#/components/parameters/UuidPathId" }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["status"],
              properties: {
                status: {
                  type: "string",
                  enum: ["draft", "open", "closed", "completed", "cancelled"],
                  example: "open",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Status event berhasil diubah",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Status event berhasil diubah menjadi open",
                  },
                  data: { $ref: "#/components/schemas/Event" },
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

module.exports = eventPaths;
