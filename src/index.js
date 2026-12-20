
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  }
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/api/config") {
      return json({
        aiReady: Boolean(env.GEMINI_API_KEY),
        checkoutUrl: env.CHECKOUT_URL || ""
      });
    }

    if (request.method === "POST" && url.pathname === "/api/chat") {
      if (!env.GEMINI_API_KEY) {
        return json({ error: "کلید هوش مصنوعی هنوز تنظیم نشده است." }, 503);
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "درخواست نامعتبر است." }, 400);
      }

      const message = typeof body.message === "string"
        ? body.message.trim()
        : "";

      if (!message || message.length > 12000) {
        return json({ error: "پیام خالی یا بیش از حد طولانی است." }, 400);
      }

      const history = Array.isArray(body.history)
        ? body.history.slice(-10).filter(x =>
            ["user", "model"].includes(x?.role) &&
            Array.isArray(x?.parts)
          )
        : [];

      const contents = [
        ...history,
        { role: "user", parts: [{ text: message }] }
      ];

      const model = env.GEMINI_MODEL || "gemini-2.5-flash";

      const endpoint =
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-goog-api-key": env.GEMINI_API_KEY
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{
                text: "You are OmniHelp AI, a helpful multilingual assistant. Reply in the language requested by the user. If no language is specified, reply in the language of the latest user message. Be clear, honest, and concise."
              }]
            },
            contents,
            generationConfig: {
              maxOutputTokens: 1200
            }
          })
        });

        const result = await response.json();

        if (!response.ok) {
          return json({
            error: result?.error?.message || "AI service error"
          }, 502);
        }

        const reply = result?.candidates?.[0]?.content?.parts
          ?.map(p => p.text || "")
          .join("")
          .trim();

        if (!reply) {
          return json({ error: "پاسخ دریافت نشد." }, 502);
        }

        return json({ reply });

      } catch {
        return json({ error: "اتصال به هوش مصنوعی برقرار نشد." }, 502);
      }
    }

    if (url.pathname.startsWith("/api/")) {
      return json({ error: "مسیر API پیدا نشد." }, 404);
    }

    return env.ASSETS.fetch(request);
  }
};
