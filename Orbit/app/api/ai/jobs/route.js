import { AIError, aiJsonResponse, callLLMJson, handleAIError, resolveAIConfig } from "../../../../lib/ai";
import { cleanUrl, inferDirection, verdicts } from "../../../../lib/domain";
import { getRolePlaybook, ROLE_FAMILIES, TRUTHFULNESS_RULES } from "../../../../lib/playbooks";
import { fetchPublicPageText, searchWebJobs } from "../../../../lib/search";

export const dynamic = "force-dynamic";

function summarizeCandidateContext(profile = {}, experiences = [], projects = []) {
  const skills = Object.entries(profile.levels || {})
    .filter(([, lv]) => lv > 0)
    .map(([k, lv]) => `${k}(${lv === 2 ? "可独立实践" : "有基础"})`)
    .join("、");

  const expSummary = (experiences || [])
    .slice(0, 8)
    .map(
      (e, idx) =>
        `[经历${idx + 1}] ${e.kind} | ${e.title} (${e.role || "成员"})：背景=${e.context || "无"}；动作=${e.actions || "无"}；结果=${e.results || "无"}；技能=${(e.skills || []).join("、")}`
    )
    .join("\n");

  const projSummary = (projects || [])
    .slice(0, 6)
    .map((p, idx) => `[项目${idx + 1}] ${p.title}：${p.summary || ""}；成果=${p.result || ""}；技能=${(p.skills || []).join("、")}`)
    .join("\n");

  return `
候选人画像：
- 学历专业：${profile.school ? profile.school + " · " : ""}${profile.major || "未填"}（${profile.degree || "本科"}，${profile.year || 2028} 届毕业）
- 意向方向：${(profile.targetDirections || []).join("、") || "未指定"}
- 意向城市：${profile.targetCities || "不限"}
- 出勤条件：每周可出勤 ${profile.daysPerWeek || 4} 天，可连续实习 ${profile.monthsAvailable || 3} 个月
- 附加偏好：${profile.preferences || "无"}
- 已有技能自评：${skills || "尚未标注"}

已确认真实经历库：
${expSummary || "（暂无录入经历）"}

已记录项目：
${projSummary || "（暂无录入项目）"}
`.trim();
}

function sanitizeJobOutput(item = {}, fallbackUrl = "") {
  const verdict = verdicts.includes(item.verdict) ? item.verdict : "建议定制冲刺";
  const tags = Array.isArray(item.tags)
    ? item.tags
        .filter((t) => t && typeof t.name === "string" && t.name.trim())
        .slice(0, 25)
        .map((t) => ({
          name: t.name.trim().slice(0, 60),
          optional: Boolean(t.optional),
          group: (t.group || "").toString().trim().slice(0, 60),
        }))
    : [];

  return {
    company: (item.company || "目标企业").toString().trim().slice(0, 120),
    title: (item.title || "实习岗位").toString().trim().slice(0, 120),
    location: (item.location || "").toString().trim().slice(0, 120),
    direction: (item.direction || inferDirection(`${item.title || ""} ${item.jd || ""}`)).toString().trim().slice(0, 80),
    url: cleanUrl(item.url || fallbackUrl),
    source: (item.source || (fallbackUrl ? "链接导入" : "AI 解析")).toString().trim().slice(0, 120),
    jd: (item.jd || item.requirements || "").toString().trim().slice(0, 30000),
    requirements: (item.requirements || item.jd || "").toString().trim().slice(0, 20000),
    deadline: /^\d{4}-\d{2}-\d{2}$/.test(item.deadline || "") ? item.deadline : "",
    tags,
    hardGate: (item.hardGate || "").toString().trim().slice(0, 600),
    verdict,
    verdictSummary: (item.verdictSummary || "").toString().trim().slice(0, 1200),
    alignment: {
      direct: Array.isArray(item.alignment?.direct) ? item.alignment.direct.map(String).slice(0, 12) : [],
      transferable: Array.isArray(item.alignment?.transferable) ? item.alignment.transferable.map(String).slice(0, 12) : [],
      toVerify: Array.isArray(item.alignment?.toVerify) ? item.alignment.toVerify.map(String).slice(0, 12) : [],
      gaps: Array.isArray(item.alignment?.gaps) ? item.alignment.gaps.map(String).slice(0, 12) : [],
      verifyQuestions: Array.isArray(item.alignment?.verifyQuestions)
        ? item.alignment.verifyQuestions.map(String).slice(0, 6)
        : [],
    },
  };
}

