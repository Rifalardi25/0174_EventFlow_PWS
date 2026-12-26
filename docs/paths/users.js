const userPaths = {
  "/api/users/profile": {
    get: {
      tags: ["Users"],
      summary: "Mengambil profil lengkap beserta ringkasan aktivitas akun",
      description:
        "Mengembalikan data profil pengguna yang sedang login ditambah activity_summary kontekstual (rincian event per status untuk organizer, atau rincian pendaftaran per status untuk participant).",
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
                  data: { $ref: "#/components/schemas/UserProfile" },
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
    put: {
      tags: ["Users"],
      summary: "Memperbarui profil mandiri (full_name, nim_or_id, phone_number)",
      description:
        "Mendukung pembaruan parsial khusus kolom identitas non-kritis. Kolom email, role, dan is_active tidak dapat diubah melalui endpoint ini demi mencegah eskalasi hak akses.",
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              properties: {
                full_name: {
                  type: "string",
                  minLength: 2,
                  maxLength: 120,
                  example: "Raka Pratama Putra",
                },
                nim_or_id: {
                  type: "string",
                  nullable: true,
                  maxLength: 30,
                  example: "20230140001",
                },
                phone_number: {
                  type: "string",
                  nullable: true,
                  maxLength: 20,
                  example: "+6281234000099",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Profil pengguna berhasil diperbarui",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Profil pengguna berhasil diperbarui",
                  },
                  data: { $ref: "#/components/schemas/User" },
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
  "/api/users/password": {
    patch: {
      tags: ["Users"],
      summary: "Mengganti password akun aktif dan mencabut seluruh refresh token lama",
      description:
        "Memverifikasi current_password, memastikan new_password berbeda dan berukuran 8 hingga 72 byte, lalu mereset refresh_token_hash di database agar seluruh sesi lama tidak dapat diperpanjang kembali. Kesalahan current_password mengembalikan 400 Bad Request agar tidak memicu siklus refresh di klien.",
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["current_password", "new_password"],
              properties: {
                current_password: {
                  type: "string",
                  example: "Participant123!",
                },
                new_password: {
                  type: "string",
                  minLength: 8,
                  maxLength: 72,
                  example: "NewSecurePass123!",
                },
                confirm_password: {
                  type: "string",
                  description:
                    "Opsional; apabila dikirim wajib sama persis dengan new_password.",
                  example: "NewSecurePass123!",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Password berhasil diperbarui dan sesi refresh dicabut",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example:
                      "Password berhasil diperbarui. Seluruh sesi refresh token lama telah dicabut, silakan login ulang.",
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
  "/api/users": {
    get: {
      tags: ["Users"],
      summary: "Daftar pengguna sistem dengan filter peran dan status aktif (Khusus Organizer)",
      description:
        "Menampilkan daftar akun terdaftar dengan filter role, is_active, pencarian aman pada nama, email, atau NIM, serta paginasi.",
      security: [{ bearerAuth: [] }],
      parameters: [
        { $ref: "#/components/parameters/PageQuery" },
        { $ref: "#/components/parameters/LimitQuery" },
        {
          name: "role",
          in: "query",
          required: false,
          description: "Filter berdasarkan peran akun.",
          schema: {
            type: "string",
            enum: ["organizer", "participant"],
          },
        },
        {
          name: "is_active",
          in: "query",
          required: false,
          description: "Filter status aktif akun (true atau false).",
          schema: { type: "boolean" },
        },
        {
          name: "search",
          in: "query",
          required: false,
          description: "Kata kunci pencarian pada full_name, email, atau nim_or_id.",
          schema: { type: "string", example: "Raka" },
        },
      ],
      responses: {
        200: {
          description: "Daftar pengguna berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Daftar pengguna berhasil diambil",
                  },
                  data: {
                    type: "array",
                    items: { $ref: "#/components/schemas/User" },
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
  "/api/users/{id}/status": {
    patch: {
      tags: ["Users"],
      summary: "Mengaktifkan atau menonaktifkan akun participant (Khusus Organizer)",
      description:
        "Mengubah status is_active milik akun participant. Saat dinonaktifkan (false), refresh_token_hash ikut dihapus agar sesi lama segera dicabut. Ditolak bila menargetkan diri sendiri (409 Conflict) atau sesama organizer (403 Forbidden).",
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: "#/components/parameters/UuidPathId" }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["is_active"],
              properties: {
                is_active: {
                  type: "boolean",
                  example: false,
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Status aktif akun pengguna berhasil diperbarui",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example:
                      "Akun pengguna berhasil dinonaktifkan dan sesi refresh dicabut",
                  },
                  data: { $ref: "#/components/schemas/User" },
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

module.exports = userPaths;
