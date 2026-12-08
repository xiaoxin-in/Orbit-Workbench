import { AIError } from "./ai.js";

const IGNORED_PATH_RE =
  /(?:^|\/)(?:node_modules|\.git|\.next|dist|build|out|coverage|target|vendor|__pycache__|\.venv|venv|\.wrangler)(?:\/|$)|\.(?:png|jpe?g|gif|webp|ico|svg|woff2?|ttf|eot|mp4|mp3|pdf|zip|tar|gz|lock)$/i;

const MANIFEST_CANDIDATES = [
  "package.json",
  "pyproject.toml",
  "requirements.txt",
  "go.mod",
  "pom.xml",
  "Cargo.toml",
];

export function parseGithubRepoInput(input) {
  if (!input || typeof input !== "string") return null;
  const trimmed = input.trim().replace(/\.git$/i, "");
  const shortMatch = trimmed.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  if (shortMatch) {
    return { owner: shortMatch[1], repo: shortMatch[2] };
  }
  try {
    const u = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    if (!/^(?:www\.)?github\.com$/i.test(u.hostname)) return null;
    const parts = u.pathname.split("/").filter(Boolean);
    if (parts.length >= 2) {
      return { owner: parts[0], repo: parts[1].replace(/\.git$/i, "") };
    }
  } catch {
    return null;
  }
  return null;
}

function decodeBase64Utf8(b64) {
  const clean = b64.replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder("utf-8").decode(bytes);
}

export async function fetchGithubRepoSnapshot(repoInput, githubToken = "") {
  const parsed = parseGithubRepoInput(repoInput);
  if (!parsed) {
    throw new AIError("GitHub 仓库链接格式不正确，请输入如 https://github.com/用户名/仓库名。", 400, "INVALID_GITHUB_URL");
  }
  const { owner, repo } = parsed;
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "Orbit-Internship-Workbench/2.0",
    ...(githubToken ? { Authorization: `Bearer ${githubToken}` } : {}),
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);

  try {
    const metaRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers,
      signal: controller.signal,
    });
    if (metaRes.status === 404) {
      throw new AIError(`未找到公开仓库 ${owner}/${repo}。若为私有仓库，请在右上角配置 GitHub Token 或直接粘贴项目说明。`, 404, "REPO_NOT_FOUND");
    }
    if (metaRes.status === 403) {
      throw new AIError("GitHub 匿名请求已达速率上限，请在右上角「AI 配置」中填入 GitHub Token 或直接粘贴项目 README。", 429, "GITHUB_RATE_LIMIT");
    }
    if (!metaRes.ok) {
      throw new AIError(`读取 GitHub 仓库失败（HTTP ${metaRes.status}）。`, 502, "GITHUB_ERROR");
    }

    const meta = await metaRes.json();
    const branch = meta.default_branch || "main";

    const [treeRes, readmeRes] = await Promise.all([
      fetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`, {
        headers,
        signal: controller.signal,
      }).catch(() => null),
      fetch(`https://api.github.com/repos/${owner}/${repo}/readme`, {
        headers,
        signal: controller.signal,
      }).catch(() => null),
    ]);

    let treePaths = [];
    let allFiles = [];
    if (treeRes?.ok) {
      const treeData = await treeRes.json();
      allFiles = (treeData?.tree || []).filter((n) => n.type === "blob").map((n) => n.path);
      treePaths = allFiles.filter((p) => !IGNORED_PATH_RE.test(p)).slice(0, 180);
    }

    let readme = "";
    if (readmeRes?.ok) {
      const readmeJson = await readmeRes.json();
      if (readmeJson?.content) {
        readme = decodeBase64Utf8(readmeJson.content).slice(0, 10000);
      }
    }

    const manifestsToFetch = MANIFEST_CANDIDATES.filter((m) => allFiles.includes(m)).slice(0, 2);
    const manifests = [];
    for (const filePath of manifestsToFetch) {
      const fileRes = await fetch(
        `https://api.github.com/repos/${owner}/${repo}/contents/${encodeURIComponent(filePath)}?ref=${encodeURIComponent(branch)}`,
        { headers, signal: controller.signal }
      ).catch(() => null);
      if (fileRes?.ok) {
        const fileJson = await fileRes.json();
        if (fileJson?.content) {
          manifests.push({
            path: filePath,
            content: decodeBase64Utf8(fileJson.content).slice(0, 2500),
          });
        }
      }
    }

    return {
      fullName: meta.full_name || `${owner}/${repo}`,
      htmlUrl: meta.html_url || `https://github.com/${owner}/${repo}`,
      description: meta.description || "",
      language: meta.language || "",
      topics: Array.isArray(meta.topics) ? meta.topics : [],
      stars: meta.stargazers_count || 0,
      defaultBranch: branch,
      treePaths,
      readme,
      manifests,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    if (err instanceof AIError) throw err;
    throw new AIError(`连接 GitHub 失败：${err?.message || "网络超时"}`, 502, "GITHUB_NETWORK_ERROR");
  } finally {
    clearTimeout(timer);
  }
}
