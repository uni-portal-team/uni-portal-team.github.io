const OpenAI = require("openai");

class OpenRouterService {
  constructor() {
    const baseURL = process.env.OPENROUTER_API_URL;
    const apiKey = process.env.OPENROUTER_API_KEY;

    if (!baseURL) {
      console.warn("OPENROUTER_API_URL is not set. AI features may not work.");
    }
    if (!apiKey) {
      console.warn("OPENROUTER_API_KEY is not set. AI features may not work.");
    }

    this.client = new OpenAI({
      baseURL,
      apiKey,
      // Optional headers recommended by OpenRouter (safe to include)
      defaultHeaders: {
        "HTTP-Referer":
          process.env.OPENROUTER_HTTP_REFERER || "http://localhost",
        "X-Title":
          process.env.OPENROUTER_APP_NAME || "Student Management System",
      },
    });

    this.model = process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini";
  }

  async chatCompletion(messages, options = {}) {
    const completion = await this.client.chat.completions.create({
      model: options.model || this.model,
      messages,
      temperature: options.temperature ?? 0.4,
      max_tokens: options.maxTokens ?? 900,
      // Many OpenRouter models support JSON-mode through the OpenAI-compatible API.
      ...(options.responseFormat
        ? { response_format: options.responseFormat }
        : {}),
    });

    return completion.choices?.[0]?.message?.content || "";
  }
}

module.exports = new OpenRouterService();
