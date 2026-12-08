import { AIError, aiJsonResponse, callLLMJson, handleAIError, resolveAIConfig } from "../../../../lib/ai";
import { uid } from "../../../../lib/domain";
import { getRolePlaybook, INTERVIEW_ROUNDS, TRUTHFULNESS_RULES } from "../../../../lib/playbooks";

export const dynamic = "force-dynamic";

function formatResumeForInterview(resume, profile = {}, experiences = []) {
  if (resume) {
    const secText = (resume.sections || [])
      .map(
        (sec) =>
          `【${sec.title}】\n` +
          (sec.entries || [])
            .map((e) => `- ${e.heading} (${e.subheading} | ${e.period})\n  ` + (e.bullets || []).join("\n  "))
            .join("\n")
      )
      .join("\n\n");
    const skillText = (resume.skillLines || []).map((s) => `${s.category}：${s.items}`).join("；");
    return `投递简历版本：${resume.name}\n基本信息：${resume.header?.education || ""} | ${resume.header?.targetRole || ""}\n技能：${skillText}\n\n${secText}`;
  }
  const expText = (experiences || [])
    .slice(0, 6)
    .map((e) => `- [${e.kind}] ${e.title} (${e.role})：动作=${e.actions}；卡点=${e.challenges}；结果=${e.results}`)
    .join("\n");
  return `候选人档案：${profile.major || ""} ${profile.year || 2028}届，每周可实习 ${profile.daysPerWeek || 4} 天 / ${profile.monthsAvailable || 3} 个月。\n经历库：\n${expText || "暂无详细经历"}`;
}

function sanitizeReport(rep = {}) {
  const validTags = ["答得好", "需补强", "要重练"];
  return {
    overallVerdict: (rep.overallVerdict || "").toString().trim().slice(0, 3000),
    distanceToPass: (rep.distanceToPass || "").toString().trim().slice(0, 2000),
    hardCoverage: Array.isArray(rep.hardCoverage)
      ? rep.hardCoverage.slice(0, 12).map((h) => ({
          skill: (h?.skill || "").toString().trim().slice(0, 100),
          performance: (h?.performance || "").toString().trim().slice(0, 400),
        }))
      : [],
    softCoverage: Array.isArray(rep.softCoverage)
      ? rep.softCoverage.slice(0, 10).map((s) => ({
          skill: (s?.skill || "").toString().trim().slice(0, 100),
          performance: (s?.performance || "").toString().trim().slice(0, 400),
        }))
      : [],
    nextRoundPrep: Array.isArray(rep.nextRoundPrep)
      ? rep.nextRoundPrep.map((x) => String(x).trim()).filter(Boolean).slice(0, 8)
      : [],
    newResumeFacts: Array.isArray(rep.newResumeFacts)
      ? rep.newResumeFacts
          .filter((f) => f && f.summary)
          .slice(0, 8)
          .map((f) => ({
            id: uid(),
            summary: String(f.summary).trim().slice(0, 300),
            detail: String(f.detail || f.summary).trim().slice(0, 2000),
            adopted: false,
          }))
      : [],
    cards: Array.isArray(rep.cards)
      ? rep.cards.slice(0, 25).map((c) => ({
          id: uid(),
          question: (c?.question || "面试提问").toString().trim().slice(0, 1500),
          intent: (c?.intent || "").toString().trim().slice(0, 800),
          tag: validTags.includes(c?.tag) ? c.tag : "需补强",
          userAnswer: (c?.userAnswer || "").toString().trim().slice(0, 8000),
          improvedAnswer: (c?.improvedAnswer || "").toString().trim().slice(0, 8000),
          whyChanged: (c?.whyChanged || "").toString().trim().slice(0, 4000),
          nextTip: (c?.nextTip || "").toString().trim().slice(0, 800),
        }))
      : [],
  };
}

