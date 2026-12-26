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
        current_page: { type: "integer", example: 1 },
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
    OrganizerActivitySummary: {
      type: "object",
      properties: {
        total_events: { type: "integer", example: 5 },
        events_by_status: {
          type: "object",
          properties: {
            draft: { type: "integer", example: 1 },
            open: { type: "integer", example: 2 },
            closed: { type: "integer", example: 1 },
            completed: { type: "integer", example: 1 },
            cancelled: { type: "integer", example: 0 },
          },
        },
      },
    },
    ParticipantActivitySummary: {
      type: "object",
      properties: {
        total_registrations: { type: "integer", example: 3 },
        registrations_by_status: {
          type: "object",
          properties: {
            registered: { type: "integer", example: 2 },
            attended: { type: "integer", example: 1 },
            cancelled: { type: "integer", example: 0 },
          },
        },
      },
    },
    UserProfile: {
      allOf: [
        { $ref: "#/components/schemas/User" },
        {
          type: "object",
          properties: {
            activity_summary: {
              oneOf: [
                { $ref: "#/components/schemas/OrganizerActivitySummary" },
                { $ref: "#/components/schemas/ParticipantActivitySummary" },
              ],
            },
          },
        },
      ],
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
    ParticipantSummary: {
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
    RegistrationEventSummary: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        organizer_id: { type: "string", format: "uuid" },
        title: {
          type: "string",
          example: "Workshop REST API Modern dengan Node.js dan PostgreSQL",
        },
        slug: { type: "string", example: "demo-workshop-rest-api-nodejs" },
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
        status: {
          type: "string",
          enum: ["draft", "open", "closed", "completed", "cancelled"],
          example: "open",
        },
        category: {
          nullable: true,
          allOf: [{ $ref: "#/components/schemas/CategorySummary" }],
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
        event: {
          nullable: true,
          allOf: [{ $ref: "#/components/schemas/RegistrationEventSummary" }],
        },
        participant: {
          nullable: true,
          allOf: [{ $ref: "#/components/schemas/ParticipantSummary" }],
        },
        created_at: { type: "string", format: "date-time" },
        updated_at: { type: "string", format: "date-time" },
      },
    },
    EventRegistrationSummary: {
      type: "object",
      properties: {
        quota: { type: "integer", example: 50 },
        registered: { type: "integer", example: 2 },
        attended: { type: "integer", example: 0 },
        cancelled: { type: "integer", example: 1 },
        active_count: { type: "integer", example: 2 },
        remaining_quota: { type: "integer", example: 48 },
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
    DashboardEventItem: {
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
        fill_rate_percent: { type: "number", format: "float", example: 4 },
        category: {
          nullable: true,
          allOf: [{ $ref: "#/components/schemas/CategorySummary" }],
        },
      },
    },
    DashboardOverview: {
      type: "object",
      properties: {
        events: {
          type: "object",
          properties: {
            total: { type: "integer", example: 5 },
            by_status: {
              type: "object",
              properties: {
                draft: { type: "integer", example: 1 },
                open: { type: "integer", example: 2 },
                closed: { type: "integer", example: 1 },
                completed: { type: "integer", example: 1 },
                cancelled: { type: "integer", example: 0 },
              },
            },
            upcoming_count: { type: "integer", example: 3 },
            total_quota_all: { type: "integer", example: 320 },
            published_quota: { type: "integer", example: 290 },
          },
        },
        registrations: {
          type: "object",
          properties: {
            total: { type: "integer", example: 7 },
            registered: { type: "integer", example: 4 },
            attended: { type: "integer", example: 2 },
            cancelled: { type: "integer", example: 1 },
            active_count: { type: "integer", example: 6 },
            fill_rate_percent: {
              type: "number",
              format: "float",
              example: 2.07,
            },
            attendance_rate_percent: {
              type: "number",
              format: "float",
              example: 33.33,
            },
            cancellation_rate_percent: {
              type: "number",
              format: "float",
              example: 14.29,
            },
          },
        },
        announcements: {
          type: "object",
          properties: {
            total: { type: "integer", example: 4 },
            pinned: { type: "integer", example: 3 },
          },
        },
        upcoming_events: {
          type: "array",
          items: { $ref: "#/components/schemas/DashboardEventItem" },
        },
        top_events: {
          type: "array",
          items: { $ref: "#/components/schemas/DashboardEventItem" },
        },
      },
    },
    EventAnalytics: {
      type: "object",
      properties: {
        event: { $ref: "#/components/schemas/DashboardEventItem" },
        metrics: {
          type: "object",
          properties: {
            quota: { type: "integer", example: 40 },
            total_registrations: { type: "integer", example: 3 },
            registered: { type: "integer", example: 1 },
            attended: { type: "integer", example: 2 },
            cancelled: { type: "integer", example: 0 },
            active_count: { type: "integer", example: 3 },
            remaining_quota: { type: "integer", example: 37 },
            fill_rate_percent: {
              type: "number",
              format: "float",
              example: 7.5,
            },
            attendance_rate_percent: {
              type: "number",
              format: "float",
              example: 66.67,
            },
            cancellation_rate_percent: {
              type: "number",
              format: "float",
              example: 0,
            },
          },
        },
        announcements: {
          type: "object",
          properties: {
            total: { type: "integer", example: 1 },
            pinned: { type: "integer", example: 1 },
          },
        },
        registration_trend: {
          type: "array",
          items: {
            type: "object",
            properties: {
              date: {
                type: "string",
                format: "date",
                example: "2026-12-15",
              },
              count: { type: "integer", example: 2 },
            },
          },
        },
        recent_check_ins: {
          type: "array",
          items: {
            type: "object",
            properties: {
              registration_id: { type: "string", format: "uuid" },
              ticket_code: { type: "string", example: "EF-DEMO-HK02" },
              checked_in_at: { type: "string", format: "date-time" },
              participant: {
                type: "object",
                nullable: true,
                properties: {
                  id: { type: "string", format: "uuid" },
                  full_name: { type: "string", example: "Nadia Kusuma" },
                  email: {
                    type: "string",
                    format: "email",
                    example: "nadia.kusuma@eventflow.id",
                  },
                  nim_or_id: {
                    type: "string",
                    nullable: true,
                    example: "20230140002",
                  },
                },
              },
            },
          },
        },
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
