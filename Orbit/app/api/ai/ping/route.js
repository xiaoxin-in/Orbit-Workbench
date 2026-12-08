import { aiJsonResponse, callLLM, getServerCapabilities, handleAIError, resolveAIConfig } from "../../../../lib/ai";
import { searchWebJobs } from "../../../../lib/search";

export const dynamic = "force-dynamic";

export async function GET() {
  return aiJsonResponse(getServerCapabilities());
}

export async function POST(req) {
  try {
    const config = resolveAIConfig(req);
    let body = {};
    try {
      body = await req.json();
    } catch {
      body = {};
    }
    const target = body?.target || "llm";
    const started = Date.now();

    if (target === "search") {
      const results = await searchWebJobs(config, "互联网 校招 实习生 招聘", { count: 2 });
      return aiJsonResponse({
        ok: true,
        target: "search",
        provider: config.searchProvider,
        count: results.length,
        latencyMs: Date.now() - started,
      });
    }

    const reply = await callLLM(config, {
      messages: [
        { role: "system", content: "You are a connectivity check endpoint. Reply with OK." },
        { role: "user", content: "Reply with OK only." },
      ],
      temperature: 0,
      maxTokens: 16,
      timeoutMs: 25000,
    });

    return aiJsonResponse({
      ok: true,
      target: "llm",
      model: config.model,
      keySource: config.keySource,
      reply: reply.slice(0, 40),
      latencyMs: Date.now() - started,
    });
  } catch (err) {
    return handleAIError(err);
  }
}
