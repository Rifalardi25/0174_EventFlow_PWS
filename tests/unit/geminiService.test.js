const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { askGemini } = require("../../services/geminiService");

describe("services/geminiService unit tests", () => {
  it("Melempar GEMINI_NOT_CONFIGURED apabila GEMINI_API_KEY atau GEMINI_MODEL kosong", async () => {
    const origKey = process.env.GEMINI_API_KEY;
    const origModel = process.env.GEMINI_MODEL;

    try {
      delete process.env.GEMINI_API_KEY;
      delete process.env.GEMINI_MODEL;

      await assert.rejects(
        () =>
          askGemini({
            systemInstruction: "Aturan uji",
            userPrompt: "Pertanyaan uji",
          }),
        (err) => err.code === "GEMINI_NOT_CONFIGURED"
      );
    } finally {
      if (origKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = origKey;

      if (origModel === undefined) delete process.env.GEMINI_MODEL;
      else process.env.GEMINI_MODEL = origModel;
    }
  });

  it("Mengirim header x-goog-api-key dan memparsing teks jawaban Gemini dengan benar", async () => {
    const origKey = process.env.GEMINI_API_KEY;
    const origModel = process.env.GEMINI_MODEL;

    try {
      process.env.GEMINI_API_KEY = "test-only-dummy-key";
      process.env.GEMINI_MODEL = "models/gemini-2.5-flash";

      let capturedUrl = null;
      let capturedOptions = null;

      const mockFetch = async (url, options) => {
        capturedUrl = url;
        capturedOptions = options;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            candidates: [
              {
                content: {
                  parts: [{ text: "Tersedia 2 acara berstatus open." }],
                },
              },
            ],
          }),
        };
      };

      const result = await askGemini(
        {
          systemInstruction: "Jawab singkat",
          userPrompt: "Ada acara apa?",
        },
        { fetchImpl: mockFetch }
      );

      assert.equal(result.model, "gemini-2.5-flash");
      assert.equal(result.replyText, "Tersedia 2 acara berstatus open.");
      assert.ok(
        capturedUrl.endsWith("/gemini-2.5-flash:generateContent"),
        "Prefiks models/ seharusnya dinormalisasi"
      );
      assert.equal(capturedUrl.includes("test-only-dummy-key"), false);
      assert.equal(
        capturedOptions.headers["x-goog-api-key"],
        "test-only-dummy-key"
      );
    } finally {
      if (origKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = origKey;

      if (origModel === undefined) delete process.env.GEMINI_MODEL;
      else process.env.GEMINI_MODEL = origModel;
    }
  });

  it("Memetakan status HTTP 429 dari Gemini menjadi GEMINI_RATE_LIMITED", async () => {
    const origKey = process.env.GEMINI_API_KEY;
    const origModel = process.env.GEMINI_MODEL;

    try {
      process.env.GEMINI_API_KEY = "test-only-dummy-key";
      process.env.GEMINI_MODEL = "gemini-2.5-flash";

      const mockFetch = async () => ({
        ok: false,
        status: 429,
        json: async () => ({}),
      });

      await assert.rejects(
        () =>
          askGemini(
            { systemInstruction: "Uji", userPrompt: "Uji" },
            { fetchImpl: mockFetch }
          ),
        (err) => err.code === "GEMINI_RATE_LIMITED" && err.upstreamStatus === 429
      );
    } finally {
      if (origKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = origKey;

      if (origModel === undefined) delete process.env.GEMINI_MODEL;
      else process.env.GEMINI_MODEL = origModel;
    }
  });
});