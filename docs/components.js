const components = {
  securitySchemes: {
    bearerAuth: {
      type: "http",
      scheme: "bearer",
      bearerFormat: "JWT",
      description:
        "Masukkan access_token hasil POST /api/auth/login (tanpa awalan kata Bearer).",
    },
  },
  parameters: {
    UuidPathId: {
      name: "id",
      in: "path",
      required: true,
      description: "Identifier unik resource berformat UUID v4.",
      schema: {
        type: "string",
        format: "uuid",
      },
    },
    EventIdPathParam: {
      name: "eventId",
      in: "path",
      required: true,
      description: "UUID v4 milik event induk.",
      schema: {
        type: "string",
        format: "uuid",
      },
    },
    AnnouncementIdPathParam: {
      name: "announcementId",
      in: "path",
      required: true,
      description: "UUID v4 milik pengumuman event.",
      schema: {
        type: "string",
        format: "uuid",
      },
    },
    PageQuery: {
      name: "page",
      in: "query",
      required: false,
      description: "Nomor halaman paginasi (minimal 1).",
      schema: {
        type: "integer",
        minimum: 1,
        default: 1,
      },
    },
    LimitQuery: {
      name: "limit",
      in: "query",
      required: false,
      description: "Jumlah data per halaman (1 hingga 100).",
      schema: {
        type: "integer",
        minimum: 1,
        maximum: 100,
        default: 10,
      },
    },
  },
  schemas: {
    ValidationErrorItem: {
      type: "object",
      properties: {
        field: { type: "string", example: "email" },
        message: { type: "string", example: "Format email tidak valid" },
      },
    },
    ErrorResponse: {
      type: "object",
      properties: {
        success: { type: "boolean", example: false },
        message: { type: "string", example: "Validasi permintaan gagal" },
        errors: {
          type: "array",
          nullable: true,
          items: { $ref: "#/components/schemas/ValidationErrorItem" },
        },
      },
    },
    PaginationMeta: {
      type: "object",
      properties: {
        page: { type: "integer", example: 1 },
        limit: { type: "integer", example: 10 },
        total_items: { type: "integer", example: 6 },
        total_pages: { type: "integer", example: 1 },
        has_next_page: { type: "boolean", example: false },
        has_prev_page: { type: "boolean", example: false },
      },
    },
    User: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        full_name: { type: "string", example: "Raka Pratama" },
        email: {
          type: "string",
          format: "email",
          example: "raka.pratama@eventflow.id",
        },
        nim_or_id: {
          type: "string",
          nullable: true,
          example: "20230140001",
        },
        phone_number: {
          type: "string",
          nullable: true,
          example: "+6281234000001",
        },
        role: {
          type: "string",
          enum: ["organizer", "participant"],
          example: "participant",
        },
        is_active: { type: "boolean", example: true },
        created_at: { type: "string", format: "date-time" },
        updated_at: { type: "string", format: "date-time" },
      },
    },
    AuthTokenPayload: {
      type: "object",
      properties: {
        access_token: { type: "string" },
        refresh_token: { type: "string" },
        token_type: { type: "string", example: "Bearer" },
        expires_in: { type: "integer", example: 900 },
      },
    },
    Category: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        name: { type: "string", example: "Workshop" },
        slug: { type: "string", example: "workshop" },
        description: {
          type: "string",
          nullable: true,
          example:
            "Sesi praktik langsung untuk mengasah keterampilan teknis maupun non-teknis peserta.",
        },
        created_at: { type: "string", format: "date-time" },
        updated_at: { type: "string", format: "date-time" },
      },
    },
    CategorySummary: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        name: { type: "string", example: "Workshop" },
        slug: { type: "string", example: "workshop" },
      },
    },
    OrganizerSummary: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        full_name: { type: "string", example: "Admin EventFlow" },
        email: {
          type: "string",
          format: "email",
          example: "admineventflow@gmail.com",
        },
      },
    },
    EventBriefSummary: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        title: {
          type: "string",
          example: "Workshop REST API Modern dengan Node.js dan PostgreSQL",
        },
        slug: { type: "string", example: "demo-workshop-rest-api-nodejs" },
        status: {
          type: "string",
          enum: ["draft", "open", "closed", "completed", "cancelled"],
          example: "open",
        },
      },
    },
    Event: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        category_id: { type: "string", format: "uuid" },
        organizer_id: { type: "string", format: "uuid" },
        title: {
          type: "string",
          example: "Workshop REST API Modern dengan Node.js dan PostgreSQL",
        },
        slug: { type: "string", example: "demo-workshop-rest-api-nodejs" },
        description: { type: "string" },
        location: {
          type: "string",
          example: "Lab Rekayasa Perangkat Lunak Gedung F Lt. 3",
        },
        event_type: {
          type: "string",
          enum: ["offline", "online", "hybrid"],
          example: "hybrid",
        },
        start_time: { type: "string", format: "date-time" },
        end_time: { type: "string", format: "date-time" },
        registration_deadline: { type: "string", format: "date-time" },
        quota: { type: "integer", example: 50 },
        registered_count: { type: "integer", example: 2 },
        remaining_quota: { type: "integer", example: 48 },
        status: {
          type: "string",
          enum: ["draft", "open", "closed", "completed", "cancelled"],
          example: "open",
        },
        category: {
          nullable: true,
          allOf: [{ $ref: "#/components/schemas/CategorySummary" }],
        },
        organizer: {
          nullable: true,
          allOf: [{ $ref: "#/components/schemas/OrganizerSummary" }],
        },
        created_at: { type: "string", format: "date-time" },
        updated_at: { type: "string", format: "date-time" },
      },
    },
    Registration: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        user_id: { type: "string", format: "uuid" },
        event_id: { type: "string", format: "uuid" },
        ticket_code: { type: "string", example: "EF-20261226-A1B2C3D4" },
        status: {
          type: "string",
          enum: ["registered", "attended", "cancelled"],
          example: "registered",
        },
        notes: { type: "string", nullable: true },
        registered_at: { type: "string", format: "date-time" },
        checked_in_at: {
          type: "string",
          format: "date-time",
          nullable: true,
        },
        created_at: { type: "string", format: "date-time" },
        updated_at: { type: "string", format: "date-time" },
      },
    },
    Announcement: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        event_id: { type: "string", format: "uuid" },
        created_by: { type: "string", format: "uuid" },
        title: {
          type: "string",
          example: "Persiapan Laptop dan Node.js Sebelum Workshop",
        },
        content: { type: "string" },
        is_pinned: { type: "boolean", example: true },
        published_at: { type: "string", format: "date-time" },
        author: {
          nullable: true,
          allOf: [{ $ref: "#/components/schemas/OrganizerSummary" }],
        },
        event: {
          nullable: true,
          allOf: [{ $ref: "#/components/schemas/EventBriefSummary" }],
        },
        created_at: { type: "string", format: "date-time" },
        updated_at: { type: "string", format: "date-time" },
      },
    },
  },
  responses: {
    BadRequest: {
      description: "Validasi parameter atau body permintaan gagal",
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/ErrorResponse" },
        },
      },
    },
    Unauthorized: {
      description:
        "Token autentikasi tidak tersedia, tidak valid, atau kedaluwarsa",
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/ErrorResponse" },
        },
      },
    },
    Forbidden: {
      description:
        "Akses ditolak karena peran tidak sesuai, akun nonaktif, atau bukan pemilik resource",
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/ErrorResponse" },
        },
      },
    },
    NotFound: {
      description: "Resource yang diminta tidak ditemukan",
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/ErrorResponse" },
        },
      },
    },
    Conflict: {
      description: "Konflik data unik atau pelanggaran aturan bisnis saat ini",
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/ErrorResponse" },
        },
      },
    },
    TooManyRequests: {
      description: "Batas laju permintaan (rate limit) sementara terlampaui",
      content: {
        "application/json": {
          schema: { $ref: "#/components/schemas/ErrorResponse" },
        },
      },
    },
  },
};

module.exports = components;
