const STORAGE_KEY = "orbit_ai_settings_v2";

export const LLM_PRESETS = [
  { label: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat", visionModel: "" },
  {
    label: "阿里云百炼 (Qwen)",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    model: "qwen-plus",
    visionModel: "qwen-vl-plus",
  },
  {
    label: "硅基流动",
    baseUrl: "https://api.siliconflow.cn/v1",
    model: "deepseek-ai/DeepSeek-V3",
    visionModel: "Qwen/Qwen2.5-VL-72B-Instruct",
  },
  {
    label: "智谱 GLM",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    model: "glm-4-plus",
    visionModel: "glm-4v-plus",
  },
  { label: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "gpt-4.1-mini", visionModel: "gpt-4.1-mini" },
];

export const EMPTY_AI_SETTINGS = {
  baseUrl: "",
  apiKey: "",
  model: "",
  visionModel: "",
  searchProvider: "bocha",
  searchApiKey: "",
  githubToken: "",
};

export function loadAISettings() {
  if (typeof window === "undefined") return { ...EMPTY_AI_SETTINGS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...EMPTY_AI_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...EMPTY_AI_SETTINGS, ...(parsed || {}) };
  } catch {
    return { ...EMPTY_AI_SETTINGS };
  }
}

export function saveAISettings(next) {
  if (typeof window === "undefined") return;
  const clean = {
    baseUrl: (next.baseUrl || "").trim(),
    apiKey: (next.apiKey || "").trim(),
    model: (next.model || "").trim(),
    visionModel: (next.visionModel || "").trim(),
    searchProvider: (next.searchProvider || "bocha").trim(),
    searchApiKey: (next.searchApiKey || "").trim(),
    githubToken: (next.githubToken || "").trim(),
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  return clean;
}

export function buildAIHeaders(overrideSettings) {
  const s = overrideSettings || loadAISettings();
  const headers = { "Content-Type": "application/json" };
  if (s.baseUrl) headers["x-orbit-llm-base-url"] = s.baseUrl;
  if (s.apiKey) headers["x-orbit-llm-api-key"] = s.apiKey;
  if (s.model) headers["x-orbit-llm-model"] = s.model;
  if (s.visionModel) headers["x-orbit-llm-vision-model"] = s.visionModel;
  if (s.searchProvider) headers["x-orbit-search-provider"] = s.searchProvider;
  if (s.searchApiKey) headers["x-orbit-search-api-key"] = s.searchApiKey;
  if (s.githubToken) headers["x-orbit-github-token"] = s.githubToken;
  return headers;
}

export async function postAI(endpoint, payload, overrideSettings) {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: buildAIHeaders(overrideSettings),
    body: JSON.stringify(payload || {}),
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  if (!res.ok) {
    const err = new Error(data.error || `请求失败（HTTP ${res.status}）`);
    err.code = data.code || "REQUEST_FAILED";
    err.status = res.status;
    throw err;
  }
  return data;
}
