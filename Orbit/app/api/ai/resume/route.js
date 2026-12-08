import { AIError, aiJsonResponse, callLLMJson, handleAIError, resolveAIConfig } from "../../../../lib/ai";
import { expKinds, todayKey, uid } from "../../../../lib/domain";
import { getRolePlaybook, TRUTHFULNESS_RULES } from "../../../../lib/playbooks";

export const dynamic = "force-dynamic";

export async function POST(req) {
  try {
    const config = resolveAIConfig(req);
    const body = await req.json();
    const action = body?.action || "tailor";
    const today = todayKey();

    if (action === "intake") {
      const rawText = (body.rawResumeText || "").toString().trim();
      if (rawText.length < 20) {
        throw new AIError("简历文本内容过短，请上传有效的 PDF / Word / Markdown 简历或直接粘贴简历正文。", 400, "EMPTY_RESUME");
      }

      const result = await callLLMJson(config, {
        temperature: 0.15,
        maxTokens: 4096,
        messages: [
          {
            role: "system",
            content: `你是 GetOffer 校招经历库建档助手。请从用户上传的原始简历文本中提取个人基本信息、真实技能熟练度与每一段具体经历，将其拆解进「5 段式真实经历库」。
${TRUTHFULNESS_RULES}

注意：
1. 原简历中没写出的“卡点与取舍（challenges）”或“复盘（reflection）”保留为空字符串，绝对不要自行脑补编造！
2. 针对每段偏薄或缺少个人动作/量化结果的经历，在 followUps 中给出 2~3 个像学长学姐一样自然具体的追问小问题（例如：“这个模块是你独立写的还是小组分工？大约处理了多少条数据或多少用户？”），帮用户后续补厚。

严格输出 JSON 对象：
{
  "profilePatch": {
    "name": "姓名（未写留空）",
    "contact": "电话 / 邮箱 / GitHub 等联系方式合并一行",
    "school": "学校名称",
    "major": "专业名称",
    "degree": "本科 / 硕士 / 博士",
    "year": 2028,
    "detectedSkills": [
      { "name": "技能名", "level": 1 }
    ]
  },
  "experiences": [
    {
      "kind": "四选一：'项目经历' | '实习经历' | '科研竞赛' | '校园经历'",
      "title": "项目名称 或 公司/组织名称",
      "role": "担任岗位或角色",
      "period": "起止时间（如 2026.06 - 2026.09）",
      "context": "1. 背景与目标（原简历提及的背景，无则留空）",
      "actions": "2. 本人具体动作、方法与工具",
      "challenges": "3. 问题与取舍判断（原文提及才填，未提留空）",
      "results": "4. 结果与可验证产物（原文提及才填，缺关键指标可附注 [待补：...]）",
      "reflection": "",
      "skills": ["关联技能标签"],
      "followUps": ["帮用户把这段经历挖透的 1~3 个具体小问题"]
    }
  ],
  "intakeSummary": "一句话诊断当前简历底稿的优势与最需要补强的 1~2 处地方"
}`,
          },
          {
            role: "user",
            content: `候选人原始简历文本：\n${rawText.slice(0, 22000)}`,
          },
        ],
      });

      const experiences = (result?.experiences || []).slice(0, 15).map((e) => ({
        id: uid(),
        kind: expKinds.includes(e?.kind) ? e.kind : "项目经历",
        title: (e?.title || "未命名经历").toString().trim().slice(0, 180),
        role: (e?.role || "").toString().trim().slice(0, 140),
        period: (e?.period || "").toString().trim().slice(0, 100),
        context: (e?.context || "").toString().trim().slice(0, 4000),
        actions: (e?.actions || "").toString().trim().slice(0, 6000),
        challenges: (e?.challenges || "").toString().trim().slice(0, 4000),
        results: (e?.results || "").toString().trim().slice(0, 4000),
        reflection: (e?.reflection || "").toString().trim().slice(0, 3000),
        skills: Array.isArray(e?.skills) ? e.skills.map((s) => String(s).trim()).filter(Boolean).slice(0, 15) : [],
        followUps: Array.isArray(e?.followUps) ? e.followUps.map((q) => String(q).trim()).filter(Boolean).slice(0, 5) : [],
        updated: today,
      }));

      return aiJsonResponse({
        profilePatch: result?.profilePatch || {},
        experiences,
        intakeSummary: (result?.intakeSummary || `已从简历中提取 ${experiences.length} 段真实经历。`).toString(),
      });
    }

    if (action === "tailor") {
      const tier = ["general", "direction", "tailored"].includes(body.tier) ? body.tier : "general";
      const profile = body.profile || {};
      const experiences = body.experiences || [];
      const projects = body.projects || [];
      const targetJob = body.targetJob || null;
      const directionJobs = Array.isArray(body.directionJobs) ? body.directionJobs : [];
      const targetDirection =
        body.targetDirection || targetJob?.direction || profile.targetDirections?.[0] || "通用实习岗位";
      const playbook = getRolePlaybook(targetDirection);

      if (!experiences.length && !projects.length) {
        throw new AIError("经历库与项目列表均为空，请先上传现有简历、或在「总览/工坊」中录入至少一段项目或校园经历。", 400, "NO_EXPERIENCES");
      }

      const tierInstruction =
        tier === "tailored" && targetJob
          ? `当前生成【单公司岗位定制版简历】，目标岗位为：${targetJob.company} · ${targetJob.title}（方向：${targetJob.direction}）。\n岗位核心要求：\n${(targetJob.jd || targetJob.requirements || "").slice(0, 6000)}`
          : tier === "direction"
          ? `当前生成【同方向海投版简历】，目标方向为：${targetDirection}。\n同方向代表性岗位要求汇总：\n${
              directionJobs
                .slice(0, 3)
                .map((j) => `- ${j.company} ${j.title}：${(j.requirements || j.jd || "").slice(0, 1500)}`)
                .join("\n") || `按 ${playbook.name} 校招实习通用核心要求定制`
            }`
          : `当前生成【通用基础版简历】，面向候选人主攻方向（${(profile.targetDirections || [targetDirection]).join(" / ")}），突出最扎实、证据最完整的个人经历。`;

      const expDump = experiences
        .map(
          (e, i) =>
            `[经历${i + 1}] (${e.kind}) ${e.title} | 角色:${e.role} | 时间:${e.period}\n  背景:${e.context}\n  动作:${e.actions}\n  卡点与判断:${e.challenges}\n  结果:${e.results}\n  标签:${(e.skills || []).join("、")}`
        )
        .join("\n\n");

      const projDump = projects
        .map(
          (p, i) =>
            `[项目${i + 1}] ${p.title} (${p.status}) | 技术:${(p.skills || []).join("、")}\n  概述:${p.summary}\n  已交付成果:${p.result}`
        )
        .join("\n\n");

      const skillsDump = Object.entries(profile.levels || {})
        .filter(([, lv]) => lv > 0)
        .map(([k, lv]) => `${k}(${lv === 2 ? "可独立实践" : "熟悉基础"})`)
        .join("、");

      const result = await callLLMJson(config, {
        temperature: 0.25,
        maxTokens: 4096,
        messages: [
          {
            role: "system",
            content: `你是 GetOffer 校招简历主笔导师，擅长把学生的真实经历写成一页充实、专业、经得起面试官往下追问两层的校招实习简历。
${TRUTHFULNESS_RULES}

岗位证据准则（${playbook.name}）：
- 优先呈现：${playbook.evidenceFocus}
- 严禁踩坑：${playbook.pitfall}

写作规范：
1. 每条经历的要点（3~4 条 Bullet）遵循“场景/目标 + 本人具体动作与方法/技术选型 + 可验证结果”。直接证据排最前，压缩与目标方向无关的琐碎内容。
2. 事实偏薄或缺少量化结果的地方，保留已有真实动作，并在句末嵌入醒目的 [待补：具体需核实或实测补充的数据/事实]，同时把所有待补项汇总进 placeholders 数组，方便用户填空补齐！
3. 严禁虚构经历、时间、奖项或性能百分比。

严格输出如下 JSON 对象：
{
  "name": "本版简历名称（如：字节跳动-AI应用实习定制版 / 后端开发-海投方向版 / 通用基础版）",
  "header": {
    "name": "候选人姓名（未知填 '你的姓名'）",
    "targetRole": "求职意向（如：AI 应用开发实习生 | 每周可出勤4天 · 连续3个月）",
    "contact": "联系方式行（电话 | 邮箱 | GitHub | 意向城市）",
    "education": "教育背景行（学校 · 专业 · 学历 · 预计毕业年份）"
  },
  "summary": "可选的 1~2 句个人核心优势提炼（纯干货不写空泛套话，也可留空字符串）",
  "skillLines": [
    { "category": "技能分类名（如 编程语言 / 后端与框架 / 数据与工具）", "items": "如实反映熟练度的技能描述，不滥用精通" }
  ],
  "sections": [
    {
      "title": "模块标题（如 实习经历 / 项目经历 / 科研与竞赛 / 校园经历）",
      "entries": [
        {
          "heading": "项目或公司/组织名称",
          "subheading": "担任角色或技术栈概览",
          "period": "起止时间",
          "bullets": [
            "强动词开头的 STAR 要点 1（含必要时的 [待补：...] 标记）",
            "强动词开头的 STAR 要点 2"
          ]
        }
      ]
    }
  ],
  "placeholders": [
    "[待补：列出本版简历中所有需要用户补充确认的具体事实或实验指标]"
  ],
  "changelog": "分点说明：1. 本次挑选与前置了哪些经历；2. 针对目标岗位转换了哪些专业表达；3. 压缩或删减了什么；4. 投递前建议优先填补哪处空位。"
}`,
          },
          {
            role: "user",
            content: `${tierInstruction}

【候选人档案】
- 姓名：${profile.name || "未填"} | 联系方式：${profile.contact || "未填"}
- 教育：${profile.school || "未填学校"} · ${profile.major || "未填专业"} · ${profile.degree || "本科"} · ${profile.year || 2028} 届
- 出勤：每周 ${profile.daysPerWeek || 4} 天，可实习 ${profile.monthsAvailable || 3} 个月 | 城市：${profile.targetCities || "不限"}
- 技能档案：${skillsDump || "见经历明细"}

【真实经历库】
${expDump || "（无）"}

【项目工坊记录】
${projDump || "（无）"}
${body.userNotes ? `\n【用户本次定制附加要求】：${body.userNotes}` : ""}`,
          },
        ],
      });

      const sections = Array.isArray(result?.sections)
        ? result.sections.slice(0, 6).map((sec) => ({
            id: uid(),
            title: (sec?.title || "项目经历").toString().trim().slice(0, 80),
            entries: Array.isArray(sec?.entries)
              ? sec.entries.slice(0, 10).map((ent) => ({
                  id: uid(),
                  heading: (ent?.heading || "经历条目").toString().trim().slice(0, 180),
                  subheading: (ent?.subheading || "").toString().trim().slice(0, 180),
                  period: (ent?.period || "").toString().trim().slice(0, 80),
                  bullets: Array.isArray(ent?.bullets)
                    ? ent.bullets.map((b) => String(b).trim()).filter(Boolean).slice(0, 8)
                    : [],
                }))
              : [],
          }))
        : [];

      const resume = {
        id: body.existingId || uid(),
        name: (
          result?.name ||
          (tier === "tailored" && targetJob
            ? `${targetJob.company} · ${targetJob.title} 定制版`
            : tier === "direction"
            ? `${targetDirection} · 海投方向版`
            : "通用基础简历")
        )
          .toString()
          .trim()
          .slice(0, 180),
        tier,
        targetDirection,
        targetJobId: targetJob?.id || "",
        theme: body.theme || "navy",
        header: {
          name: (result?.header?.name || profile.name || "你的姓名").toString().trim().slice(0, 100),
          targetRole: (result?.header?.targetRole || `${targetDirection}实习生`).toString().trim().slice(0, 160),
          contact: (result?.header?.contact || profile.contact || "电话 / 邮箱 / GitHub").toString().trim().slice(0, 300),
          education: (
            result?.header?.education ||
            `${profile.school || "所在院校"} · ${profile.major || "专业"} · ${profile.degree || "本科"}（${profile.year || 2028} 届）`
          )
            .toString()
            .trim()
            .slice(0, 300),
        },
        summary: (result?.summary || "").toString().trim().slice(0, 2000),
        skillLines: Array.isArray(result?.skillLines)
          ? result.skillLines.slice(0, 8).map((sl) => ({
              category: (sl?.category || "核心技能").toString().trim().slice(0, 80),
              items: (sl?.items || "").toString().trim().slice(0, 1000),
            }))
          : [],
        sections,
        placeholders: Array.isArray(result?.placeholders)
          ? result.placeholders.map((p) => String(p).trim()).filter(Boolean).slice(0, 20)
          : [],
        changelog: (result?.changelog || "").toString().trim().slice(0, 8000),
        updated: new Date().toISOString(),
      };

      return aiJsonResponse({ resume });
    }

    throw new AIError(`未知的操作类型：${action}`, 400, "UNKNOWN_ACTION");
  } catch (err) {
    return handleAIError(err);
  }
}
