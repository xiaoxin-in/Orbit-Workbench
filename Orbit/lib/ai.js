let workerEnv = {};
try {
  const mod = await import("cloudflare:workers");
  workerEnv = mod?.env || {};
} catch {
  workerEnv = {};
}

const PRIVATE_HOST_RE =
  /^(?:localhost|127(?:\.\d{1,3}){3}|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2}|169\.254(?:\.\d{1,3}){2}|0\.0\.0\.0|\[::1\]|::1|.*\.local|.*\.internal)$/i;

export const MAX_VISION_IMAGES = 8;
const MAX_IMAGE_DATA_URL_CHARS = 6_000_000;
const IMAGE_DATA_URL_RE = /^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/;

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

export function validateImageDataUrls(images) {
  if (!Array.isArray(images) || images.length === 0) {
    throw new AIError("请至少上传或粘贴一张岗位截图。", 400, "NO_IMAGES");
  }
  if (images.length > MAX_VISION_IMAGES) {
    throw new AIError(`一次最多识别 ${MAX_VISION_IMAGES} 张截图（长截图会自动切片计入张数），请分批识别。`, 400, "TOO_MANY_IMAGES");
  }
  return images.map((img, idx) => {
    if (typeof img !== "string" || !IMAGE_DATA_URL_RE.test(img)) {
      throw new AIError(`第 ${idx + 1} 张截图格式无效，仅支持 PNG / JPG / WebP / GIF 图片。`, 400, "INVALID_IMAGE");
    }
    if (img.length > MAX_IMAGE_DATA_URL_CHARS) {
      throw new AIError(`第 ${idx + 1} 张截图体积过大，请裁剪后重试。`, 413, "IMAGE_TOO_LARGE");
    }
    return img.replace(/\s+/g, "");
  });
}

export function buildVisionContent(text, images) {
  return [{ type: "text", text }, ...images.map((url) => ({ type: "image_url", image_url: { url } }))];
}

