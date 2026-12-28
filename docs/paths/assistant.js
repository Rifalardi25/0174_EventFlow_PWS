const assistantPaths = {
  "/api/assistant/ask": {
    post: {
      tags: ["Assistant"],
      summary: "Tanya jawab informasi kategori dan event publik memakai Gemini AI",
      description:
        "Menjawab pertanyaan seputar kategori dan jadwal event berstatus open menggunakan Gemini API berbasis data publik database (RAG ringan). Apabila layanan AI tidak tersedia atau melewati batas waktu, server otomatis mengembalikan ringkasan langsung dari database (source: database_fallback).",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["question"],
              properties: {
                question: {
                  type: "string",
                  minLength: 3,
                  maxLength: 300,
                  example: "Ada workshop atau seminar yang masih buka pendaftarannya?",
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: "Jawaban asisten berhasil diproses",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  message: {
                    type: "string",
                    example: "Jawaban asisten AI berhasil dibuat",
                  },
                  data: {
                    type: "object",
                    properties: {
                      source: {
                        type: "string",
                        enum: ["gemini", "database_fallback"],
                        example: "gemini",
                      },
                      model: {
                        type: "string",
                        nullable: true,
                        example: "gemini-2.5-flash",
                      },
                      fallback_reason: {
                        type: "string",
                        nullable: true,
                        example: "GEMINI_TIMEOUT",
                      },
                      reply: {
                        type: "string",
                        example:
                          "Saat ini tersedia Workshop REST API Modern dengan sisa kuota 48 kursi.",
                      },
                      context_summary: {
                        type: "object",
                        properties: {
                          categories_count: { type: "integer", example: 6 },
                          open_events_count: { type: "integer", example: 2 },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        400: { $ref: "#/components/responses/BadRequest" },
        429: { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
};

module.exports = assistantPaths;