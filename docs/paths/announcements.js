const announcementPaths = {
  "/api/events/{eventId}/announcements": {
    get: {
      tags: ["Announcements"],
      summary: "Daftar pengumuman milik suatu event",
      description:
        "Diurutkan dengan prioritas pengumuman tersemat (is_pinned=true) di bagian paling atas lalu berdasarkan published_at terbaru. Pengumuman pada event berstatus draft hanya terlihat oleh organizer pemilik event.",
      security: [{}, { bearerAuth: [] }],
      parameters: [
        { $ref: "#/components/parameters/EventIdPathParam" },
        { $ref: "#/components/parameters/PageQuery" },
        { $ref: "#/components/parameters/LimitQuery" },
        {
          name: "is_pinned",
          in: "query",
          required: false,
          description: "Filter pengumuman yang disematkan (true) atau biasa (false).",
          schema: { type: "boolean" },
        },
        {
          name: "search",
          in: "query",
          required: false,
          description: "Kata kunci pencarian pada title atau content pengumuman.",
          schema: { type: "string", example: "laptop" },
        },
      ],
      responses: {
        200: {
          description: "Daftar pengumuman event berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Daftar pengumuman event berhasil diambil",
                  },
                  data: {
                    type: "array",
                    items: { $ref: "#/components/schemas/Announcement" },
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
        404: { $ref: "#/components/responses/NotFound" },
        429: { $ref: "#/components/responses/TooManyRequests" },
      },
    },
    post: {
      tags: ["Announcements"],
      summary: "Membuat pengumuman baru pada event (Khusus Organizer Pemilik)",
      description:
        "Menerbitkan pengumuman pada event di seluruh status siklus acara (termasuk untuk membagikan sertifikat saat completed atau info pembatalan saat cancelled). Nilai created_by dan published_at dikontrol penuh oleh server.",
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: "#/components/parameters/EventIdPathParam" }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["title", "content"],
              properties: {
                title: {
                  type: "string",
                  minLength: 3,
                  maxLength: 150,
                  example: "Informasi Ruangan dan Registrasi Ulang",
                },
                content: {
                  type: "string",
                  minLength: 5,
                  maxLength: 10000,
                  example:
                    "Harap hadir 15 menit sebelum acara dimulai dengan membawa kode tiket EventFlow.",
                },
                is_pinned: {
                  type: "boolean",
                  default: false,
                  example: true,
                },
              },
            },
          },
        },
      },
      responses: {
        201: {
          description: "Pengumuman event berhasil dibuat",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Pengumuman event berhasil dibuat",
                  },
                  data: { $ref: "#/components/schemas/Announcement" },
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
  "/api/events/{eventId}/announcements/{announcementId}": {
    get: {
      tags: ["Announcements"],
      summary: "Detail satu pengumuman dalam event tertentu",
      description:
        "Memverifikasi kecocokan relasi induk-anak antara eventId dan announcementId serta visibilitas event draft.",
      security: [{}, { bearerAuth: [] }],
      parameters: [
        { $ref: "#/components/parameters/EventIdPathParam" },
        { $ref: "#/components/parameters/AnnouncementIdPathParam" },
      ],
      responses: {
        200: {
          description: "Detail pengumuman event berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Detail pengumuman event berhasil diambil",
                  },
                  data: { $ref: "#/components/schemas/Announcement" },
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
      tags: ["Announcements"],
      summary: "Memperbarui pengumuman event (Khusus Organizer Pemilik)",
      description:
        "Mendukung pembaruan parsial pada title, content, atau status penyematan is_pinned tanpa mengubah waktu rilis awal published_at.",
      security: [{ bearerAuth: [] }],
      parameters: [
        { $ref: "#/components/parameters/EventIdPathParam" },
        { $ref: "#/components/parameters/AnnouncementIdPathParam" },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                title: { type: "string", minLength: 3, maxLength: 150 },
                content: { type: "string", minLength: 5, maxLength: 10000 },
                is_pinned: { type: "boolean" },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Pengumuman event berhasil diperbarui",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Pengumuman event berhasil diperbarui",
                  },
                  data: { $ref: "#/components/schemas/Announcement" },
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
    delete: {
      tags: ["Announcements"],
      summary: "Menghapus pengumuman event (Khusus Organizer Pemilik)",
      description:
        "Menghapus pengumuman secara permanen setelah memverifikasi kepemilikan event induk serta kecocokan eventId dan announcementId.",
      security: [{ bearerAuth: [] }],
      parameters: [
        { $ref: "#/components/parameters/EventIdPathParam" },
        { $ref: "#/components/parameters/AnnouncementIdPathParam" },
      ],
      responses: {
        200: {
          description: "Pengumuman event berhasil dihapus",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Pengumuman event berhasil dihapus",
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
      },
    },
  },
};

module.exports = announcementPaths;
