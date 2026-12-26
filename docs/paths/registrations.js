const registrationPaths = {
  "/api/registrations": {
    post: {
      tags: ["Registrations"],
      summary: "Mendaftar ke sebuah event (Khusus Participant)",
      description:
        "Menjalankan transaksi PostgreSQL dengan penguncian baris (SELECT ... FOR UPDATE) pada event untuk mencegah overbooking saat permintaan paralel. Jika peserta pernah membatalkan tiket di event yang sama, baris lama diaktifkan ulang dengan ticket_code baru. Event berstatus draft mengembalikan 404 Not Found.",
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["event_id"],
              properties: {
                event_id: {
                  type: "string",
                  format: "uuid",
                  description: "UUID event berstatus open yang dituju.",
                },
                notes: {
                  type: "string",
                  nullable: true,
                  maxLength: 500,
                  example: "Membawa laptop pribadi untuk sesi praktik.",
                },
              },
            },
          },
        },
      },
      responses: {
        201: {
          description: "Pendaftaran atau pendaftaran ulang event berhasil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Pendaftaran event berhasil",
                  },
                  data: { $ref: "#/components/schemas/Registration" },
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
        429: { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/registrations/my": {
    get: {
      tags: ["Registrations"],
      summary: "Riwayat pendaftaran dan tiket milik peserta aktif (Khusus Participant)",
      description:
        "Menampilkan seluruh riwayat pendaftaran milik peserta yang sedang login dengan filter status, pencarian berdasarkan ticket_code atau judul event, serta paginasi.",
      security: [{ bearerAuth: [] }],
      parameters: [
        { $ref: "#/components/parameters/PageQuery" },
        { $ref: "#/components/parameters/LimitQuery" },
        {
          name: "status",
          in: "query",
          required: false,
          description: "Filter berdasarkan status tiket.",
          schema: {
            type: "string",
            enum: ["registered", "attended", "cancelled"],
          },
        },
        {
          name: "search",
          in: "query",
          required: false,
          description: "Kata kunci pencarian pada ticket_code atau judul event.",
          schema: { type: "string", example: "workshop" },
        },
      ],
      responses: {
        200: {
          description: "Riwayat pendaftaran peserta berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Riwayat pendaftaran peserta berhasil diambil",
                  },
                  data: {
                    type: "array",
                    items: { $ref: "#/components/schemas/Registration" },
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
      },
    },
  },
  "/api/registrations/check-in": {
    post: {
      tags: ["Registrations"],
      summary: "Check-in kehadiran peserta menggunakan kode tiket (Khusus Organizer Pemilik)",
      description:
        "Mencatat kehadiran peserta secara transaksional berdasarkan ticket_code (tidak peka huruf besar kecil). Hanya diizinkan pada event berstatus open atau closed milik organizer yang sedang login.",
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["ticket_code"],
              properties: {
                ticket_code: {
                  type: "string",
                  maxLength: 50,
                  example: "EF-DEMO-WS01",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Check-in peserta berdasarkan kode tiket berhasil dicatat",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example:
                      "Check-in peserta berdasarkan kode tiket berhasil dicatat",
                  },
                  data: { $ref: "#/components/schemas/Registration" },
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
  "/api/registrations/{id}": {
    get: {
      tags: ["Registrations"],
      summary: "Detail satu tiket pendaftaran (Participant Pemilik atau Organizer Pemilik Event)",
      description:
        "Mengembalikan detail lengkap pendaftaran beserta data event dan peserta. Akses dibatasi ketat kepada peserta pemilik tiket atau organizer pemilik event terkait (403 Forbidden bagi pihak lain).",
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: "#/components/parameters/UuidPathId" }],
      responses: {
        200: {
          description: "Detail pendaftaran berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Detail pendaftaran berhasil diambil",
                  },
                  data: { $ref: "#/components/schemas/Registration" },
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
  },
  "/api/registrations/{id}/cancel": {
    patch: {
      tags: ["Registrations"],
      summary: "Membatalkan pendaftaran milik sendiri (Khusus Participant Pemilik)",
      description:
        "Mengubah status tiket menjadi cancelled di dalam transaksi terkunci untuk membebaskan kuota kursi. Ditolak (409 Conflict) apabila tiket sudah dibatalkan, sudah check-in (attended), atau event telah dimulai/selesai.",
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: "#/components/parameters/UuidPathId" }],
      responses: {
        200: {
          description: "Pendaftaran event berhasil dibatalkan",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Pendaftaran event berhasil dibatalkan",
                  },
                  data: { $ref: "#/components/schemas/Registration" },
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
  "/api/registrations/{id}/check-in": {
    patch: {
      tags: ["Registrations"],
      summary: "Check-in kehadiran peserta berdasarkan UUID registrasi (Khusus Organizer Pemilik)",
      description:
        "Menandai pendaftaran berstatus registered menjadi attended dan merekam waktu checked_in_at secara transaksional. Hanya diizinkan pada event berstatus open atau closed milik organizer yang sedang login.",
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: "#/components/parameters/UuidPathId" }],
      responses: {
        200: {
          description: "Check-in peserta berhasil dicatat",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Check-in peserta berhasil dicatat",
                  },
                  data: { $ref: "#/components/schemas/Registration" },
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
  "/api/events/{id}/registrations": {
    get: {
      tags: ["Registrations"],
      summary: "Daftar seluruh pendaftar suatu event beserta ringkasan kuota (Khusus Organizer Pemilik)",
      description:
        "Menampilkan daftar pendaftar milik event tertentu lengkap dengan filter status, pencarian pada ticket_code, nama, email, atau NIM peserta, paginasi, serta ringkasan statistik kehadiran pada meta.summary.",
      security: [{ bearerAuth: [] }],
      parameters: [
        { $ref: "#/components/parameters/UuidPathId" },
        { $ref: "#/components/parameters/PageQuery" },
        { $ref: "#/components/parameters/LimitQuery" },
        {
          name: "status",
          in: "query",
          required: false,
          description: "Filter berdasarkan status registrasi peserta.",
          schema: {
            type: "string",
            enum: ["registered", "attended", "cancelled"],
          },
        },
        {
          name: "search",
          in: "query",
          required: false,
          description:
            "Kata kunci pencarian pada ticket_code, full_name, email, atau nim_or_id peserta.",
          schema: { type: "string", example: "Raka" },
        },
      ],
      responses: {
        200: {
          description: "Daftar pendaftar event berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Daftar pendaftar event berhasil diambil",
                  },
                  data: {
                    type: "array",
                    items: { $ref: "#/components/schemas/Registration" },
                  },
                  meta: {
                    allOf: [
                      { $ref: "#/components/schemas/PaginationMeta" },
                      {
                        type: "object",
                        properties: {
                          summary: {
                            $ref: "#/components/schemas/EventRegistrationSummary",
                          },
                        },
                      },
                    ],
                  },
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
  },
};

module.exports = registrationPaths;
