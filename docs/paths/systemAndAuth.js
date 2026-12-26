const systemAndAuthPaths = {
  "/": {
    get: {
      tags: ["System"],
      summary: "Informasi dasar layanan EventFlow API",
      description:
        "Endpoint ringan tanpa menyentuh database untuk memverifikasi proses Express berjalan serta menampilkan tautan health check dan dokumentasi.",
      responses: {
        200: {
          description: "Informasi layanan berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Selamat datang di EventFlow REST API",
                  },
                  data: {
                    type: "object",
                    properties: {
                      service: { type: "string", example: "EventFlow API" },
                      version: { type: "string", example: "1.0.0" },
                      health: { type: "string", example: "/api/health" },
                      docs: { type: "string", example: "/api-docs" },
                      openapi: { type: "string", example: "/api-docs.json" },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  "/api/health": {
    get: {
      tags: ["System"],
      summary: "Pemeriksaan kesehatan server dan koneksi database",
      description:
        "Memverifikasi kesiapan server Express sekaligus memastikan koneksi dan sinkronisasi database PostgreSQL aktif.",
      responses: {
        200: {
          description: "Server dan database berjalan normal",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "EventFlow API berjalan dengan normal",
                  },
                  data: {
                    type: "object",
                    properties: {
                      status: { type: "string", example: "ok" },
                      environment: { type: "string", example: "development" },
                      timestamp: { type: "string", format: "date-time" },
                    },
                  },
                },
              },
            },
          },
        },
        429: { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/register": {
    post: {
      tags: ["Auth"],
      summary: "Registrasi akun peserta baru",
      description:
        "Mendaftarkan akun baru dengan peran terkunci sebagai participant. Password di-hash menggunakan bcrypt (batas 8 hingga 72 byte).",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["full_name", "email", "password"],
              properties: {
                full_name: {
                  type: "string",
                  minLength: 2,
                  maxLength: 120,
                  example: "Alya Putri",
                },
                email: {
                  type: "string",
                  format: "email",
                  maxLength: 150,
                  example: "alya.putri@eventflow.id",
                },
                password: {
                  type: "string",
                  minLength: 8,
                  maxLength: 72,
                  example: "Password123!",
                },
                nim_or_id: {
                  type: "string",
                  nullable: true,
                  maxLength: 30,
                  example: "20230140099",
                },
                phone_number: {
                  type: "string",
                  nullable: true,
                  maxLength: 20,
                  example: "+6281234567890",
                },
              },
            },
          },
        },
      },
      responses: {
        201: {
          description: "Registrasi peserta berhasil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: { type: "string", example: "Registrasi berhasil" },
                  data: {
                    type: "object",
                    properties: {
                      user: { $ref: "#/components/schemas/User" },
                    },
                  },
                },
              },
            },
          },
        },
        400: { $ref: "#/components/responses/BadRequest" },
        409: { $ref: "#/components/responses/Conflict" },
        429: { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/login": {
    post: {
      tags: ["Auth"],
      summary: "Login akun organizer atau participant",
      description:
        "Memverifikasi kredensial email dan password, menerbitkan access_token serta refresh_token, dan menyimpan hash SHA-256 refresh token di database.",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["email", "password"],
              properties: {
                email: {
                  type: "string",
                  format: "email",
                  example: "raka.pratama@eventflow.id",
                },
                password: {
                  type: "string",
                  example: "Participant123!",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Login berhasil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: { type: "string", example: "Login berhasil" },
                  data: {
                    allOf: [
                      {
                        type: "object",
                        properties: {
                          user: { $ref: "#/components/schemas/User" },
                        },
                      },
                      { $ref: "#/components/schemas/AuthTokenPayload" },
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
        429: { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/refresh": {
    post: {
      tags: ["Auth"],
      summary: "Memperbarui access token dengan rotasi refresh token",
      description:
        "Memvalidasi refresh_token aktif terhadap hash SHA-256 tersimpan lalu menerbitkan pasangan token baru secara atomik. Token lama langsung tidak berlaku.",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["refresh_token"],
              properties: {
                refresh_token: {
                  type: "string",
                  example: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Token berhasil diperbarui",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Token berhasil diperbarui",
                  },
                  data: { $ref: "#/components/schemas/AuthTokenPayload" },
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
  },
  "/api/auth/logout": {
    post: {
      tags: ["Auth"],
      summary: "Logout dan mencabut refresh token aktif",
      description:
        "Mengosongkan refresh_token_hash pengguna di database sehingga sesi tidak dapat diperpanjang kembali.",
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "Logout berhasil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: { type: "string", example: "Logout berhasil" },
                  data: { type: "object", nullable: true, example: null },
                },
              },
            },
          },
        },
        401: { $ref: "#/components/responses/Unauthorized" },
        403: { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/api/auth/me": {
    get: {
      tags: ["Auth"],
      summary: "Mengambil profil singkat akun yang sedang login",
      description:
        "Mengembalikan informasi publik akun berdasarkan access_token JWT yang sedang aktif.",
      security: [{ bearerAuth: [] }],
      responses: {
        200: {
          description: "Profil pengguna berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Profil pengguna berhasil diambil",
                  },
                  data: { $ref: "#/components/schemas/User" },
                },
              },
            },
          },
        },
        401: { $ref: "#/components/responses/Unauthorized" },
        403: { $ref: "#/components/responses/Forbidden" },
        404: { $ref: "#/components/responses/NotFound" },
      },
    },
  },
};

module.exports = systemAndAuthPaths;
