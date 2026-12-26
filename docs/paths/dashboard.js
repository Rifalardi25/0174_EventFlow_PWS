const dashboardPaths = {
  "/api/dashboard/overview": {
    get: {
      tags: ["Dashboard"],
      summary: "Ringkasan metrik dan analitik lintas seluruh event milik organizer",
      description:
        "Menghitung statistik event, kuota terpublikasi (mengecualikan draft dan cancelled), rasio keterisian, kehadiran, pembatalan, pengumuman, daftar upcoming_events, serta top_events secara paralel menggunakan agregasi SQL terisolasi khusus organizer yang sedang login.",
      security: [{ bearerAuth: [] }],
      parameters: [
        {
          name: "limit",
          in: "query",
          required: false,
          description:
            "Jumlah maksimal item untuk upcoming_events dan top_events (1 hingga 20, bawaan 5).",
          schema: {
            type: "integer",
            minimum: 1,
            maximum: 20,
            default: 5,
          },
        },
      ],
      responses: {
        200: {
          description: "Ringkasan dasbor organizer berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Ringkasan dasbor organizer berhasil diambil",
                  },
                  data: { $ref: "#/components/schemas/DashboardOverview" },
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
  "/api/dashboard/events/{id}/analytics": {
    get: {
      tags: ["Dashboard"],
      summary: "Analitik mendalam per event beserta tren harian UTC dan check-in terbaru (Khusus Organizer Pemilik)",
      description:
        "Menampilkan metrik keterisian, rasio kehadiran terhadap peserta aktif, tingkat pembatalan, statistik pengumuman, tren pendaftaran harian berbasis zona waktu UTC, serta 5 check-in terbaru khusus untuk organizer pemilik event.",
      security: [{ bearerAuth: [] }],
      parameters: [{ $ref: "#/components/parameters/UuidPathId" }],
      responses: {
        200: {
          description: "Analitik event berhasil diambil",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Analitik event berhasil diambil",
                  },
                  data: { $ref: "#/components/schemas/EventAnalytics" },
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

module.exports = dashboardPaths;
