import { AIError, validateExternalUrl } from "./ai.js";

const CAPTCHA_MARKERS = [
  "verify you are human",
  "cf-turnstile",
  "g-recaptcha",
  "h-captcha",
  "安全验证",
  "拖动滑块",
  "人机验证",
];

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

export function htmlToReadableText(html) {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeEntities(titleMatch[1].replace(/\s+/g, " ").trim()) : "";
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<\/(?:p|div|li|tr|section|article|header|h[1-6])>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  const body = decodeEntities(stripped)
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
  return { title, text: body.slice(0, 18000) };
}

export async function fetchPublicPageText(rawUrl) {
  const url = validateExternalUrl(rawUrl, { requireHttps: false, allowServerLocal: false });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, {
      headers: {
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        "User-Agent": "Mozilla/5.0 (compatible; OrbitJobReader/2.0)",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new AIError(
        `该招聘页面无法直接读取（HTTP ${res.status}），可能要求登录或受站点保护。请直接复制页面上的 JD 文字粘贴导入。`,
        422,
        "PAGE_UNREACHABLE"
      );
    }
    const html = await res.text();
    const lower = html.toLowerCase();
    if (CAPTCHA_MARKERS.some((m) => lower.includes(m)) && html.length < 25000) {
      throw new AIError(
        "该招聘站点启用了登录或人机验证保护，无法自动读取正文。请直接复制招聘页上的 JD 文字粘贴到下方文本框中。",
        422,
        "PAGE_PROTECTED"
      );
    }
    const { title, text } = htmlToReadableText(html);
    if (text.length < 60) {
      throw new AIError(
        "该链接为纯前端动态渲染页面，未提取到足够正文。请直接复制页面中的岗位描述文字粘贴导入。",
        422,
        "PAGE_EMPTY"
      );
    }
    return { url, title, text };
  } catch (err) {
    if (err instanceof AIError) throw err;
    throw new AIError(
      "无法访问该招聘链接，请核对网址是否公开可访问，或直接粘贴岗位 JD 文本。",
      422,
      "PAGE_FETCH_ERROR"
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function searchWebJobs(config, query, { count = 8 } = {}) {
  if (!config?.searchApiKey) {
    throw new AIError(
      "尚未配置联网搜索 API Key（支持博查 Bocha / Tavily / Serper）。你可以在右上角「AI 配置」中填入搜索 Key，或直接使用旁边的「粘贴链接 / 批量文本初筛」导入岗位。",
      422,
      "MISSING_SEARCH_KEY"
    );
  }
  const provider = config.searchProvider || "bocha";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);

  try {
    if (provider === "tavily") {
      const res = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: config.searchApiKey,
          query,
          search_depth: "advanced",
          max_results: count,
          include_raw_content: false,
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new AIError(`Tavily 搜索接口返回错误（HTTP ${res.status}），请检查搜索 API Key。`, 502, "SEARCH_ERROR");
      const data = await res.json();
      return (data?.results || []).map((item) => ({
        title: item.title || "",
        url: item.url || "",
        snippet: (item.content || "").slice(0, 1200),
      }));
    }

    if (provider === "serper") {
      const res = await fetch("https://google.serper.dev/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": config.searchApiKey,
        },
        body: JSON.stringify({ q: query, gl: "cn", hl: "zh-cn", num: count }),
        signal: controller.signal,
      });
      if (!res.ok) throw new AIError(`Serper 搜索接口返回错误（HTTP ${res.status}），请检查搜索 API Key。`, 502, "SEARCH_ERROR");
      const data = await res.json();
      return (data?.organic || []).map((item) => ({
        title: item.title || "",
        url: item.link || "",
        snippet: (item.snippet || "").slice(0, 1200),
      }));
    }

    // Default: Bocha Web Search API (https://api.bochaai.com/v1/web-search)
    const res = await fetch("https://api.bochaai.com/v1/web-search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.searchApiKey}`,
      },
      body: JSON.stringify({
        query,
        freshness: "oneMonth",
        summary: true,
        count,
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new AIError(`博查搜索接口返回错误（HTTP ${res.status}），请检查搜索 API Key。`, 502, "SEARCH_ERROR");
    const data = await res.json();
    const list = data?.data?.webPages?.value || data?.webPages?.value || [];
    return list.map((item) => ({
      title: item.name || item.title || "",
      url: item.url || "",
      snippet: (item.summary || item.snippet || "").slice(0, 1200),
    }));
  } catch (err) {
    if (err instanceof AIError) throw err;
    throw new AIError(`联网搜索请求失败：${err?.message || "网络超时"}`, 502, "SEARCH_NETWORK_ERROR");
  } finally {
    clearTimeout(timer);
  }
}
