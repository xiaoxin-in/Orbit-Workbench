import { DEFAULT_DIRECTIONS, ROLE_FAMILIES } from "./playbooks.js";

export const directions = DEFAULT_DIRECTIONS;
export const stages = ["关注中", "准备投递", "已投递", "面试中", "已获 Offer", "已结束"];
export const taskStages = ["待开始", "进行中", "已完成"];
export const projectStages = ["计划中", "进行中", "已完成"];
export const expKinds = ["项目经历", "实习经历", "科研竞赛", "校园经历"];
export const verdicts = ["", "方向版可直接投", "建议定制冲刺", "需先补齐短板", "硬条件不符"];

export const todayKey = (date = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

export function dayPlus(date, n) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function monday(date) {
  return dayPlus(date, -((new Date(date + "T12:00:00Z").getUTCDay() + 6) % 7));
}

export const short = (d) => (d ? d.slice(5, 10).replace("-", ".") : "");
export const hours = (m) => Number(((m || 0) / 60).toFixed(1));
export const uid = () => crypto.randomUUID();
export const cleanUrl = (v) => {
  try {
    const u = new URL(v);
    return /^https?:$/.test(u.protocol) ? u.href : "";
  } catch {
    return "";
  }
};
export const names = (v) => [
  ...new Set(
    (v || "")
      .split(/[,，、/\n]/)
      .map((k) => k.trim())
      .filter(Boolean)
  ),
];
export const active = (s) => s.jobs.filter((j) => j.include && j.stage !== "已结束");
export const visibleTasks = (s) => s.tasks.filter((t) => !t.hidden);
export const level = (s, n) => (Object.hasOwn(s.profile.levels, n) ? s.profile.levels[n] : 0);
export const replace = (arr, x) => [x, ...arr.filter((v) => v.id !== x.id)];

// Lightweight local fallback keyword recognizer covering tech, data, product & operations when AI is not invoked
const catalog = [
  ["Python", /\bpython3?\b/i],
  ["Java", /\bjava\b/i],
  ["Go", /\bgo(?:lang)?\b/i],
  ["C++", /c\+\+/i],
  ["TypeScript", /\btypescript\b|\bts\b/i],
  ["JavaScript", /\bjavascript\b|\bjs\b/i],
  ["React", /\breact\b|next\.?js/i],
  ["Vue", /\bvue3?\b|nuxt/i],
  ["Node.js", /node\.?js/i],
  ["Spring Boot", /spring\s*boot|spring\s*cloud/i],
  ["FastAPI", /fast\s?api/i],
  ["SQL", /\bsql\b|mysql|postgres(?:ql)?|sqlite|关系型数据库|窗口函数/i],
  ["Redis", /redis|缓存/i],
  ["Docker", /docker|容器化/i],
  ["Kubernetes", /kubernetes|\bk8s\b/i],
  ["Linux", /linux/i],
  ["Git", /\bgit\b|版本控制/i],
  ["Agent 编排", /\bagents?\b|multi[- ]?agent|智能体|agent\s*工作流/i],
  ["工具调用", /function[ _-]?calling|tool[ _-]?(?:call(?:ing)?|use)|工具调用/i],
  ["LLM 应用", /\bllms?\b|大语言模型|大模型/i],
  ["Prompt 工程", /prompt|提示词|提示工程/i],
  ["RAG", /\brag\b|检索增强/i],
  ["向量检索", /embedding|向量(?:数据库|检索)|milvus|faiss|qdrant|pgvector/i],
  ["LangGraph", /langgraph/i],
  ["LangChain", /langchain/i],
  ["MCP", /\bmcp\b|model context protocol/i],
  ["模型评测", /评测|模型评估|evaluation|\bevals?\b/i],
  ["PyTorch", /pytorch/i],
  ["模型微调", /微调|\blora\b|fine[- ]?tun|sft/i],
  ["数据结构与算法", /数据结构|算法设计|算法基础|leetcode/i],
  ["异步编程", /异步|asyncio|高并发/i],
  ["API 开发", /restful|rest\s*api|接口开发|http\s*api|grpc/i],
  ["自动化测试", /单元测试|自动化测试|pytest|selenium|playwright|接口测试|测试用例/i],
  ["需求调研与分析", /用户调研|需求分析|用户访谈|痛点分析/i],
  ["PRD 与原型设计", /\bprd\b|原型设计|figma|axure|需求文档/i],
  ["竞品拆解", /竞品分析|竞品调研|市场调研/i],
  ["A/B 实验分析", /a\/b\s*test|ab\s*实验|实验设计|显著性/i],
  ["指标体系搭建", /指标体系|数据口径|漏斗分析|异动分析|商业分析/i],
  ["数据可视化", /tableau|power\s*bi|bi\s*报表|数据看板|可视化/i],
  ["活动与内容策划", /活动策划|内容运营|选题策划|社群运营|用户增长|拉新留存/i],
  ["转化漏斗复盘", /转化率|留存率|数据复盘|roi\b|增长复盘/i],
];

const languages = ["Python", "Java", "Go", "C++", "TypeScript", "JavaScript", "Node.js"];
export const skillNames = [...new Set([...catalog.map((r) => r[0]), ...ROLE_FAMILIES.flatMap((r) => r.coreSkills)])];

export function inferDirection(text = "") {
  const raw = text.toLowerCase();
  if (/agent|智能体|rag|大模型应用|llm\s*应用/.test(raw)) return "AI 应用与 Agent 开发";
  if (/算法|微调|pytorch|搜广推|cv\b|nlp\b|深度学习/.test(raw)) return "算法工程";
  if (/前端|react|vue|小程序|h5\b|typescript/.test(raw)) return "前端开发";
  if (/测试|测开|qa\b|用例/.test(raw)) return "测试与测开";
  if (/数据分析|商业分析|bi\b|数分|指标口径/.test(raw)) return "数据分析与商业分析";
  if (/产品经理|产品实习|\bpm\b|prd|原型/.test(raw)) return "产品经理";
  if (/运营|增长|新媒体|社群|内容策划/.test(raw)) return "互联网运营";
  if (/后端|服务端|java|golang|\bgo\b|c\+\+|微服务/.test(raw)) return "后端开发";
  return "后端开发";
}

export function tagJD(raw) {
  const rawClean = (raw || "").replace(/https?:\/\/[^\s，。；）】]+/g, "");
  const lines = rawClean
    .split(/[\n。；;]/)
    .map((l) => l.trim())
    .filter(Boolean);
  const clauses = rawClean
    .split(/[\n。；;，,]/)
    .map((l) => l.trim())
    .filter(Boolean);
  const tags = [];
  for (const [name, r] of catalog) {
    const hits = lines.filter((l) => r.test(l));
    if (!hits.length) continue;
    const clauseHits = clauses.filter((c) => r.test(c));
    const optional = (clauseHits.length ? clauseHits : hits).every((l) =>
      /加分|优先|preferred|bonus|nice.to.have/i.test(l)
    );
    const group =
      languages.includes(name) &&
      hits.every(
        (l) =>
          /任一|其一|一种|一门|任选|one of/i.test(l) &&
          catalog.filter(([n, p]) => languages.includes(n) && p.test(l)).length > 1
      )
        ? "编程语言任选"
        : "";
    tags.push({ name, optional, group });
  }
  for (const l of lines) {
    const explicit = l.match(/^(?:技能(?:标签)?|技术栈|核心能力|skills)\s*[:：]\s*(.+)/i);
    if (explicit) {
      for (const v of names(explicit[1])) {
        if (v.length <= 55 && !catalog.some(([, r]) => r.test(v)) && !tags.find((t) => t.name === v)) {
          tags.push({ name: v, optional: false, group: "" });
        }
      }
    }
  }
  return tags;
}

function field(raw, keys) {
  return (
    raw
      .match(new RegExp("(?:^|[\\n；;|｜，,])\\s*(?:" + keys + ")\\s*[:：]\\s*([^\\n；;|｜，,]+)", "i"))?.[1]
      ?.trim()
      .slice(0, 180) || ""
  );
}

export function checkHardGates(jdText = "", profile = {}) {
  const warnings = [];
  const cohorts = [...jdText.matchAll(/(20\d{2})\s*届/g)].map((m) => Number(m[1]));
  if (cohorts.length > 0 && profile.year && !cohorts.includes(Number(profile.year))) {
    warnings.push(`JD 标注面向 ${[...new Set(cohorts)].join("/")} 届，与你的 ${profile.year} 届可能不符`);
  }
  const daysMatch = jdText.match(/每周(?:出勤|到岗|实习|至少)?\s*([3-6])\s*天/);
  if (daysMatch && profile.daysPerWeek && Number(daysMatch[1]) > Number(profile.daysPerWeek)) {
    warnings.push(`要求每周 ${daysMatch[1]} 天，高于你当前设置的每周 ${profile.daysPerWeek} 天`);
  }
  const monthsMatch = jdText.match(/(?:连续)?实习(?:至少|不少于)?\s*([2-9]|1[0-2])\s*个?月/);
  if (monthsMatch && profile.monthsAvailable && Number(monthsMatch[1]) > Number(profile.monthsAvailable)) {
    warnings.push(`要求实习 ${monthsMatch[1]} 个月以上，高于你当前设置的 ${profile.monthsAvailable} 个月`);
  }
  return warnings.join("；");
}

export function parseJD(raw, profile) {
  const text = (raw || "").trim();
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const top = lines[0] || "";
  const role = (s) => /实习|工程师|经理|运营|分析|策划|顾问|专员|intern\b/i.test(s);
  const pair = top.match(/^(.{2,40}?)\s*(?:[|｜·]|\s[-—–]\s)\s*(.{2,90})$/);
  const simple = top.match(/^([\u4e00-\u9fa5A-Za-z0-9·]{2,30}?)\s+(.*(?:实习.*|intern))$/i);
  const heading = lines.slice(0, 5).find((l) => l.length <= 75 && role(l) && !/[：:。]/.test(l)) || "";
  const company =
    field(text, "公司(?:名称)?|企业(?:名称)?|招聘单位|company") ||
    (pair ? (role(pair[1]) ? pair[2] : pair[1]) : simple?.[1]) ||
    (heading && lines.indexOf(heading) === 1 && top.length < 30 && !/[：:。]/.test(top) ? top : "");
  const title =
    field(text, "岗位(?:名称)?|职位(?:名称)?|招聘岗位|job title|position|title") ||
    (pair ? (role(pair[1]) ? pair[1] : pair[2]) : simple?.[2]) ||
    heading;
  const url = cleanUrl((text.match(/https?:\/\/[^\s<>【】（）()，。；]+/i)?.[0] || "").replace(/[.,;]+$/, ""));
  const requirements =
    text.match(/(?:任职要求|岗位要求|职位要求|招聘要求|qualifications|requirements)\s*[:：]?\s*([\s\S]+)/i)?.[1]?.trim() ||
    lines
      .filter(
        (l) =>
          !/^\s*(?:公司|企业|岗位|职位|链接|工作地点|投递链接|company|url)\s*[:：]/i.test(l) &&
          l !== heading &&
          !l.startsWith("http")
      )
      .join("\n") ||
    text;
  const date = text.match(/(?:截止(?:日期|时间)?|deadline)\s*[:：]?\s*(20\d\d)[.年/-](\d{1,2})[.月/-](\d{1,2})/i);
  const hardGate = profile ? checkHardGates(text, profile) : "";
  return {
    company: company || "",
    title: title || "",
    location: field(text, "城市|工作地点|地点|location"),
    url,
    direction: inferDirection(`${title} ${text}`),
    requirements,
    tags: tagJD(text),
    deadline: date ? [date[1], date[2].padStart(2, "0"), date[3].padStart(2, "0")].join("-") : "",
    hardGate,
  };
}

const weight = (t) => (t.optional ? 0.55 : 1);
function groups(j) {
  const map = new Map();
  for (const t of j.tags || []) {
    const k = t.group || t.name;
    map.set(k, [...(map.get(k) || []), t]);
  }
  return [...map.values()];
}

export function score(j, s) {
  const g = groups(j);
  if (!g.length) return null;
  const expSkills = new Set(
    [...(s.experiences || []), ...(s.projects || [])].flatMap((item) => item.skills || []).map((x) => x.toLowerCase())
  );
  let sum = 0;
  let den = 0;
  for (const group of g) {
    const w = Math.max(...group.map(weight));
    den += w;
    const best = Math.max(
      ...group.map((t) => {
        const lv = level(s, t.name) / 2;
        const hasExp = expSkills.has(t.name.toLowerCase()) ? 0.85 : 0;
        return Math.max(lv, hasExp);
      })
    );
    sum += w * best;
  }
  return Math.round((sum / den) * 100);
}

export function gaps(j, s) {
  return groups(j)
    .map((group) => [...group].sort((a, b) => level(s, b.name) - level(s, a.name))[0])
    .filter((t) => level(s, t.name) < 2);
}

export function buildLocalAlignment(j, s) {
  if (j.alignment && (j.alignment.direct?.length || j.alignment.gaps?.length || j.alignment.toVerify?.length)) {
    return j.alignment;
  }
  const expSkills = new Set(
    [...(s.experiences || []), ...(s.projects || [])].flatMap((item) => item.skills || []).map((x) => x.toLowerCase())
  );
  const direct = [];
  const transferable = [];
  const gapsList = [];
  for (const t of j.tags || []) {
    const lv = level(s, t.name);
    if (lv >= 2 || expSkills.has(t.name.toLowerCase())) {
      direct.push(`${t.name}（已有项目/经历或熟练度支撑）`);
    } else if (lv === 1) {
      transferable.push(`${t.name}（有基础，需补充具体项目产物证据）`);
    } else {
      gapsList.push(`${t.name}${t.optional ? "（加分项）" : "（核心要求）"}`);
    }
  }
  return {
    direct,
    transferable,
    toVerify: [],
    gaps: gapsList,
    verifyQuestions: [],
  };
}

export function stats(s) {
  const map = new Map();
  for (const j of active(s)) {
    const needed = new Set(gaps(j, s).map((t) => t.name));
    for (const t of j.tags || []) {
      const x = map.get(t.name) || { name: t.name, count: 0, priority: 0, core: 0, companies: [] };
      x.count++;
      if (!t.optional) x.core++;
      if (needed.has(t.name)) x.priority += weight(t) * (1 - level(s, t.name) / 2);
      if (!x.companies.includes(j.company)) x.companies.push(j.company);
      map.set(t.name, x);
    }
  }
  return [...map.values()].sort(
    (a, b) => b.count - a.count || b.core - a.core || a.name.localeCompare(b.name)
  );
}

export function priorities(s) {
  return stats(s)
    .filter((t) => t.priority > 0)
    .sort((a, b) => b.priority - a.priority || b.count - a.count);
}

export const sessions = ["知识学习", "动手实践", "验证复盘"];
const instructions = [
  "梳理核心概念与岗位考察边界，用自己的话讲清输入、输出与适用取舍。",
  "围绕现有项目或最小可复现实验动手实现，保留代码/文档产物与验证记录。",
  "核验正常与异常边界场景，提炼一段能写进经历库并经得起追问的证据。",
];

export function plan(s, week, today, force = false) {
  const days = new Set();
  for (let i = 0; i < 7; i++) {
    const d = dayPlus(monday(week), i);
    if (d >= today && d >= s.profile.start) days.add(d);
  }
  if (force) {
    for (const t of s.tasks) if (t.date >= today) days.add(t.date);
  }
  let targets = priorities(s).slice(0, 6).map((x) => x.name);
  if (!targets.length) {
    targets = active(s).length ? stats(s).slice(0, 4).map((x) => x.name) : [];
  }
  if (!targets.length) return;

  for (const d of days) {
    const existed = s.tasks.filter((t) => t.date === d);
    if (existed.length && !force) continue;
    const locked = existed.filter((t) => t.pinned || t.hidden || !t.auto || t.status !== "待开始");
    const day = Math.max(0, Math.round((Date.parse(d) - Date.parse(s.profile.start)) / 86400000));
    const sk = targets[day % targets.length];
    const titles = [
      `梳理 ${sk} 的核心原理与岗位考点`,
      `结合现有项目实践 ${sk} 并保留可验证产物`,
      `复盘 ${sk} 的边界问题与面试追问话术`,
    ];
    let time = Math.max(0, s.profile.minutes - locked.filter((t) => !t.hidden).reduce((a, t) => a + t.minutes, 0));
    const mid = Math.max(30, s.profile.minutes - 90);
    const chunks = [45, mid, 45];
    const slots = [0, 1, 2].filter((k) => !locked.some((t) => t.id === "auto-" + d + "-" + k));
    let total = slots.reduce((a, k) => a + chunks[k], 0);
    const newRows = [];
    for (const k of slots) {
      if (total <= 0) break;
      const m = Math.min(time, Math.round(((time * chunks[k]) / total) / 5) * 5);
      total -= chunks[k];
      time -= m;
      if (m < 10) continue;
      newRows.push({
        id: "auto-" + d + "-" + k,
        date: d,
        title: titles[k],
        skill: sk,
        minutes: m,
        type: sessions[k],
        detail: instructions[k],
        auto: true,
        pinned: false,
        hidden: false,
        status: "待开始",
        sourceId: "",
      });
    }
    s.tasks = s.tasks.filter((t) => t.date !== d).concat(locked, newRows);
  }
}

export function replan(s, today) {
  plan(s, today, today, true);
  plan(s, dayPlus(monday(today), 7), today);
}

export function saveJob(s, j, old, today) {
  if (j) s.jobs = replace(s.jobs, j);
  else if (old) s.jobs = s.jobs.filter((v) => v.id !== old.id);
  replan(s, today);
}

export function stageJob(s, id, stage, today) {
  const j = s.jobs.find((x) => x.id === id);
  if (!j || j.stage === stage) return;
  const prev = j.stage;
  j.stage = stage;
  j.updated = new Date().toISOString();
  j.history.push({ at: j.updated, stage });
  if ([prev, stage].includes("已结束")) replan(s, today);
}

const emptyAlignment = () => ({
  direct: [],
  transferable: [],
  toVerify: [],
  gaps: [],
  verifyQuestions: [],
});

export function normalizeProfile(p = {}, today = todayKey()) {
  return {
    id: "me",
    name: p.name ?? "",
    contact: p.contact ?? "",
    school: p.school ?? "",
    major: p.major ?? "计算机科学与技术",
    degree: p.degree ?? "本科",
    year: Number.isInteger(p.year) ? p.year : 2028,
    targetDirections:
      Array.isArray(p.targetDirections) && p.targetDirections.length
        ? p.targetDirections
        : ["AI 应用与 Agent 开发", "后端开发"],
    targetCities: p.targetCities ?? "北京 / 上海 / 杭州 / 深圳",
    daysPerWeek: Number.isInteger(p.daysPerWeek) ? p.daysPerWeek : 4,
    monthsAvailable: Number.isInteger(p.monthsAvailable) ? p.monthsAvailable : 3,
    start: p.start || today,
    minutes: Number.isInteger(p.minutes) && p.minutes >= 30 && p.minutes <= 480 ? p.minutes : 180,
    levels: p.levels && typeof p.levels === "object" ? p.levels : { Python: 1, Java: 1, SQL: 1 },
    preferences: p.preferences ?? "",
  };
}

export function normalizeJob(j, profile, today = todayKey()) {
  const legacyDir = j.direction === "AI 应用开发" || j.direction === "Agent 开发" ? "AI 应用与 Agent 开发" : j.direction;
  return {
    id: j.id || uid(),
    company: j.company || "未知公司",
    title: j.title || "实习岗位",
    location: j.location || "",
    direction: legacyDir || inferDirection(`${j.title || ""} ${j.jd || ""}`),
    url: j.url || "",
    source: j.source || "个人录入",
    jd: j.jd || j.requirements || "岗位描述",
    requirements: j.requirements || j.jd || "",
    tags: Array.isArray(j.tags) ? j.tags : tagJD(j.jd || ""),
    stage: stages.includes(j.stage) ? j.stage : stages[0],
    added: j.added || today,
    updated: j.updated || `${today}T00:00:00+08:00`,
    history: Array.isArray(j.history) ? j.history : [],
    include: typeof j.include === "boolean" ? j.include : true,
    deadline: j.deadline || "",
    verdict: verdicts.includes(j.verdict) ? j.verdict : "",
    verdictSummary: j.verdictSummary || "",
    hardGate: j.hardGate ?? checkHardGates(`${j.jd || ""}\n${j.requirements || ""}`, profile),
    alignment: {
      ...emptyAlignment(),
      ...(j.alignment || {}),
    },
  };
}

export function normalizeProject(p, today = todayKey()) {
  return {
    id: p.id || uid(),
    title: p.title || "未命名项目",
    summary: p.summary || "",
    result: p.result || "",
    skills: Array.isArray(p.skills) ? p.skills : [],
    status: projectStages.includes(p.status) ? p.status : "进行中",
    url: p.url || "",
    demo: p.demo || "",
    updated: p.updated || today,
    idea: p.idea || "",
    repoSnapshot: p.repoSnapshot || null,
    patches: Array.isArray(p.patches) ? p.patches : [],
  };
}

export function normalizeTask(t, today = todayKey()) {
  return {
    id: t.id || uid(),
    date: t.date || today,
    title: t.title || "学习任务",
    skill: t.skill || "",
    minutes: Number.isInteger(t.minutes) ? Math.min(480, Math.max(1, t.minutes)) : 60,
    type: t.type || "自定义",
    detail: t.detail || "",
    auto: Boolean(t.auto),
    pinned: Boolean(t.pinned),
    hidden: Boolean(t.hidden),
    status: taskStages.includes(t.status) ? t.status : "待开始",
    sourceId: t.sourceId || "",
  };
}

export function normalizeExperience(e, today = todayKey()) {
  return {
    id: e.id || uid(),
    kind: expKinds.includes(e.kind) ? e.kind : "项目经历",
    title: e.title || "未命名经历",
    role: e.role || "",
    period: e.period || "",
    context: e.context || "",
    actions: e.actions || "",
    challenges: e.challenges || "",
    results: e.results || "",
    reflection: e.reflection || "",
    skills: Array.isArray(e.skills) ? e.skills : [],
    followUps: Array.isArray(e.followUps) ? e.followUps : [],
    updated: e.updated || today,
  };
}

export function normalizeResume(r, today = todayKey()) {
  return {
    id: r.id || uid(),
    name: r.name || "通用简历",
    tier: ["general", "direction", "tailored"].includes(r.tier) ? r.tier : "general",
    targetDirection: r.targetDirection || "",
    targetJobId: r.targetJobId || "",
    theme: ["navy", "classic", "cobalt", "cinnabar", "pine", "paper"].includes(r.theme) ? r.theme : "navy",
    header: {
      name: r.header?.name || "",
      targetRole: r.header?.targetRole || "",
      contact: r.header?.contact || "",
      education: r.header?.education || "",
    },
    summary: r.summary || "",
    skillLines: Array.isArray(r.skillLines) ? r.skillLines : [],
    sections: Array.isArray(r.sections) ? r.sections : [],
    placeholders: Array.isArray(r.placeholders) ? r.placeholders : [],
    changelog: r.changelog || "",
    updated: r.updated || `${today}T00:00:00+08:00`,
  };
}

export function normalizeInterview(iv, today = todayKey()) {
  return {
    id: iv.id || uid(),
    mode: iv.mode === "review" ? "review" : "mock",
    company: iv.company || "",
    jobTitle: iv.jobTitle || "",
    jobId: iv.jobId || "",
    resumeId: iv.resumeId || "",
    round: ["业务一面", "业务二面", "主管终面", "HR 面"].includes(iv.round) ? iv.round : "业务一面",
    feedbackStyle: iv.feedbackStyle === "per_question" ? "per_question" : "end",
    targetCount: Number.isInteger(iv.targetCount) ? Math.min(8, Math.max(2, iv.targetCount)) : 5,
    status: iv.status === "completed" ? "completed" : "in_progress",
    coveragePlan: {
      hardSkills: iv.coveragePlan?.hardSkills || [],
      softSkills: iv.coveragePlan?.softSkills || [],
      focusExperience: iv.coveragePlan?.focusExperience || "",
    },
    messages: Array.isArray(iv.messages) ? iv.messages : [],
    rawTranscript: iv.rawTranscript || "",
    report: iv.report || null,
    updated: iv.updated || `${today}T00:00:00+08:00`,
  };
}

export function normalizeState(raw = {}, today = todayKey()) {
  const profile = normalizeProfile(raw.profile, today);
  return {
    profile,
    experiences: (raw.experiences || []).map((e) => normalizeExperience(e, today)),
    jobs: (raw.jobs || []).map((j) => normalizeJob(j, profile, today)),
    projects: (raw.projects || []).map((p) => normalizeProject(p, today)),
    tasks: (raw.tasks || []).map((t) => normalizeTask(t, today)),
    resumes: (raw.resumes || []).map((r) => normalizeResume(r, today)),
    interviews: (raw.interviews || []).map((iv) => normalizeInterview(iv, today)),
  };
}

export function initial(today = todayKey()) {
  const profile = normalizeProfile(
    {
      major: "计算机科学与技术",
      degree: "本科",
      year: 2028,
      targetDirections: ["AI 应用与 Agent 开发", "后端开发", "产品经理"],
      targetCities: "北京 / 上海 / 杭州",
      daysPerWeek: 4,
      monthsAvailable: 3,
      minutes: 180,
      levels: { Python: 1, Java: 1, SQL: 1, Git: 1 },
    },
    today
  );

  const refs = [
    [
      "byte",
      "字节跳动",
      "AI 应用开发实习生 · 财经业务",
      "北京 / 杭州",
      "AI 应用与 Agent 开发",
      "https://jobs.bytedance.com/campus/position/7634110168825006341/detail",
      "字节跳动校园招聘",
      "参与财经业务的 Agent 应用研发，调优 Prompt 和 RAG。\n岗位要求：计算机等相关专业本科及以上在读。Python、Go、C++ 至少掌握一种，有算法设计基础。\n有 AI 应用经验。了解 LLM、LangChain 与会话记忆优先。",
      "建议定制冲刺",
      "核心语言有基础，建议在现有项目上补充一条 RAG + 会话记忆评测闭环后定制简历投递。",
    ],
    [
      "horizon",
      "地平线",
      "AI Agent 开发实习生",
      "北京 / 南京",
      "AI 应用与 Agent 开发",
      "https://wecruit.hotjob.cn/SU64819a4f2f9d2433ba8b043a/pb/posDetail.html?postId=6ae98d182a94b3c602e21273&postType=intern",
      "地平线招聘官网",
      "开发 Agent 执行循环中的模块，涉及工具调用、上下文管理、状态恢复与模型评测。\n岗位要求：相关专业本科或硕士在读。Python、Go、TypeScript 至少掌握一门，有调试、异步编程和数据结构基础。编写单元测试并用运行轨迹分析失败原因。",
      "需先补齐短板",
      "高度看重工具调用容错、单元测试与轨迹评测，适合通过项目工坊给旧项目打补丁后再投。",
    ],
    [
      "deep",
      "深势科技",
      "后端与智能体研发实习生",
      "北京",
      "后端开发",
      "https://dptechnology.jobs.feishu.cn/index/position/7698946898052712754/detail",
      "深势科技招聘官网",
      "参与平台后端服务、工作流接口和数据模块研发。\n岗位要求：用 Python 与 FastAPI 或 Flask 开发后端，熟悉 SQL，能用 Git 协作，了解 Linux 和 Docker。\nReact、LangGraph、Redis 或消息队列经验优先。",
      "方向版可直接投",
      "后端技术栈与现有 Python / SQL / Git 基础契合，完善 FastAPI 接口与数据库设计描述即可投递。",
    ],
  ];

  const experiences = [
    normalizeExperience(
      {
        id: "exp-sample-campus",
        kind: "项目经历",
        title: "校园课程资料检索与问答助手（课程综合项目）",
        role: "核心开发（2 人小组，负责后端接口与检索逻辑）",
        period: "2026.09 - 2026.11",
        context: "针对学院课程复习资料分散在多份 PDF 与 Markdown 笔记中、关键词搜索难以定位具体章节痛点，搭建课程问答 Web 服务。",
        actions: "使用 Python + FastAPI 编写文档上传与问答 REST 接口，基于 SQLite 记录会话历史，使用正则按标题层级切分 Markdown 文档并接入大模型 API 生成带出处的回答。",
        challenges: "初期整篇塞入上下文导致超长且回答容易串章节；对比固定字数切分与按 Markdown 标题树切分后，采用标题切分并保留父级章节路径作为检索上下文。",
        results: "完成可本地演示的前后端服务与 GitHub 代码仓库，支持 3 门专业课笔记的多轮问答。[待补：补充 20~30 条测试题集下的检索命中率与平均接口耗时]",
        reflection: "尚未接入向量检索、工具调用与自动化回归评测脚本，可在「项目与技能工坊」针对目标 JD 进行增量升级。",
        skills: ["Python", "FastAPI", "SQL", "Git", "LLM 应用"],
        followUps: ["当时测试了多少份文档或问答样例？有没有记录切分策略调整前后的准确率变化？"],
      },
      today
    ),
  ];

  const projects = [
    normalizeProject(
      {
        id: "proj-sample-campus",
        title: "校园课程资料检索与问答助手",
        summary: "现有课程后端项目：基于 Python + FastAPI + SQLite 实现 Markdown 课程笔记分章节检索与多轮对话接口。可选定任意目标岗位 JD，在工坊中生成增量升级方案。",
        result: "已完成基础对话与章节引用接口，待结合目标岗位补充 Agent 工具调用或自动化评测模块。",
        skills: ["Python", "FastAPI", "SQL", "Git", "LLM 应用"],
        status: "进行中",
        url: "",
        demo: "",
      },
      today
    ),
  ];

  const s = {
    profile,
    experiences,
    jobs: refs.map(([id, company, title, location, direction, url, source, jd, verdict, verdictSummary]) =>
      normalizeJob(
        {
          id,
          company,
          title,
          location,
          direction,
          url,
          source,
          jd,
          requirements: jd.split("岗位要求：")[1] || jd,
          tags: tagJD(jd),
          stage: stages[0],
          added: today,
          updated: `${today}T00:00:00+08:00`,
          history: [],
          include: true,
          deadline: "",
          verdict,
          verdictSummary,
        },
        profile,
        today
      )
    ),
    projects,
    tasks: [],
    resumes: [],
    interviews: [],
  };

  replan(s, today);
  return s;
}

export const sections = ["profile", "experiences", "jobs", "projects", "tasks", "resumes", "interviews"];

export function records(s) {
  return sections.flatMap((section) =>
    (section === "profile" ? [s.profile] : s[section] || []).map((value) => ({
      section,
      id: value.id,
      value,
    }))
  );
}

export function diff(a, b) {
  const m = new Map(records(a).map((v) => [v.section + "/" + v.id, v]));
  const out = [];
  for (const v of records(b)) {
    const k = v.section + "/" + v.id;
    if (JSON.stringify(m.get(k)?.value) !== JSON.stringify(v.value)) out.push(v);
    m.delete(k);
  }
  for (const v of m.values()) out.push({ ...v, value: null });
  return out;
}
