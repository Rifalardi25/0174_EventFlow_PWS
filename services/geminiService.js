const { parsePositiveIntEnv } = require("../middlewares/security");

const GEMINI_API_BASE =
  "https://generativelanguage.googleapis.com/v1beta/models";

async function askGemini(
  { systemInstruction, userPrompt },
  { fetchImpl = fetch } = {}
) {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  const rawModel = (process.env.GEMINI_MODEL || "").trim();
  const model = rawModel.replace(/^models\//, "");
  const timeoutMs = parsePositiveIntEnv("GEMINI_TIMEOUT_MS", 4500);

  if (!apiKey || !model) {
    const err = new Error(
      "Konfigurasi GEMINI_API_KEY atau GEMINI_MODEL belum diatur."
    );
    err.code = "GEMINI_NOT_CONFIGURED";
    throw err;
  }

  const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;

  const response = await fetchImpl(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [
        {
          role: "user",
          parts: [{ text: userPrompt }],
        },
      ],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 400,
      },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    const err = new Error(
      `Permintaan ke Gemini gagal dengan status HTTP ${response.status}`
    );
    err.code =
      response.status === 429 ? "GEMINI_RATE_LIMITED" : "GEMINI_UPSTREAM_ERROR";
    err.upstreamStatus = response.status;
    throw err;
  }

  const payload = await response.json();
  const parts = payload?.candidates?.[0]?.content?.parts || [];
  const replyText = parts
    .map((part) => (typeof part?.text === "string" ? part.text : ""))
    .filter(Boolean)
    .join("\n")
    .trim();

  if (!replyText) {
    const err = new Error(
      "Respons Gemini kosong atau diblokir oleh kebijakan keamanan."
    );
    err.code = "GEMINI_EMPTY_RESPONSE";
    throw err;
  }

  return { replyText, model };
}

module.exports = {
  askGemini,
};