export function getServerCapabilities() {
  const baseUrl = readEnv("LLM_BASE_URL") || "https://api.deepseek.com/v1";
  const model = readEnv("LLM_MODEL") || "deepseek-chat";
  const searchProvider = (readEnv("SEARCH_PROVIDER") || "bocha").toLowerCase();
  return {
    hasServerLLMKey: Boolean(readEnv("LLM_API_KEY")),
    defaultBaseUrl: baseUrl,
    defaultModel: model,
    defaultVisionModel: readEnv("LLM_VISION_MODEL") || "",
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
  const clientVisionModel = h?.get("x-orbit-llm-vision-model")?.trim() || "";
  const clientSearchProvider = h?.get("x-orbit-search-provider")?.trim().toLowerCase() || "";
  const clientSearchKey = h?.get("x-orbit-search-api-key")?.trim() || "";
  const clientGithubToken = h?.get("x-orbit-github-token")?.trim() || "";

  const serverBaseUrl = readEnv("LLM_BASE_URL") || "https://api.deepseek.com/v1";
  const serverApiKey = readEnv("LLM_API_KEY");
  const serverModel = readEnv("LLM_MODEL") || "deepseek-chat";
  const serverVisionModel = readEnv("LLM_VISION_MODEL");
  const serverSearchProvider = (readEnv("SEARCH_PROVIDER") || "bocha").toLowerCase();

  const usingClientBase = Boolean(clientBaseUrl);
  const baseUrl = validateExternalUrl(usingClientBase ? clientBaseUrl : serverBaseUrl, {
    requireHttps: true,
    allowServerLocal: !usingClientBase && process.env.NODE_ENV === "development",
  });

  const model = clientModel || serverModel;
  const rawProvider = clientSearchProvider || serverSearchProvider || "bocha";

  return {
    baseUrl,
    apiKey: clientApiKey || serverApiKey,
    model,
    visionModel: clientVisionModel || serverVisionModel || model,
    searchProvider: ["bocha", "tavily", "serper"].includes(rawProvider) ? rawProvider : "bocha",
    searchApiKey: clientSearchKey || readEnv("SEARCH_API_KEY"),
    githubToken: clientGithubToken || readEnv("GITHUB_TOKEN"),
    keySource: clientApiKey ? "client" : serverApiKey ? "server" : "none",
  };
}

export function buildChatCompletionsUrl(baseUrl) {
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

export function stripThinkingBlocks(raw = "") {
  if (typeof raw !== "string") return "";
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

export function normalizeContentPart(part) {
  if (!part) return "";
  if (typeof part === "string") return part;
  if (Array.isArray(part)) {
    return part
      .map((item) => {
        if (typeof item === "string") return item;
        if (item?.type === "thinking" || item?.type === "reasoning") return "";
        return item?.text || item?.content || "";
      })
      .join("");
  }
  if (typeof part === "object") return part.text || part.content || "";
  return "";
}

function accumulateChoice(acc, json) {
  const choice = json?.choices?.[0];
  if (!choice) {
    if (json?.output_text) acc.content += normalizeContentPart(json.output_text);
    return;
  }
  if (choice.finish_reason) acc.finishReason = choice.finish_reason;
  const msg = choice.delta || choice.message;
  if (msg) {
    acc.content += normalizeContentPart(msg.content);
    acc.reasoning += normalizeContentPart(msg.reasoning_content || msg.reasoning);
  } else if (choice.text) {
    acc.content += normalizeContentPart(choice.text);
  }
}

function finalizeAcc(acc) {
  return {
    content: stripThinkingBlocks(acc.content),
    reasoning: acc.reasoning.trim(),
    finishReason: acc.finishReason,
  };
}

export function parseNonStreamPayload(data) {
  const acc = { content: "", reasoning: "", finishReason: "" };
  if (data && typeof data === "object") accumulateChoice(acc, data);
  return finalizeAcc(acc);
}

function consumeSSELine(acc, rawLine) {
  const line = rawLine.trim();
  if (!line.startsWith("data:")) return;
  const payload = line.slice(5).trim();
  if (!payload || payload === "[DONE]") return;
  try {
    const json = JSON.parse(payload);
    if (json?.error) {
      acc.streamError = json.error?.message || JSON.stringify(json.error).slice(0, 200);
      return;
    }
    accumulateChoice(acc, json);
  } catch {
    // Ignore keep-alive comments or partial frames
  }
}

export function parseSSEText(sseRaw = "") {
  const acc = { content: "", reasoning: "", finishReason: "" };
  for (const line of sseRaw.split(/\r?\n/)) consumeSSELine(acc, line);
  return { ...finalizeAcc(acc), streamError: acc.streamError || "" };
}

async function readLLMResponseBody(res) {
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (ct.includes("text/event-stream") && res.body) {
    const acc = { content: "", reasoning: "", finishReason: "" };
    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nlIdx;
      while ((nlIdx = buffer.indexOf("\n")) !== -1) {
        consumeSSELine(acc, buffer.slice(0, nlIdx));
        buffer = buffer.slice(nlIdx + 1);
      }
    }
    buffer += decoder.decode();
    for (const line of buffer.split(/\r?\n/)) consumeSSELine(acc, line);
    return { ...finalizeAcc(acc), streamError: acc.streamError || "" };
  }

  const rawText = (await res.text()).trim();
  if (rawText.startsWith("data:")) return parseSSEText(rawText);
  try {
    return { ...parseNonStreamPayload(JSON.parse(rawText)), streamError: "" };
  } catch {
    return { content: stripThinkingBlocks(rawText), reasoning: "", finishReason: "", streamError: "" };
  }
}

export function extractJson(raw) {
  if (!raw || typeof raw !== "string") {
    throw new AIError("模型未返回有效内容。", 502, "EMPTY_RESPONSE");
  }
  const trimmed = stripThinkingBlocks(raw);
  const tryParse = (text) => {
    try {
      return { ok: true, value: JSON.parse(text) };
    } catch {
      try {
        return { ok: true, value: JSON.parse(text.replace(/,\s*([}\]])/g, "$1")) };
      } catch {
        return { ok: false };
      }
    }
  };

  const direct = tryParse(trimmed);
  if (direct.ok) return direct.value;

  const fenced = [...trimmed.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
  for (let i = fenced.length - 1; i >= 0; i--) {
    const block = fenced[i]?.[1]?.trim();
    if (!block) continue;
    const r = tryParse(block);
    if (r.ok) return r.value;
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
    const r = tryParse(trimmed.slice(start, end + 1));
    if (r.ok) return r.value;
  }
  throw new AIError("模型返回格式解析失败，请重试或更换推理能力更强的模型。", 502, "INVALID_JSON_OUTPUT");
}

function handleUpstreamHttpError(status, rawBody, targetModel, isVision) {
  let detail = "";
  try {
    const errJson = JSON.parse(rawBody);
    detail = errJson?.error?.message || errJson?.message || "";
  } catch {
    detail = (rawBody || "").slice(0, 200);
  }
  const combined = `${detail} ${rawBody || ""}`;

  if (
    isVision &&
    [400, 404, 415, 422, 500].includes(status) &&
    /image|vision|multimodal|multi-modal|content.*(?:array|list|type)|unknown variant|not support|unsupported|image_url/i.test(combined)
  ) {
    throw new AIError(
      `当前模型（${targetModel}）不支持识别图片。请在右上角「AI 配置」中填写支持视觉的「识图模型」（如 qwen-vl-plus、glm-4v-plus、gpt-4.1-mini），或直接复制 JD 文字粘贴。`,
      422,
      "VISION_NOT_SUPPORTED"
    );
  }
  if (status === 404 && /model/i.test(combined)) {
    throw new AIError(`模型「${targetModel}」不存在或当前 Key 无权访问，请检查模型名称。${detail ? ` (${detail})` : ""}`, 422, "MODEL_NOT_FOUND");
  }
  if (status === 401 || status === 403) {
    throw new AIError(`大模型 API 鉴权失败（${status}）：请检查 API Key 是否正确。${detail ? ` (${detail})` : ""}`, 401, "AUTH_FAILED");
  }
  if (status === 429) {
    throw new AIError(`大模型请求触发限流或额度不足（429）。${detail ? ` (${detail})` : ""}`, 429, "RATE_LIMITED");
  }
  throw new AIError(`大模型接口返回异常（HTTP ${status}）${detail ? `：${detail}` : "。"}`, 502, "UPSTREAM_ERROR");
}

/**
 * Low-level request. Always streams by default (SSE) so long generations never hit idle-connection
 * timeouts, never sets `response_format` (DeepSeek JSON mode can emit endless blank lines → empty content),
 * and never caps `max_tokens` unless explicitly asked (reasoning models would otherwise burn the budget
 * on thinking and return empty content).
 */
export async function requestLLM(
  config,
  { messages, modelOverride = "", temperature = 0.3, maxTokens, stream = true, isVision = false, timeoutMs = 180000 }
) {
  if (!config?.apiKey) {
    throw new AIError(
      "尚未配置大模型 API Key。请点击右上角「AI 配置」填入你的 API Key，或在 Orbit/.dev.vars 中配置默认密钥。",
      422,
      "MISSING_API_KEY"
    );
  }
  const targetModel = modelOverride || (isVision ? config.visionModel || config.model : config.model);
  const endpoint = buildChatCompletionsUrl(config.baseUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const send = (useStream) =>
    fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: useStream ? "text/event-stream, application/json" : "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: targetModel,
        messages,
        temperature,
        stream: useStream,
        ...(Number.isInteger(maxTokens) && maxTokens > 0 ? { max_tokens: maxTokens } : {}),
      }),
      signal: controller.signal,
    });

  try {
    let res = await send(stream);
    if (!res.ok && stream && [400, 422, 501].includes(res.status)) {
      const probe = await res.text().catch(() => "");
      if (/stream/i.test(probe)) {
        res = await send(false);
      } else {
        handleUpstreamHttpError(res.status, probe, targetModel, isVision);
      }
    }
    if (!res.ok) {
      handleUpstreamHttpError(res.status, await res.text().catch(() => ""), targetModel, isVision);
    }
    const parsed = await readLLMResponseBody(res);
    if (parsed.streamError && !parsed.content) {
      handleUpstreamHttpError(400, JSON.stringify({ error: { message: parsed.streamError } }), targetModel, isVision);
    }
    return { ...parsed, model: targetModel };
  } catch (err) {
    if (err instanceof AIError) throw err;
    if (err?.name === "AbortError") {
      throw new AIError("大模型响应超时，请稍后重试或切换响应更快的对话模型。", 504, "TIMEOUT");
    }
    throw new AIError(`无法连接大模型接口：${err?.message || "网络异常"}`, 502, "NETWORK_ERROR");
  } finally {
    clearTimeout(timer);
  }
}

