let workerEnv = {};
try {
  const mod = await import("cloudflare:workers");
  workerEnv = mod?.env || {};
} catch {
  workerEnv = {};
}

const PRIVATE_HOST_RE =
  /^(?:localhost|127(?:\.\d{1,3}){3}|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2}|169\.254(?:\.\d{1,3}){2}|0\.0\.0\.0|\[::1\]|::1|.*\.local|.*\.internal)$/i;

export class AIError extends Error {
  constructor(message, status = 400, code = "AI_ERROR") {
    super(message);
    this.name = "AIError";
    this.status = status;
    this.code = code;
  }
}

function readEnv(key) {
  return (workerEnv?.[key] ?? process.env?.[key] ?? "").toString().trim();
}

export function validateExternalUrl(rawUrl, { requireHttps = true, allowServerLocal = false } = {}) {
  if (!rawUrl || typeof rawUrl !== "string") {
    throw new AIError("接口地址不能为空。", 400, "INVALID_URL");
  }
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new AIError("URL 格式无效，请检查是否包含 https://。", 400, "INVALID_URL");
  }
  if (requireHttps && parsed.protocol !== "https:") {
    if (!(allowServerLocal && parsed.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/i.test(parsed.hostname))) {
      throw new AIError("出于安全考虑，自定义接口地址必须使用 https:// 协议。", 400, "INSECURE_URL");
    }
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new AIError("仅支持 HTTP/HTTPS 协议地址。", 400, "INVALID_PROTOCOL");
  }
  if (!allowServerLocal && PRIVATE_HOST_RE.test(parsed.hostname)) {
    throw new AIError("不允许访问本地回环或内网私有地址。", 400, "SSRF_BLOCKED");
  }
  return parsed.toString();
}

export function getServerCapabilities() {
  const baseUrl = readEnv("LLM_BASE_URL") || "https://api.deepseek.com/v1";
  const model = readEnv("LLM_MODEL") || "deepseek-chat";
  const searchProvider = (readEnv("SEARCH_PROVIDER") || "bocha").toLowerCase();
  return {
    hasServerLLMKey: Boolean(readEnv("LLM_API_KEY")),
    defaultBaseUrl: baseUrl,
    defaultModel: model,
    hasServerSearchKey: Boolean(readEnv("SEARCH_API_KEY")),
    defaultSearchProvider: ["bocha", "tavily", "serper"].includes(searchProvider) ? searchProvider : "bocha",
    hasServerGithubToken: Boolean(readEnv("GITHUB_TOKEN")),
  };
}

export function resolveAIConfig(req) {
  const h = req?.headers;
  const clientBaseUrl = h?.get("x-orbit-llm-base-url")?.trim() || "";
  const clientApiKey = h?.get("x-orbit-llm-api-key")?.trim() || "";
  const clientModel = h?.get("x-orbit-llm-model")?.trim() || "";
  const clientSearchProvider = h?.get("x-orbit-search-provider")?.trim().toLowerCase() || "";
  const clientSearchKey = h?.get("x-orbit-search-api-key")?.trim() || "";
  const clientGithubToken = h?.get("x-orbit-github-token")?.trim() || "";

  const serverBaseUrl = readEnv("LLM_BASE_URL") || "https://api.deepseek.com/v1";
  const serverApiKey = readEnv("LLM_API_KEY");
  const serverModel = readEnv("LLM_MODEL") || "deepseek-chat";
  const serverSearchProvider = (readEnv("SEARCH_PROVIDER") || "bocha").toLowerCase();
  const serverSearchKey = readEnv("SEARCH_API_KEY");
  const serverGithubToken = readEnv("GITHUB_TOKEN");

  const usingClientBase = Boolean(clientBaseUrl);
  const rawBaseUrl = usingClientBase ? clientBaseUrl : serverBaseUrl;
  const baseUrl = validateExternalUrl(rawBaseUrl, {
    requireHttps: true,
    allowServerLocal: !usingClientBase && process.env.NODE_ENV === "development",
  });

  const apiKey = clientApiKey || serverApiKey;
  const model = clientModel || serverModel;
  const rawProvider = clientSearchProvider || serverSearchProvider || "bocha";
  const searchProvider = ["bocha", "tavily", "serper"].includes(rawProvider) ? rawProvider : "bocha";
  const searchApiKey = clientSearchKey || serverSearchKey;
  const githubToken = clientGithubToken || serverGithubToken;

  return {
    baseUrl,
    apiKey,
    model,
    searchProvider,
    searchApiKey,
    githubToken,
    keySource: clientApiKey ? "client" : serverApiKey ? "server" : "none",
  };
}