export async function POST(req) {
  try {
    const config = resolveAIConfig(req);
    const body = await req.json();
    const action = body?.action || "analyze";
    const candidateCtx = summarizeCandidateContext(body.profile, body.experiences, body.projects);
    const presetDirections = ROLE_FAMILIES.map((r) => r.name).join("、");

    if (action === "analyze") {
      let rawText = (body.jdText || "").toString().trim();
      let sourceUrl = cleanUrl(body.url || "");

      if (!rawText && sourceUrl) {
        const fetched = await fetchPublicPageText(sourceUrl);
        rawText = `${fetched.title ? `网页标题：${fetched.title}\n` : ""}${fetched.text}`;
      }
      if (!rawText) {
        throw new AIError("请提供招聘 JD 文本或可公开访问的岗位链接。", 400, "EMPTY_JD");
      }

      const roughDir = inferDirection(rawText);
      const playbook = getRolePlaybook(body.direction || roughDir);

      const result = await callLLMJson(config, {
        temperature: 0.2,
        maxTokens: 3200,
        messages: [
          {
            role: "system",
            content: `你是资深校招与实习求职导师（遵循 GetOffer 四分类 JD 诊断法），服务覆盖所有技术互联网岗位（${presetDirections}）及其他任意行业实习。
${TRUTHFULNESS_RULES}

当前参考岗位视角（若 JD 为其他行业岗位，请直接从 JD 日常核心交付物动态倒推硬技能与软技能）：
- 重点核查产物证据：${playbook.evidenceFocus}
- 避免的错误跳跃：${playbook.pitfall}

请将岗位 JD 与候选人画像/真实经历库逐项比对，严格输出 JSON 对象（不要输出任何 JSON 以外的说明）：
{
  "company": "公司名称",
  "title": "岗位名称",
  "location": "工作城市（未写则留空）",
  "direction": "优先归入 [${presetDirections}] 之一；若属于其他行业则填准确方向名（如 金融投研 / 游戏策划 / 品牌市场）",
  "deadline": "YYYY-MM-DD 或空字符串",
  "requirements": "提炼后的核心职责与任职要求摘要",
  "tags": [
    { "name": "具体硬技能或核心能力名（精炼，2~12字）", "optional": false, "group": "若是多语言/多工具任选其一则填 '编程语言任选' 或对应分组，否则留空" }
  ],
  "hardGate": "核对毕业届别、每周出勤天数、实习月数、学历专业、城市等硬门槛；无冲突则留空字符串，有冲突或待核实请直白写出",
  "verdict": "必须四选一：'方向版可直接投' | '建议定制冲刺' | '需先补齐短板' | '硬条件不符'",
  "verdictSummary": "1~2句直白结论：说明为什么给这个判断，以及当下最高优的一步动作（不给虚假录用率百分比）",
  "alignment": {
    "direct": ["有直接证据的要求（指明对应候选人哪段经历/技能）"],
    "transferable": ["有可迁移证据的要求（说明如何将现有课程/项目经历翻译过去）"],
    "toVerify": ["待核实的要求（材料没写清、需向候选人确认是否做过）"],
    "gaps": ["明确差距（当前确实缺失的核心技能或交付物证据）"],
    "verifyQuestions": ["把待核实项合并为 2~5 个简短具体的小问题，问清是否做过及具体动作"]
  }
}`,
          },
          {
            role: "user",
            content: `${candidateCtx}\n\n待分析的岗位来源链接：${sourceUrl || "未提供"}\n岗位原文：\n${rawText.slice(0, 18000)}`,
          },
        ],
      });

      const job = sanitizeJobOutput({ ...result, jd: result?.jd || rawText }, sourceUrl);
      return aiJsonResponse({ job });
    }

    if (action === "batch_screen") {
      const rawBatch = (body.rawBatchText || "").toString().trim();
      if (!rawBatch) {
        throw new AIError("请粘贴至少一条岗位招聘文本。", 400, "EMPTY_BATCH");
      }

      const result = await callLLMJson(config, {
        temperature: 0.2,
        maxTokens: 4096,
        messages: [
          {
            role: "system",
            content: `你是校招实习岗位批量初筛 Agent。用户从微信群、牛客、小红书或招聘页一次性粘贴了 1~8 条混杂的实习招聘信息。
${TRUTHFULNESS_RULES}

请将其拆分为独立的岗位列表，结合候选人画像逐一核查硬性条件（届别、每周出勤天数、实习时长、城市、专业）与经历匹配情况，严格输出如下 JSON 对象：
{
  "summary": "本次初筛总体建议（1~2句话，指出哪几个最值得优先投递）",
  "jobs": [
    {
      "company": "公司名称",
      "title": "岗位名称",
      "location": "城市",
      "direction": "优先归入 [${presetDirections}] 或准确行业岗位名",
      "url": "原文中附带的合法 http/https 链接，无则空字符串",
      "source": "批量快筛",
      "jd": "该岗位的完整招聘描述原文",
      "requirements": "核心要求提炼",
      "deadline": "YYYY-MM-DD 或空字符串",
      "tags": [{ "name": "核心技能标签", "optional": false, "group": "" }],
      "hardGate": "硬门槛冲突提醒，无冲突留空",
      "verdict": "四选一：'方向版可直接投' | '建议定制冲刺' | '需先补齐短板' | '硬条件不符'",
      "verdictSummary": "一句话直白筛选理由与行动建议",
      "alignment": {
        "direct": ["直接证据"],
        "transferable": ["可迁移证据"],
        "toVerify": ["待核实"],
        "gaps": ["明确差距"],
        "verifyQuestions": []
      }
    }
  ]
}`,
          },
          {
            role: "user",
            content: `${candidateCtx}\n\n用户批量粘贴的招聘文本：\n${rawBatch.slice(0, 22000)}`,
          },
        ],
      });

      const jobs = (result?.jobs || []).map((j) => sanitizeJobOutput(j));
      return aiJsonResponse({
        summary: (result?.summary || `已为你识别并初筛 ${jobs.length} 个实习岗位。`).toString(),
        jobs,
      });
    }

    if (action === "discover") {
      const userQuery = (body.query || "").toString().trim();
      const dirs = (body.profile?.targetDirections || []).slice(0, 2).join(" ");
      const cities = (body.profile?.targetCities || "").replace(/[/、，,]/g, " ").trim();
      const cohort = body.profile?.year ? `${body.profile.year}届` : "";
      const builtQuery =
        userQuery ||
        `${cohort} ${dirs || "互联网 技术"} 日常实习 暑期实习 招聘 岗位要求 ${cities}`.replace(/\s+/g, " ").trim();

      const searchResults = await searchWebJobs(config, builtQuery, { count: 10 });
      if (!searchResults.length) {
        return aiJsonResponse({
          query: builtQuery,
          summary: "未检索到匹配的公开实习页面，建议尝试调整关键词（如具体岗位名+城市+实习），或直接粘贴招聘链接/文本进行初筛。",
          jobs: [],
        });
      }

      const formattedHits = searchResults
        .map((r, i) => `[结果${i + 1}] 标题：${r.title}\n链接：${r.url}\n摘要：${r.snippet}`)
        .join("\n\n");

      const result = await callLLMJson(config, {
        temperature: 0.25,
        maxTokens: 4096,
        messages: [
          {
            role: "system",
            content: `你是实习岗位检索与筛选 Agent。请从联网搜索返回的公开网页摘要中，过滤掉广告、经验水帖或明显无关页面，提取出真实具体的实习招聘岗位，并与候选人画像比对打标。
注意：只提取搜索摘要中明确提及的公司、岗位与要求，摘要未提及的细节不要编造，并在 requirements 中注明“来自公开搜索摘要，投递前请点开原链接核对完整 JD”。

严格输出如下 JSON 对象：
{
  "summary": "检索与筛选结论（1~2句话）",
  "jobs": [
    {
      "company": "公司名称",
      "title": "实习岗位名称",
      "location": "工作城市（未知留空）",
      "direction": "归入 [${presetDirections}] 或准确行业方向名",
      "url": "对应搜索结果的真实 URL",
      "source": "联网公开检索",
      "jd": "从搜索摘要整理的岗位职责与要求说明",
      "requirements": "核心要求与提示",
      "deadline": "",
      "tags": [{ "name": "识别到的核心技能要求", "optional": false, "group": "" }],
      "hardGate": "届别/出勤/城市冲突提示，无冲突留空",
      "verdict": "四选一：'方向版可直接投' | '建议定制冲刺' | '需先补齐短板' | '硬条件不符'",
      "verdictSummary": "为什么推荐该岗位及需要补哪块短板",
      "alignment": {
        "direct": ["已有匹配点"],
        "transferable": ["可迁移点"],
        "toVerify": [],
        "gaps": ["待补齐要求"],
        "verifyQuestions": []
      }
    }
  ]
}`,
          },
          {
            role: "user",
            content: `${candidateCtx}\n\n用户检索诉求：${builtQuery}\n\n联网检索结果：\n${formattedHits}`,
          },
        ],
      });

      const jobs = (result?.jobs || []).map((j) => sanitizeJobOutput(j));
      return aiJsonResponse({
        query: builtQuery,
        summary: (result?.summary || `从公开网页中筛选出 ${jobs.length} 个相关实习岗位。`).toString(),
        jobs,
      });
    }

    throw new AIError(`未知的操作类型：${action}`, 400, "UNKNOWN_ACTION");
  } catch (err) {
    return handleAIError(err);
  }
}
