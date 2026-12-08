"use client";
import { useState } from "react";
import {
  Award,
  CalendarPlus,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Loader2,
  MessageSquareQuote,
  Mic,
  Send,
  Sparkles,
  StopCircle,
  Trash2,
} from "lucide-react";
import { postAI } from "../lib/client-ai";
import { normalizeExperience, replace, uid } from "../lib/domain";
import { INTERVIEW_ROUNDS } from "../lib/playbooks";
import { Empty, Heading, useApp } from "./shared";

const TAG_TONE = {
  答得好: "green",
  需补强: "orange",
  要重练: "red",
};

export default function InterviewStudio() {
  const { s, today, open, commit, toast, busy, focusTarget, handleAIException } = useApp();

  const [launcherTab, setLauncherTab] = useState("mock"); // "mock" | "review"
  const [jobId, setJobId] = useState("");
  const [resumeId, setResumeId] = useState("");
  const [round, setRound] = useState("业务一面");
  const [feedbackStyle, setFeedbackStyle] = useState("end");
  const [targetCount, setTargetCount] = useState(5);
  const [transcriptText, setTranscriptText] = useState("");
  const [customCompany, setCustomCompany] = useState("");

  const [activeId, setActiveId] = useState("");
  const [answerInput, setAnswerInput] = useState("");
  const [aiBusy, setAiBusy] = useState(false);

  const effectiveJobId =
    s.jobs.some((j) => j.id === (jobId || focusTarget?.jobId))
      ? jobId || focusTarget?.jobId
      : s.jobs[0]?.id || "";
  const effectiveResumeId =
    s.resumes.some((r) => r.id === resumeId) ? resumeId : s.resumes[0]?.id || "";

  const activeSession =
    s.interviews.find((iv) => iv.id === activeId) || s.interviews[0] || null;

  async function startMockSession(e) {
    e.preventDefault();
    const job = s.jobs.find((j) => j.id === effectiveJobId) || null;
    const resume = s.resumes.find((r) => r.id === effectiveResumeId) || null;
    setAiBusy(true);
    try {
      const res = await postAI("/api/ai/interview", {
        action: "start_mock",
        round,
        feedbackStyle,
        targetCount,
        job,
        resume,
        profile: s.profile,
        experiences: s.experiences,
      });
      const created = res.interview;
      const ok = await commit((d) => {
        d.interviews = [created, ...d.interviews];
      }, `已开启 ${created.company} · ${created.round} 模拟面试`);
      if (ok) {
        setActiveId(created.id);
        setAnswerInput("");
      }
    } catch (err) {
      handleAIException(err);
    } finally {
      setAiBusy(false);
    }
  }

  async function sendCandidateReply(forceFinish = false) {
    if (!activeSession || activeSession.status === "completed") return;
    if (!forceFinish && !answerInput.trim()) {
      toast("请先输入你的回答");
      return;
    }
    const job = s.jobs.find((j) => j.id === activeSession.jobId) || null;
    const resume = s.resumes.find((r) => r.id === activeSession.resumeId) || null;
    setAiBusy(true);
    try {
      const res = await postAI("/api/ai/interview", {
        action: "reply_mock",
        interview: activeSession,
        userAnswer: answerInput.trim(),
        forceFinish,
        job,
        resume,
        profile: s.profile,
        experiences: s.experiences,
      });
      const updated = res.interview;
      const ok = await commit(
        (d) => {
          d.interviews = replace(d.interviews, updated);
        },
        updated.status === "completed" ? "模拟面试结束，已生成双栏逐题复盘报告！" : undefined
      );
      if (ok) setAnswerInput("");
    } catch (err) {
      handleAIException(err);
    } finally {
      setAiBusy(false);
    }
  }

  async function submitRealReview(e) {
    e.preventDefault();
    if (transcriptText.trim().length < 30) {
      toast("请粘贴至少 30 字以上的面试转写记录或回忆问答");
      return;
    }
    const job = s.jobs.find((j) => j.id === effectiveJobId) || null;
    const resume = s.resumes.find((r) => r.id === effectiveResumeId) || null;
    setAiBusy(true);
    try {
      const res = await postAI("/api/ai/interview", {
        action: "review_transcript",
        transcriptText,
        round,
        company: customCompany.trim() || job?.company || "面试公司",
        jobTitle: job?.title || "实习岗位",
        job,
        resume,
        profile: s.profile,
        experiences: s.experiences,
      });
      const created = res.interview;
      const ok = await commit((d) => {
        d.interviews = [created, ...d.interviews];
      }, "已完成真实面试逐题双栏复盘！");
      if (ok) {
        setActiveId(created.id);
        setTranscriptText("");
      }
    } catch (err) {
      handleAIException(err);
    } finally {
      setAiBusy(false);
    }
  }

  function writeBackFactToExperience(fact) {
    if (!activeSession) return;
    const exp = normalizeExperience(
      {
        id: uid(),
        kind: "项目经历",
        title: `${activeSession.company}面试复盘新挖掘素材：${fact.summary.slice(0, 40)}`,
        role: "本人亲历补充",
        period: today.slice(0, 7).replace("-", "."),
        context: `来自 ${activeSession.company} · ${activeSession.round} 问答复盘中确认的个人真实细节`,
        actions: fact.detail,
        challenges: "",
        results: "",
        reflection: "",
        skills: [],
        followUps: [],
        updated: today,
      },
      today
    );
    void commit((d) => {
      d.experiences = [exp, ...d.experiences];
      const target = d.interviews.find((x) => x.id === activeSession.id);
      const item = target?.report?.newResumeFacts?.find((f) => f.id === fact.id);
      if (item) item.adopted = true;
    }, "已回写至真实经历库，可在定制简历室更新简历版本！");
  }

  function cardToPracticeTask(card) {
    void commit((d) => {
      d.tasks.unshift({
        id: uid(),
        date: today,
        title: `重练面试题：${card.question.slice(0, 70)}`,
        skill: activeSession?.round || "面试话术",
        minutes: 45,
        type: "面试突破",
        detail: `考察意图：${card.intent}\n补练建议：${card.nextTip}\n黄金回答参考：${card.improvedAnswer}`,
        auto: false,
        pinned: true,
        hidden: false,
        status: "待开始",
        sourceId: activeSession?.id || "",
      });
    }, "已将该薄弱面试题加入今日冲刺任务");
  }

  return (
    <>
      <section className="panel">
        <div className="sub-nav compact">
          <button className={launcherTab === "mock" ? "sel" : ""} onClick={() => setLauncherTab("mock")}>
            <Mic size={16} /> 发起分轮次 AI 模拟面试
          </button>
          <button className={launcherTab === "review" ? "sel" : ""} onClick={() => setLauncherTab("review")}>
            <ClipboardPaste size={16} /> 导入真实面试录音文字稿 / 回忆复盘
          </button>
        </div>

        {launcherTab === "mock" ? (
          <form className="interview-setup mt" onSubmit={startMockSession}>
            <div className="setup-grid">
              <label className="field">
                <span>目标岗位 JD</span>
                <select value={effectiveJobId} onChange={(e) => setJobId(e.target.value)}>
                  {s.jobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.company} · {j.title}
                    </option>
                  ))}
                  {!s.jobs.length && <option value="">通用方向模拟（未选特定岗位）</option>}
                </select>
              </label>

              <label className="field">
                <span>绑定投递简历版本</span>
                <select value={effectiveResumeId} onChange={(e) => setResumeId(e.target.value)}>
                  {s.resumes.length ? (
                    s.resumes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))
                  ) : (
                    <option value="">直接使用「真实经历库」出题</option>
                  )}
                </select>
              </label>

              <label className="field">
                <span>面试轮次（考察重点与追问深度不同）</span>
                <select value={round} onChange={(e) => setRound(e.target.value)}>
                  {Object.keys(INTERVIEW_ROUNDS).map((rk) => (
                    <option key={rk} value={rk}>
                      {rk}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>点评模式与核心题数</span>
                <div className="input-row">
                  <select value={feedbackStyle} onChange={(e) => setFeedbackStyle(e.target.value)}>
                    <option value="end">问完统一点评（拟真）</option>
                    <option value="per_question">一题一评（边练边改）</option>
                  </select>
                  <select
                    value={targetCount}
                    onChange={(e) => setTargetCount(Number(e.target.value))}
                    aria-label="核心题数"
                  >
                    {[3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} 道核心题
                      </option>
                    ))}
                  </select>
                </div>
              </label>
            </div>
            <div className="spread mt-sm">
              <small className="muted">
                当前轮次重点：{INTERVIEW_ROUNDS[round]?.focus}（单题最多追问 {INTERVIEW_ROUNDS[round]?.maxFollowUpsPerQuestion} 次）
              </small>
              <button className="primary" type="submit" disabled={aiBusy}>
                {aiBusy ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
                {aiBusy ? "面试官正在阅读简历排题…" : "开始模拟面试"}
              </button>
            </div>
          </form>
        ) : (
          <form className="form-stack mt" onSubmit={submitRealReview}>
            <div className="setup-grid">
              <label className="field">
                <span>关联岗位库 JD（可选）</span>
                <select value={effectiveJobId} onChange={(e) => setJobId(e.target.value)}>
                  {s.jobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.company} · {j.title}
                    </option>
                  ))}
                  <option value="">不关联已有 JD</option>
                </select>
              </label>
              <label className="field">
                <span>公司名称（若上方未选可手填）</span>
                <input
                  value={customCompany}
                  onChange={(e) => setCustomCompany(e.target.value)}
                  placeholder="例如：腾讯 / 美团 / 某初创公司"
                />
              </label>
              <label className="field">
                <span>刚面完的是哪一轮？</span>
                <select value={round} onChange={(e) => setRound(e.target.value)}>
                  {Object.keys(INTERVIEW_ROUNDS).map((rk) => (
                    <option key={rk} value={rk}>
                      {rk}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="field">
              <span>粘贴录音转写文字稿（飞书妙记 / 通义听悟导出）或凭回忆写下的问答经过</span>
              <textarea
                rows={5}
                value={transcriptText}
                onChange={(e) => setTranscriptText(e.target.value)}
                placeholder={
                  "示例：\nQ1 面试官问：你在校园问答项目里是怎么切分文档的？为什么不用固定长度？\n我答：当时试过按 500 字切，发现经常把代码块切断，后来改成了按 Markdown 二级标题切…\n面试官追问：如果某个二级标题下面有 8000 字超长怎么办？\n我答：这块当时没考虑到，有点卡壳…"
                }
              />
            </label>
            <div className="spread">
              <small className="muted">自动还原问答编号，按本轮标准生成「左原答 · 右黄金改法」双栏卡片并提取可回写简历的新素材。</small>
              <button className="primary" type="submit" disabled={aiBusy}>
                {aiBusy ? <Loader2 size={16} className="spin" /> : <MessageSquareQuote size={16} />}
                {aiBusy ? "正在逐题深度复盘…" : "生成双栏复盘报告"}
              </button>
            </div>
          </form>
        )}
      </section>

      {s.interviews.length > 0 ? (
        <div className="interview-workspace spaced">
          <div className="session-bar panel">
            <div className="links wrap-gap">
              <b>历史场次：</b>
              {s.interviews.map((iv) => (
                <button
                  key={iv.id}
                  className={"session-chip " + (activeSession?.id === iv.id ? "sel" : "")}
                  onClick={() => setActiveId(iv.id)}
                >
                  <span>{iv.mode === "review" ? "真题复盘" : "模拟"}</span>
                  <b>
                    {iv.company} · {iv.round}
                  </b>
                  <small>{iv.status === "completed" ? "已出报告" : "进行中"}</small>
                </button>
              ))}
            </div>
            {activeSession && (
              <button
                className="icon-btn"
                title="删除本场记录"
                onClick={() =>
                  open({
                    type: "confirm",
                    message: `删除「${activeSession.company} · ${activeSession.round}」面试记录？`,
                    action: () =>
                      commit((d) => {
                        d.interviews = d.interviews.filter((x) => x.id !== activeSession.id);
                      }, "面试记录已删除"),
                  })
                }
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>

          {activeSession && activeSession.status === "in_progress" && (
            <section className="panel chat-arena spaced">
              <Heading
                icon={Mic}
                action={
                  <button
                    className="secondary sm-btn"
                    disabled={aiBusy || activeSession.messages.length < 2}
                    onClick={() => sendCandidateReply(true)}
                  >
                    <StopCircle size={15} /> 提前结束并生成双栏点评报告
                  </button>
                }
              >
                {activeSession.company} · {activeSession.jobTitle}（{activeSession.round} · 共 {activeSession.targetCount} 道核心题）
              </Heading>

              <div className="chat-stream">
                {activeSession.messages.map((m, idx) => (
                  <div key={idx} className={`chat-bubble chat-${m.role}`}>
                    <div className="bubble-role">
                      {m.role === "interviewer"
                        ? `面试官${m.questionIndex ? ` · Q${m.questionIndex}${m.isFollowUp ? " 追问" : ""}` : ""}`
                        : m.role === "coach"
                        ? "🎯 学长即时点评（一题一评）"
                        : "我的回答"}
                    </div>
                    <p className="prose">{m.content}</p>
                  </div>
                ))}
              </div>

              <div className="chat-composer">
                <textarea
                  rows={3}
                  disabled={aiBusy}
                  value={answerInput}
                  onChange={(e) => setAnswerInput(e.target.value)}
                  placeholder="输入你的回答（按真实面试口吻作答，确实没做过或记不清也可直说，面试官会自然切换下一题并在报告中教你如何补强）…"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      void sendCandidateReply(false);
                    }
                  }}
                />
                <div className="spread mt-sm">
                  <small className="muted">快捷键：Ctrl + Enter 发送回答</small>
                  <button
                    className="primary"
                    disabled={aiBusy || !answerInput.trim()}
                    onClick={() => sendCandidateReply(false)}
                  >
                    {aiBusy ? <Loader2 size={16} className="spin" /> : <Send size={15} />}
                    {aiBusy ? "面试官思考中…" : "提交回答"}
                  </button>
                </div>
              </div>
            </section>
          )}

          {activeSession && activeSession.report && (
            <section className="panel spaced">
              <Heading icon={Award}>
                {activeSession.company} · {activeSession.jobTitle}（{activeSession.round}）双栏逐题复盘报告
              </Heading>

              <div className="report-summary-box mt">
                <div>
                  <h4>整体表现结论</h4>
                  <p className="prose">{activeSession.report.overallVerdict}</p>
                </div>
                {activeSession.report.distanceToPass && (
                  <div className="distance-box">
                    <b>距离稳过本轮还差：</b>
                    <p>{activeSession.report.distanceToPass}</p>
                  </div>
                )}

                {(activeSession.report.hardCoverage?.length > 0 || activeSession.report.softCoverage?.length > 0) && (
                  <div className="coverage-row">
                    {activeSession.report.hardCoverage?.map((h, i) => (
                      <span className="tag" key={"h" + i}>
                        硬技能 · <b>{h.skill}</b>：{h.performance}
                      </span>
                    ))}
                    {activeSession.report.softCoverage?.map((sc, i) => (
                      <span className="tag" key={"s" + i}>
                        软素质 · <b>{sc.skill}</b>：{sc.performance}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="dual-cards-list mt">
                {(activeSession.report.cards || []).map((card, idx) => (
                  <article className="dual-card" key={card.id || idx}>
                    <div className="dual-card-head">
                      <div>
                        <span className={"pill " + (TAG_TONE[card.tag] || "orange")}>{card.tag}</span>
                        <h3>
                          Q{idx + 1}. {card.question}
                        </h3>
                        {card.intent && <small className="block-sub">🎯 面试官考察意图：{card.intent}</small>}
                      </div>
                      {card.tag !== "答得好" && (
                        <button
                          className="secondary sm-btn"
                          disabled={busy}
                          onClick={() => cardToPracticeTask(card)}
                        >
                          <CalendarPlus size={14} /> 加入重练待办
                        </button>
                      )}
                    </div>

                    <div className="dual-columns">
                      <div className="dual-col col-left">
                        <h4>🗣 你的完整原答（含追问）</h4>
                        <p className="prose">{card.userAnswer || "（未记录详细原答）"}</p>
                      </div>
                      <div className="dual-col col-right">
                        <h4>✨ 基于真实经历重构的黄金回答话术</h4>
                        <p className="prose gold-answer">{card.improvedAnswer}</p>
                        {card.whyChanged && (
                          <div className="why-changed">
                            <b>为什么这样改：</b>
                            <span>{card.whyChanged}</span>
                          </div>
                        )}
                        {card.nextTip && (
                          <div className="next-tip">
                            <b>下一步练法：</b>
                            <span>{card.nextTip}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>

              <div className="pair mt">
                {activeSession.report.nextRoundPrep?.length > 0 && (
                  <div className="sub-panel">
                    <h4>🚀 下一轮面试重点准备清单</h4>
                    <ul className="clean-ul">
                      {activeSession.report.nextRoundPrep.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeSession.report.newResumeFacts?.length > 0 && (
                  <div className="sub-panel highlight-panel">
                    <h4>💎 问答中新挖出的真实亮点（可回写简历）</h4>
                    <p className="muted">
                      以下细节是你在回答中提到、但原简历尚未充分体现的个人真实动作，确认无误可一键存入经历库：
                    </p>
                    {activeSession.report.newResumeFacts.map((fact) => (
                      <div className="fact-item" key={fact.id}>
                        <div>
                          <b>{fact.summary}</b>
                          <p>{fact.detail}</p>
                        </div>
                        <button
                          className={fact.adopted ? "secondary sm-btn" : "primary sm-btn"}
                          disabled={busy || fact.adopted}
                          onClick={() => writeBackFactToExperience(fact)}
                        >
                          {fact.adopted ? (
                            <>
                              <CheckCircle2 size={14} /> 已回写
                            </>
                          ) : (
                            <>
                              <Check size={14} /> 确认回写经历库
                            </>
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      ) : (
        <section className="panel spaced">
          <Empty icon={MessageSquareQuote} title="还没有面试演练或复盘记录">
            在上方开启一场分轮次模拟面试，或把刚面完的真实面试回忆/录音转写稿贴进来生成「左原答 · 右黄金改法」复盘卡片。
          </Empty>
        </section>
      )}
    </>
  );
}