function truncatedError(model) {
  return new AIError(
    `模型（${model}）输出达到长度上限被截断。请减少单次内容量（如批量初筛少贴几个岗位），或切换非深度思考模型（如 deepseek-chat / qwen-plus）。`,
    502,
    "LENGTH_TRUNCATED"
  );
}

function pickUsableText(r) {
  if (r.content) return r.content;
  if (r.reasoning && /\{[\s\S]*\}/.test(r.reasoning)) return r.reasoning;
  return "";
}

export async function callLLM(config, opts) {
  const r = await requestLLM(config, opts);
  const text = pickUsableText(r);
  if (text) return text;
  if (r.finishReason === "length") throw truncatedError(r.model);
  throw new AIError(`大模型（${r.model}）返回内容为空，请重试或检查模型名称是否可用。`, 502, "EMPTY_RESPONSE");
}

export async function callLLMJson(config, opts) {
  const r = await requestLLM(config, { ...opts, maxTokens: undefined, stream: opts?.stream ?? true });
  const text = pickUsableText(r);
  if (!text) {
    if (r.finishReason === "length") throw truncatedError(r.model);
    throw new AIError(`大模型（${r.model}）返回内容为空，请重试或检查模型名称是否可用。`, 502, "EMPTY_RESPONSE");
  }
  try {
    return extractJson(text);
  } catch (err) {
    if (r.finishReason === "length") throw truncatedError(r.model);
    throw err;
  }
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