function buildChatCompletionsUrl(baseUrl) {
  const u = new URL(baseUrl);
  const cleanPath = u.pathname.replace(/\/+$/, "");
  if (cleanPath.endsWith("/chat/completions")) {
    u.pathname = cleanPath;
  } else if (!cleanPath || cleanPath === "/") {
    u.pathname = "/v1/chat/completions";
  } else {
    u.pathname = `${cleanPath}/chat/completions`;
  }
  return u.toString();
}

export function extractJson(raw) {
  if (!raw || typeof raw !== "string") {
    throw new AIError("模型未返回有效内容。", 502, "EMPTY_RESPONSE");
  }
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Continue trying fenced code block or outermost object/array extraction.
  }
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    try {
      return JSON.parse(fenced[1].trim());
    } catch {
      // Fall through to bracket scan.
    }
  }
  const firstObj = trimmed.indexOf("{");
  const firstArr = trimmed.indexOf("[");
  let start = -1;
  let end = -1;
  if (firstObj !== -1 && (firstArr === -1 || firstObj < firstArr)) {
    start = firstObj;
    end = trimmed.lastIndexOf("}");
  } else if (firstArr !== -1) {
    start = firstArr;
    end = trimmed.lastIndexOf("]");
  }
  if (start !== -1 && end > start) {
    const candidate = trimmed.slice(start, end + 1);
    try {
      return JSON.parse(candidate);
    } catch {
      const cleaned = candidate.replace(/,\s*([}\]])/g, "$1");
      try {
        return JSON.parse(cleaned);
      } catch {
        // Fall through.
      }
    }
  }
  throw new AIError("模型返回格式解析失败，请重试或更换推理能力更强的模型。", 502, "INVALID_JSON_OUTPUT");
}

export async function callLLM(config, { messages, temperature = 0.3, maxTokens = 4096, jsonMode = false, timeoutMs = 90000 }) {
  if (!config?.apiKey) {
    throw new AIError(
      "尚未配置大模型 API Key。请点击右上角「AI 配置」填入你的 API Key，或在 Orbit/.dev.vars 中配置默认密钥。",
      422,
      "MISSING_API_KEY"
    );
  }
  const endpoint = buildChatCompletionsUrl(config.baseUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const makePayload = (withResponseFormat) => ({
    model: config.model,
    messages,
    temperature,
    max_tokens: maxTokens,
    ...(withResponseFormat ? { response_format: { type: "json_object" } } : {}),
  });

  try {
    let res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(makePayload(jsonMode)),
      signal: controller.signal,
    });

    // Some OpenAI-compatible gateways reject response_format; gracefully retry once without it.
    if (!res.ok && jsonMode && [400, 422].includes(res.status)) {
      res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify(makePayload(false)),
        signal: controller.signal,
      });
    }

    if (!res.ok) {
      let detail = "";
      try {
        const errJson = await res.json();
        detail = errJson?.error?.message || errJson?.message || "";
      } catch {
        detail = (await res.text().catch(() => "")).slice(0, 180);
      }
      if (res.status === 401 || res.status === 403) {
        throw new AIError(`大模型 API 鉴权失败（${res.status}）：请检查 API Key 是否正确。${detail ? ` (${detail})` : ""}`, 401, "AUTH_FAILED");
      }
      if (res.status === 429) {
        throw new AIError(`大模型请求触发限流或额度不足（429）。${detail ? ` (${detail})` : ""}`, 429, "RATE_LIMITED");
      }
      throw new AIError(`大模型接口返回异常（HTTP ${res.status}）${detail ? `：${detail}` : "。"}`, 502, "UPSTREAM_ERROR");
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      throw new AIError("大模型返回内容为空，请稍后重试。", 502, "EMPTY_RESPONSE");
    }
    return content.trim();
  } catch (err) {
    if (err instanceof AIError) throw err;
    if (err?.name === "AbortError") {
      throw new AIError("大模型响应超时，请稍后重试或切换响应更快的模型。", 504, "TIMEOUT");
    }
    throw new AIError(`无法连接大模型接口：${err?.message || "网络异常"}`, 502, "NETWORK_ERROR");
  } finally {
    clearTimeout(timer);
  }
}

export async function callLLMJson(config, opts) {
  const raw = await callLLM(config, { ...opts, jsonMode: true });
  return extractJson(raw);
}

export function aiJsonResponse(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export function handleAIError(err) {
  if (err instanceof AIError) {
    return aiJsonResponse({ error: err.message, code: err.code }, err.status);
  }
  return aiJsonResponse({ error: err?.message || "服务处理异常，请稍后重试。", code: "INTERNAL_ERROR" }, 500);
}
