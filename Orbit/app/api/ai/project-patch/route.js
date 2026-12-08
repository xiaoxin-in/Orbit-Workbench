import { AIError, aiJsonResponse, callLLMJson, handleAIError, resolveAIConfig } from "../../../../lib/ai";
import { tagJD, uid } from "../../../../lib/domain";
import { fetchGithubRepoSnapshot, parseGithubRepoInput } from "../../../../lib/github";
import { getRolePlaybook, TRUTHFULNESS_RULES } from "../../../../lib/playbooks";

export const dynamic = "force-dynamic";

export async function POST(req) {
  try {
    const config = resolveAIConfig(req);
    const body = await req.json();
    const action = body?.action || "generate_patch";

    if (action === "inspect_repo") {
      const snap = await fetchGithubRepoSnapshot(body.githubUrl, config.githubToken);
      const manifestText = snap.manifests.map((m) => `--- ${m.path} ---\n${m.content}`).join("\n\n");
      const treeSummary = snap.treePaths.slice(0, 120).join("\n");

      let title = snap.fullName.split("/")[1] || snap.fullName;
      let summary =
        snap.description ||
        snap.readme
          .split(/\n+/)
          .filter((line) => line.trim() && !line.trim().startsWith("#") && !line.trim().startsWith("!["))
          .slice(0, 3)
          .join(" ")
          .slice(0, 400);
      let skills = [
        ...new Set([
          ...(snap.language ? [snap.language] : []),
          ...(snap.topics || []),
          ...tagJD(`${snap.description}\n${snap.readme.slice(0, 3000)}\n${manifestText}`).map((t) => t.name),
        ]),
      ].slice(0, 15);

      if (config.apiKey && body.withAISummary !== false) {
        try {
          const parsed = await callLLMJson(config, {
            temperature: 0.2,
            maxTokens: 1200,
            messages: [
              {
                role: "system",
                content: `你是技术项目代码架构解读助手。请根据给定的 GitHub 仓库目录结构、README 与依赖文件，提炼该项目当前真实已实现的核心功能与技术栈（只陈述仓库里已有的内容，不夸大）。
严格输出 JSON 对象：
{
  "title": "清晰的中文或中英项目名称",
  "summary": "100~220字概述该项目解决了什么问题、核心架构与已实现模块",
  "result": "从仓库信息中能确认的现有交付物（如核心接口、前端界面、测试或部署配置）",
  "skills": ["识别到的真实技术栈标签，最多12项"]
}`,
              },
              {
                role: "user",
                content: `仓库：${snap.fullName}\n简介：${snap.description}\n主要语言：${snap.language}\n目录树（前120项）：\n${treeSummary}\n\n依赖配置：\n${manifestText}\n\nREADME 摘要：\n${snap.readme.slice(0, 5000)}`,
              },
            ],
          });
          if (parsed?.title) title = parsed.title.toString().trim().slice(0, 140);
          if (parsed?.summary) summary = parsed.summary.toString().trim().slice(0, 3000);
          if (Array.isArray(parsed?.skills) && parsed.skills.length) {
            skills = parsed.skills.map((s) => String(s).trim()).filter(Boolean).slice(0, 15);
          }
          return aiJsonResponse({
            project: {
              title,
              summary,
              result: (parsed?.result || "").toString().trim().slice(0, 2000),
              skills,
              url: snap.htmlUrl,
              repoSnapshot: {
                fullName: snap.fullName,
                language: snap.language,
                treeSummary,
                readmeExcerpt: `${manifestText ? manifestText + "\n\n" : ""}${snap.readme}`.slice(0, 10000),
              },
            },
          });
        } catch {
          // If AI summary fails, gracefully return deterministic GitHub snapshot below.
        }
      }

      return aiJsonResponse({
        project: {
          title,
          summary: summary || `来自 GitHub 仓库 ${snap.fullName}，包含 ${snap.treePaths.length} 个源码与配置文件。`,
          result: `已读取公开仓库默认分支（${snap.defaultBranch}）目录树与文档快照。`,
          skills,
          url: snap.htmlUrl,
          repoSnapshot: {
            fullName: snap.fullName,
            language: snap.language,
            treeSummary,
            readmeExcerpt: `${manifestText ? manifestText + "\n\n" : ""}${snap.readme}`.slice(0, 10000),
          },
        },
      });
    }

    if (action === "generate_patch") {
      const project = body?.project;
      const job = body?.job;
      if (!project?.title) throw new AIError("请先选择一个现有项目。", 400, "MISSING_PROJECT");
      if (!job?.title && !job?.jd) throw new AIError("请先选择一份目标岗位 JD。", 400, "MISSING_JOB");

      let repoSnapshot = project.repoSnapshot || null;
      if (!repoSnapshot && project.url && parseGithubRepoInput(project.url)) {
        try {
          const snap = await fetchGithubRepoSnapshot(project.url, config.githubToken);
          const manifestText = snap.manifests.map((m) => `--- ${m.path} ---\n${m.content}`).join("\n\n");
          repoSnapshot = {
            fullName: snap.fullName,
            language: snap.language,
            treeSummary: snap.treePaths.slice(0, 120).join("\n"),
            readmeExcerpt: `${manifestText ? manifestText + "\n\n" : ""}${snap.readme}`.slice(0, 10000),
          };
        } catch {
          // Proceed with manual project description if GitHub fetch fails.
        }
      }

      const playbook = getRolePlaybook(job.direction);
      const customGoal = (body.customGoal || "").toString().trim();

      const result = await callLLMJson(config, {
        temperature: 0.3,
        maxTokens: 3600,
        messages: [
          {
            role: "system",
            content: `你是资深实习项目导师与大厂技术/业务面试官。
学生的痛点是：手里已经有一个现有项目（课程大作业、个人仓库或校园项目），没有时间从零重做一个全新大项目，但现有项目直接拿去投目标岗位 JD 又显得太浅或缺少岗位关键考察点。

你的任务是：基于「现有项目的真实架构/内容」与「目标岗位的 JD 要求」，设计一套**不推倒重来、3~7 天内可落地的最小高价值增量改造方案（MVP Incremental Patch）**，在原项目上自然长出目标 JD 最看重的模块与验证证据！

岗位视角（${playbook.name}）：
- 面试官最看重的产物证据：${playbook.evidenceFocus}
- 面试官一定会深挖的判断过程：${playbook.probeFocus}
${TRUTHFULNESS_RULES}

严格输出如下 JSON 对象：
{
  "title": "增量改造方案标题（具体点明在原项目加什么核心模块/实验，10~28字）",
  "why": "为什么加这一块性价比最高：直指它填补了目标 JD 哪项核心缺口，以及与原项目业务场景怎么自然衔接",
  "architectureDiff": "具体改造方案：若有仓库目录树，请直接点明在哪些目录/模块新增或修改什么文件、接口、表结构或评测脚本；若为产品/运营/数分项目，请写明新增哪份调研/指标漏斗/SQL实验或PRD章节",
  "steps": [
    {
      "title": "第 N 步可执行动作名称（简明具体）",
      "skill": "关联的一项核心技能名",
      "minutes": 90,
      "deliverable": "这一步做完后的可检查产物（代码文件、测试集结果表格、压测日志或分析文档）"
    }
  ],
  "acceptance": "最终验收与防追问标准：做到哪 2~3 条可观测指标/验证才算完成，面试官往下追问两层时能拿出什么证据",
  "resumeBulletPreview": "完成该改造并通过验收后，可写入简历的 STAR 句式预览（所有需实测后才有的数字必须标为 [待补：实测后填入真实指标]，绝不提前编造数字）"
}`,
          },
          {
            role: "user",
            content: `【现有项目信息】
- 名称：${project.title}
- 概述：${project.summary || "未填"}
- 现有成果：${project.result || "未填"}
- 现有技术栈/技能：${(project.skills || []).join("、") || "未填"}
${
  repoSnapshot
    ? `- GitHub 仓库：${repoSnapshot.fullName} (${repoSnapshot.language})\n- 目录结构：\n${repoSnapshot.treeSummary.slice(0, 3500)}\n- 依赖与 README 摘要：\n${repoSnapshot.readmeExcerpt.slice(0, 5000)}`
    : ""
}

【目标岗位 JD】
- 公司与岗位：${job.company} · ${job.title}（方向：${job.direction}）
- 核心要求：${job.requirements || job.jd}
- 完整 JD：${(job.jd || "").slice(0, 6000)}
${customGoal ? `\n【用户的额外改造诉求】：${customGoal}` : ""}`,
          },
        ],
      });

      const steps = Array.isArray(result?.steps)
        ? result.steps.slice(0, 8).map((st, idx) => ({
            title: (st?.title || `改造步骤 ${idx + 1}`).toString().trim().slice(0, 200),
            skill: (st?.skill || "").toString().trim().slice(0, 80),
            minutes: Math.min(240, Math.max(30, Number(st?.minutes) || 90)),
            deliverable: (st?.deliverable || "").toString().trim().slice(0, 800),
          }))
        : [];

      const patch = {
        id: uid(),
        jobId: job.id || "",
        jobLabel: `${job.company} · ${job.title}`,
        title: (result?.title || `面向 ${job.company} 的增量升级方案`).toString().trim().slice(0, 200),
        why: (result?.why || "").toString().trim().slice(0, 6000),
        architectureDiff: (result?.architectureDiff || "").toString().trim().slice(0, 12000),
        steps,
        acceptance: (result?.acceptance || "").toString().trim().slice(0, 6000),
        resumeBulletPreview: (result?.resumeBulletPreview || "").toString().trim().slice(0, 4000),
        createdAt: new Date().toISOString(),
        syncedToExp: false,
      };

      return aiJsonResponse({ patch, repoSnapshot });
    }

    throw new AIError(`未知的操作类型：${action}`, 400, "UNKNOWN_ACTION");
  } catch (err) {
    return handleAIError(err);
  }
}