export async function POST(req) {
  try {
    const config = resolveAIConfig(req);
    const body = await req.json();
    const action = body?.action;

    if (action === "start_mock") {
      const roundKey = INTERVIEW_ROUNDS[body.round] ? body.round : "业务一面";
      const roundCfg = INTERVIEW_ROUNDS[roundKey];
      const targetCount = Math.min(8, Math.max(2, Number(body.targetCount) || roundCfg.defaultQuestions));
      const feedbackStyle = body.feedbackStyle === "per_question" ? "per_question" : "end";
      const job = body.job || null;
      const direction = job?.direction || body.profile?.targetDirections?.[0] || "通用实习岗位";
      const playbook = getRolePlaybook(direction);
      const resumeCtx = formatResumeForInterview(body.resume, body.profile, body.experiences);

      const result = await callLLMJson(config, {
        temperature: 0.35,
        maxTokens: 2000,
        messages: [
          {
            role: "system",
            content: `你是 ${job ? `${job.company} · ${job.title}` : direction} 的真实校招面试官，当前轮次为【${roundCfg.label}】（角色：${roundCfg.interviewerRole}）。
本轮考察重点：${roundCfg.focus}
岗位专业考察参考：硬技能关注 ${playbook.coreSkills.join("、") || "JD 核心要求"}；深挖重点：${playbook.probeFocus}。

请先在后台制定本场 ${targetCount} 道核心题的隐式考察覆盖计划（不要把计划念给候选人听！），然后用自然、真实的面试官口吻简短开场（说明本场按 ${roundCfg.label} 进行、约 ${targetCount} 道核心问题），并直接提出第 1 个问题（一次只问一个焦点明确的问题）。

严格输出 JSON 对象：
{
  "coveragePlan": {
    "hardSkills": ["本场必考的 2~4 项硬技能或专业能力"],
    "softSkills": ["本场观察的 2~3 项软技能"],
    "focusExperience": "本场重点深挖的候选人哪段经历或项目"
  },
  "firstQuestion": "面试官的简短开场白 + 第 1 道具体提问"
}`,
          },
          {
            role: "user",
            content: `【目标岗位 JD】\n${job ? `${job.company} ${job.title}\n${(job.jd || job.requirements || "").slice(0, 4500)}` : `方向：${direction}`}\n\n【候选人简历与经历】\n${resumeCtx.slice(0, 6000)}`,
          },
        ],
      });

      const interview = {
        id: uid(),
        mode: "mock",
        company: job?.company || "模拟企业",
        jobTitle: job?.title || `${direction}实习生`,
        jobId: job?.id || "",
        resumeId: body.resume?.id || "",
        round: roundKey,
        feedbackStyle,
        targetCount,
        status: "in_progress",
        coveragePlan: {
          hardSkills: Array.isArray(result?.coveragePlan?.hardSkills)
            ? result.coveragePlan.hardSkills.map(String).slice(0, 6)
            : [],
          softSkills: Array.isArray(result?.coveragePlan?.softSkills)
            ? result.coveragePlan.softSkills.map(String).slice(0, 5)
            : [],
          focusExperience: (result?.coveragePlan?.focusExperience || "").toString().slice(0, 240),
        },
        messages: [
          {
            role: "interviewer",
            content: (result?.firstQuestion || `你好，欢迎参加${roundCfg.label}。先用一分钟简单介绍一下你自己，以及与这个岗位最相关的一段项目经历吧。`).toString(),
            questionIndex: 1,
            isFollowUp: false,
          },
        ],
        rawTranscript: "",
        report: null,
        updated: new Date().toISOString(),
      };

      return aiJsonResponse({ interview });
    }

    if (action === "reply_mock") {
      const iv = body.interview;
      if (!iv) throw new AIError("未找到当前模拟面试会话。", 400, "MISSING_INTERVIEW");
      const userAnswer = (body.userAnswer || "").toString().trim();
      const forceFinish = Boolean(body.forceFinish);
      if (!userAnswer && !forceFinish) {
        throw new AIError("请输入你的回答，或点击「结束并生成点评报告」。", 400, "EMPTY_ANSWER");
      }

      const roundCfg = INTERVIEW_ROUNDS[iv.round] || INTERVIEW_ROUNDS["业务一面"];
      const job = body.job || null;
      const playbook = getRolePlaybook(job?.direction || iv.jobTitle);
      const resumeCtx = formatResumeForInterview(body.resume, body.profile, body.experiences);

      const updatedMessages = [...(iv.messages || [])];
      if (userAnswer) {
        updatedMessages.push({ role: "candidate", content: userAnswer });
      }

      const interviewerTurns = updatedMessages.filter((m) => m.role === "interviewer");
      const lastInterviewer = interviewerTurns.at(-1);
      const currentQIndex = lastInterviewer?.questionIndex || 1;
      const followUpsOnCurrentQ = interviewerTurns.filter((m) => m.questionIndex === currentQIndex && m.isFollowUp).length;
      const canFollowUp = !forceFinish && followUpsOnCurrentQ < roundCfg.maxFollowUpsPerQuestion;
      const hasMoreQuestions = !forceFinish && currentQIndex < iv.targetCount;

      const transcriptText = updatedMessages
        .filter((m) => m.role !== "coach")
        .map((m) => `${m.role === "interviewer" ? "面试官" : "候选人"}：${m.content}`)
        .join("\n\n");

      // Decide whether to continue asking or finish and generate final dual-column report
      if (!forceFinish && (canFollowUp || hasMoreQuestions)) {
        const turnDecision = await callLLMJson(config, {
          temperature: 0.3,
          maxTokens: 2200,
          messages: [
            {
              role: "system",
              content: `你是 ${iv.company} · ${iv.jobTitle} 的【${roundCfg.label}】面试官（${roundCfg.interviewerRole}）。
遵循 GetOffer 模拟面试规则：
1. 当前处于第 ${currentQIndex} / ${iv.targetCount} 道核心题，本题已追问 ${followUpsOnCurrentQ} / ${roundCfg.maxFollowUpsPerQuestion} 次。
2. 换题规则：若候选人表示“不知道/记不清/没做过”，或本题追问次数已满（canFollowUp=${canFollowUp}），**严禁反复逼问**，必须自然过渡进入下一道核心题（覆盖尚未考到的硬技能/软技能）！
3. 追问规则：仅当 canFollowUp=true 且候选人刚才的回答遗漏了关键个人判断/边界处理/数据归属时，才针对新信息追问一次（动作清楚问判断，判断清楚问证据或取舍，不换说法重复问）。
4. 若 hasMoreQuestions=${hasMoreQuestions} 且无需再追问本题，则将 shouldFinish 设为 true，准备收尾出总评。
${
  iv.feedbackStyle === "per_question"
    ? "5. 当前开启了【一题一评】模式：请在 coachFeedback 中用直白学长口吻给出刚才这轮回答的简短点评（考察点 + 优点/失分点 + 改进示范要点，禁止编造候选人没做过的事实）。"
    : "5. 当前为【整轮后统一点评】模式：面试过程中绝不点评或提示答案，coachFeedback 必须留空字符串。"
}

严格输出 JSON 对象：
{
  "coachFeedback": "${iv.feedbackStyle === "per_question" ? "一题一评即时点评文字" : ""}",
  "decision": "三选一：'follow_up' | 'next_question' | 'finish'",
  "nextInterviewerPrompt": "若 decision 不为 finish，写出面试官的下一句追问或下一道新题（一次只问一个焦点问题）"
}`,
            },
            {
              role: "user",
              content: `考察计划：硬技能=${(iv.coveragePlan?.hardSkills || []).join("、")}；软技能=${(iv.coveragePlan?.softSkills || []).join("、")}；重点深挖=${iv.coveragePlan?.focusExperience || ""}\n\n候选人简历摘要：\n${resumeCtx.slice(0, 4000)}\n\n当前面试对话记录：\n${transcriptText}`,
            },
          ],
        });

        if (iv.feedbackStyle === "per_question" && turnDecision?.coachFeedback) {
          updatedMessages.push({
            role: "coach",
            content: turnDecision.coachFeedback.toString().trim(),
          });
        }

        const dec = turnDecision?.decision;
        const doFollowUp = dec === "follow_up" && canFollowUp;
        const doNextQ = (dec === "next_question" || (dec === "follow_up" && !canFollowUp)) && hasMoreQuestions;

        if ((doFollowUp || doNextQ) && turnDecision?.nextInterviewerPrompt) {
          updatedMessages.push({
            role: "interviewer",
            content: turnDecision.nextInterviewerPrompt.toString().trim(),
            questionIndex: doFollowUp ? currentQIndex : currentQIndex + 1,
            isFollowUp: doFollowUp,
          });
          return aiJsonResponse({
            interview: {
              ...iv,
              messages: updatedMessages,
              updated: new Date().toISOString(),
            },
          });
        }
      }

      // Generate complete GetOffer Dual-Column Report!
      const reportRaw = await callLLMJson(config, {
        temperature: 0.25,
        maxTokens: 4096,
        messages: [
          {
            role: "system",
            content: `你是 GetOffer 校招面试复盘总教练。本场【${iv.round}】模拟面试已结束，请根据实际问答记录出具直白、直击要害的结构化逐题复盘报告。
${TRUTHFULNESS_RULES}
岗位视角（${playbook.name}）：重点核查 ${playbook.evidenceFocus}；深挖 ${playbook.probeFocus}。

核心要求：
1. 将整场问答按核心问题（合并该题下的追问与回答）整理成逐题双栏卡片（cards）：
   - tag 必须三选一：'答得好' | '需补强' | '要重练'
   - userAnswer：忠实完整地汇总候选人在该题（含追问）下的原答
   - improvedAnswer：站在帮候选人拿 Offer 的立场，完全基于其真实经历写出可直接背诵的“黄金改进版回答话术”（缺事实处用 [待补：...] 标注，绝不编造假经历）
   - whyChanged：逐条点明原答丢分在哪、右栏把哪句改成了什么、为什么要这样改
2. newResumeFacts：若候选人在问答中说出了原简历里没写出来的真实个人动作或亮点细节，单独列为可回写简历的新素材候选（教练示范话术不算新经历！）。

严格输出 JSON 对象：
{
  "overallVerdict": "直白的整体评价（按 ${iv.round} 标准评估表现与核心优缺点）",
  "distanceToPass": "一句话说明距离稳过本轮要求还差哪 1~2 个关键点",
  "hardCoverage": [{ "skill": "考到的硬技能", "performance": "实际表现简评" }],
  "softCoverage": [{ "skill": "观察到的软技能", "performance": "实际表现简评" }],
  "nextRoundPrep": ["下一轮或下次练习最该优先准备的具体动作 1", "具体动作 2"],
  "newResumeFacts": [
    { "summary": "回答中新挖出的真实个人亮点简述", "detail": "可补充进经历库/简历的具体事实草稿" }
  ],
  "cards": [
    {
      "question": "核心题目（若含追问请一并注明）",
      "intent": "面试官这道题真正想考察什么能力/核实什么风险",
      "tag": "三选一：'答得好' | '需补强' | '要重练'",
      "userAnswer": "候选人的完整原答（含追问回答）",
      "improvedAnswer": "基于真实经历重构的高分回答示范话术",
      "whyChanged": "修改依据：指出原话哪里薄弱、改成了什么结构以及为什么更打动面试官",
      "nextTip": "这道题下一次怎么针对性补练"
    }
  ]
}`,
          },
          {
            role: "user",
            content: `目标岗位：${iv.company} · ${iv.jobTitle}（${iv.round}）\n考察计划：硬技能=${(iv.coveragePlan?.hardSkills || []).join("、")}；软技能=${(iv.coveragePlan?.softSkills || []).join("、")}\n\n候选人简历与经历：\n${resumeCtx.slice(0, 4500)}\n\n完整面试问答记录：\n${transcriptText}`,
          },
        ],
      });

      const finishedInterview = {
        ...iv,
        status: "completed",
        messages: updatedMessages,
        report: sanitizeReport(reportRaw),
        updated: new Date().toISOString(),
      };

      return aiJsonResponse({ interview: finishedInterview });
    }

    if (action === "review_transcript") {
      const rawTranscript = (body.transcriptText || "").toString().trim();
      if (rawTranscript.length < 30) {
        throw new AIError("请粘贴真实面试的录音转写文字稿，或凭回忆写下“面试官问了什么 → 我大概怎么答的”。", 400, "EMPTY_TRANSCRIPT");
      }
      const roundKey = INTERVIEW_ROUNDS[body.round] ? body.round : "业务一面";
      const job = body.job || null;
      const company = (body.company || job?.company || "面试企业").toString().trim().slice(0, 120);
      const jobTitle = (body.jobTitle || job?.title || "实习岗位").toString().trim().slice(0, 120);
      const playbook = getRolePlaybook(job?.direction || jobTitle);
      const resumeCtx = formatResumeForInterview(body.resume, body.profile, body.experiences);

      const reportRaw = await callLLMJson(config, {
        temperature: 0.2,
        maxTokens: 4096,
        messages: [
          {
            role: "system",
            content: `你是 GetOffer 真实面试录音文字稿/回忆稿复盘教练。请将候选人提供的面试记录按问答还原为 Q01、Q02...，按【${roundKey}】评价基准做逐题双栏诊断复盘，并识别可回写简历的新真实素材。
${TRUTHFULNESS_RULES}
岗位视角（${playbook.name}）：重点核查 ${playbook.evidenceFocus}；深挖 ${playbook.probeFocus}。

要求：
1. 若材料为回忆稿或自动转写有错别字，以实际内容和逻辑结构点评为主，不纠结转写错字。
2. 每道题生成一张「左原答 · 右黄金改法」卡片（cards）：左栏还原候选人原答（含追问），右栏基于候选人真实经历写出高分改进答法（缺数据用 [待补：...] 标注），并在 whyChanged 中说清原话改了哪里、为什么这样改。
3. 若候选人在面试中讲出了原简历没写的真实个人动作或解决过的难点，提炼到 newResumeFacts 供候选人确认回写简历。

严格输出与模拟面试复盘完全一致的 JSON 对象：
{
  "overallVerdict": "本场 ${roundKey} 整体表现评价",
  "distanceToPass": "核心失分项与通过本轮/下一轮的关键差距",
  "hardCoverage": [{ "skill": "本场涉及的硬技能", "performance": "表现简评" }],
  "softCoverage": [{ "skill": "本场体现的软技能", "performance": "表现简评" }],
  "nextRoundPrep": ["针对下一轮面试最该优先准备的 1~3 个重点"],
  "newResumeFacts": [
    { "summary": "面试中聊出的原简历未覆盖真实亮点", "detail": "可补充进经历库的具体描述" }
  ],
  "cards": [
    {
      "question": "Q01. 面试官提问（含追问）",
      "intent": "考察意图",
      "tag": "三选一：'答得好' | '需补强' | '要重练'",
      "userAnswer": "候选人原答整理",
      "improvedAnswer": "基于真实背景重构的黄金回答话术",
      "whyChanged": "原话改了什么、为什么这样改",
      "nextTip": "针对性补练建议"
    }
  ]
}`,
          },
          {
            role: "user",
            content: `面试场次：${company} · ${jobTitle}（${roundKey}）\n${job ? `目标岗位 JD：\n${(job.jd || job.requirements || "").slice(0, 3500)}\n\n` : ""}候选人当时简历与经历库：\n${resumeCtx.slice(0, 4500)}\n\n面试转写稿 / 回忆稿原文：\n${rawTranscript.slice(0, 20000)}`,
          },
        ],
      });

      const reviewSession = {
        id: uid(),
        mode: "review",
        company,
        jobTitle,
        jobId: job?.id || "",
        resumeId: body.resume?.id || "",
        round: roundKey,
        feedbackStyle: "end",
        targetCount: Math.max(2, Math.min(8, reportRaw?.cards?.length || 5)),
        status: "completed",
        coveragePlan: { hardSkills: [], softSkills: [], focusExperience: "" },
        messages: [],
        rawTranscript: rawTranscript.slice(0, 30000),
        report: sanitizeReport(reportRaw),
        updated: new Date().toISOString(),
      };

      return aiJsonResponse({ interview: reviewSession });
    }

    throw new AIError(`未知的操作类型：${action}`, 400, "UNKNOWN_ACTION");
  } catch (err) {
    return handleAIError(err);
  }
}
