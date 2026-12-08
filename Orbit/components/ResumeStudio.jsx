"use client";
import { useRef, useState } from "react";
import {
  AlertCircle,
  BookOpenCheck,
  CalendarPlus,
  Download,
  FileText,
  FileUp,
  Loader2,
  Palette,
  Pencil,
  Plus,
  Printer,
  Sparkles,
  Trash2,
} from "lucide-react";
import { postAI } from "../lib/client-ai";
import { extractResumeFileText } from "../lib/doc-reader";
import { replace, uid } from "../lib/domain";
import { DEFAULT_DIRECTIONS, RESUME_THEMES } from "../lib/playbooks";
import ResumePreview, { downloadResumeMarkdown, printResumeAsPdf } from "./ResumePreview";
import { Empty, Heading, useApp } from "./shared";

const TIER_LABELS = {
  general: "通用基础版",
  direction: "同方向海投版",
  tailored: "单公司定制版",
};

export default function ResumeStudio() {
  const { s, today, open, commit, toast, busy, focusTarget, handleAIException } = useApp();
  const fileRef = useRef(null);

  // Resume Upload & Intake State
  const [rawPaste, setRawPaste] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [intakeLoading, setIntakeLoading] = useState(false);
  const [intakeMsg, setIntakeMsg] = useState("");

  // 3-Tier Generator State
  const [tier, setTier] = useState(focusTarget?.jobId ? "tailored" : "tailored");
  const [targetDir, setTargetDir] = useState(s.profile.targetDirections?.[0] || DEFAULT_DIRECTIONS[0]);
  const [targetJobId, setTargetJobId] = useState("");
  const [userNotes, setUserNotes] = useState("");
  const [genLoading, setGenLoading] = useState(false);

  // Active Resume Selection & Inline Editor State
  const [activeResumeId, setActiveResumeId] = useState("");
  const [editMode, setEditMode] = useState(false);

  const effectiveJobId =
    s.jobs.some((j) => j.id === (targetJobId || focusTarget?.jobId))
      ? targetJobId || focusTarget?.jobId
      : s.jobs[0]?.id || "";

  const activeResume =
    s.resumes.find((r) => r.id === activeResumeId) || s.resumes[0] || null;

  async function processResumeText(text, sourceLabel = "简历文件") {
    setIntakeLoading(true);
    setIntakeMsg(`正在拆解 ${sourceLabel} 并提取 5 段式真实经历…`);
    try {
      const res = await postAI("/api/ai/resume", {
        action: "intake",
        rawResumeText: text,
        currentProfile: s.profile,
      });
      const pp = res.profilePatch || {};
      const extractedExps = res.experiences || [];
      await commit((d) => {
        if (pp.name && !d.profile.name) d.profile.name = String(pp.name).slice(0, 100);
        if (pp.contact && !d.profile.contact) d.profile.contact = String(pp.contact).slice(0, 280);
        if (pp.school && !d.profile.school) d.profile.school = String(pp.school).slice(0, 160);
        if (pp.major) d.profile.major = String(pp.major).slice(0, 160);
        if (pp.degree) d.profile.degree = String(pp.degree).slice(0, 50);
        if (Number.isInteger(pp.year) && pp.year >= 2020 && pp.year <= 2035) d.profile.year = pp.year;
        if (Array.isArray(pp.detectedSkills)) {
          for (const sk of pp.detectedSkills) {
            if (sk?.name) {
              const cur = d.profile.levels[sk.name] || 0;
              d.profile.levels[sk.name] = Math.max(cur, sk.level === 2 ? 2 : 1);
            }
          }
        }
        d.experiences = [...extractedExps, ...d.experiences];
      }, `已导入 ${extractedExps.length} 段真实经历至经历库`);
      setIntakeMsg(res.intakeSummary || `成功提取 ${extractedExps.length} 段经历！`);
      setRawPaste("");
      setShowPaste(false);
    } catch (err) {
      setIntakeMsg("");
      handleAIException(err);
    } finally {
      setIntakeLoading(false);
    }
  }

  async function onFileSelected(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setIntakeLoading(true);
      setIntakeMsg(`正在本地读取 ${file.name}…`);
      const text = await extractResumeFileText(file);
      await processResumeText(text, file.name);
    } catch (err) {
      setIntakeLoading(false);
      setIntakeMsg("");
      toast(err?.message || "读取简历文件失败");
    }
  }

  async function handleGenerateResume(e) {
    e.preventDefault();
    const targetJob = tier === "tailored" ? s.jobs.find((j) => j.id === effectiveJobId) : null;
    if (tier === "tailored" && !targetJob) {
      toast("请先选择一份目标岗位 JD，或切换为生成「通用基础版」");
      return;
    }
    const dirJobs =
      tier === "direction" ? s.jobs.filter((j) => j.direction === targetDir).slice(0, 3) : [];

    setGenLoading(true);
    try {
      const res = await postAI("/api/ai/resume", {
        action: "tailor",
        tier,
        targetDirection: tier === "tailored" ? targetJob?.direction : targetDir,
        targetJob,
        directionJobs: dirJobs,
        profile: s.profile,
        experiences: s.experiences,
        projects: s.projects,
        theme: activeResume?.theme || "navy",
        userNotes,
      });
      const created = res.resume;
      const ok = await commit((d) => {
        d.resumes = [created, ...d.resumes];
      }, `已生成「${created.name}」`);
      if (ok) {
        setActiveResumeId(created.id);
        setUserNotes("");
      }
    } catch (err) {
      handleAIException(err);
    } finally {
      setGenLoading(false);
    }
  }

  function changeTheme(themeId) {
    if (!activeResume) return;
    void commit((d) => {
      const r = d.resumes.find((x) => x.id === activeResume.id);
      if (r) r.theme = themeId;
    });
  }

  function updateBulletText(secId, entId, bulletIdx, newText) {
    if (!activeResume) return;
    const nextResume = structuredClone(activeResume);
    const sec = nextResume.sections.find((x) => x.id === secId);
    const ent = sec?.entries?.find((x) => x.id === entId);
    if (!ent) return;
    ent.bullets[bulletIdx] = newText;
    // Recompute remaining placeholders
    const allText = JSON.stringify(nextResume.sections) + nextResume.summary;
    const matches = [...allText.matchAll(/\[待补[^\]]*\]/g)].map((m) => m[0]);
    nextResume.placeholders = [...new Set(matches)];
    nextResume.updated = new Date().toISOString();
    void commit((d) => {
      d.resumes = replace(d.resumes, nextResume);
    });
  }

  function placeholderToTask(ph) {
    void commit((d) => {
      d.tasks.unshift({
        id: uid(),
        date: today,
        title: `补齐简历证据：${ph.replace(/^\[待补[:：]?\s*|\s*\]$/g, "").slice(0, 90)}`,
        skill: "简历证据补强",
        minutes: 60,
        type: "补齐证据",
        detail: `来自简历「${activeResume?.name || ""}」的待补空位：${ph}`,
        auto: false,
        pinned: true,
        hidden: false,
        status: "待开始",
        sourceId: activeResume?.id || "",
      });
    }, "已将该待补证据加入今日冲刺待办");
  }

  const allDirectionChoices = [
    ...new Set([...(s.profile.targetDirections || []), ...s.jobs.map((j) => j.direction), ...DEFAULT_DIRECTIONS]),
  ].filter(Boolean);

  return (
    <>
      <div className="pair">
        <section className="panel">
          <Heading
            icon={BookOpenCheck}
            action={
              <div className="links">
                <button className="link" onClick={() => setShowPaste(!showPaste)}>
                  {showPaste ? "收起粘贴框" : "粘贴简历文字"}
                </button>
                <button className="link" onClick={() => open({ type: "experience" })}>
                  <Plus size={15} /> 手动加经历
                </button>
              </div>
            }
          >
            第一步：导入现有简历到「真实经历库」
          </Heading>
          <p className="muted sub">
            支持上传 <b>.pdf / .docx / .md</b> 简历文件，自动提取个人信息与 5 段式真实经历，并找出偏薄处给出补充追问。
          </p>

          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.docx,.md,.txt"
            style={{ display: "none" }}
            onChange={onFileSelected}
          />

          <div className="upload-zone mt" onClick={() => !intakeLoading && fileRef.current?.click()}>
            {intakeLoading ? <Loader2 size={22} className="spin" /> : <FileUp size={22} />}
            <div>
              <b>{intakeLoading ? intakeMsg || "正在拆解简历…" : "点击上传本地简历（PDF / Word .docx / Markdown）"}</b>
              <small>文件在浏览器本地提取文字，不产生多余二进制残留 · 当前经历库已有 {s.experiences.length} 段经历</small>
            </div>
          </div>

          {intakeMsg && !intakeLoading && (
            <div className="info-banner mt-sm">
              <Sparkles size={15} />
              <span>{intakeMsg}</span>
            </div>
          )}

          {showPaste && (
            <div className="mt">
              <textarea
                rows={4}
                value={rawPaste}
                onChange={(e) => setRawPaste(e.target.value)}
                placeholder="直接粘贴你现有的简历全文或某段项目草稿…"
              />
              <button
                className="secondary sm-btn mt-sm"
                disabled={intakeLoading || rawPaste.trim().length < 20}
                onClick={() => processResumeText(rawPaste, "粘贴文本")}
              >
                拆解存入经历库
              </button>
            </div>
          )}

          {s.experiences.length > 0 && (
            <div className="exp-compact-list mt">
              {s.experiences.map((exp) => (
                <div className="exp-compact" key={exp.id}>
                  <div>
                    <span className="pill neutral">{exp.kind}</span> <b>{exp.title}</b>
                    {exp.followUps?.length > 0 && <small className="block-sub">💡 追问：{exp.followUps[0]}</small>}
                  </div>
                  <button
                    className="icon-btn"
                    aria-label={`编辑 ${exp.title}`}
                    onClick={() => open({ type: "experience", id: exp.id })}
                  >
                    <Pencil size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <Heading icon={Sparkles}>第二步：按 GetOffer 规则生成三层简历</Heading>
          <p className="muted sub">
            严格防造假：已有动作自动用目标岗位语言对齐；缺乏数据支撑处自动标注 <code>[待补：...]</code>，绝不瞎编。
          </p>

          <form className="form-stack mt" onSubmit={handleGenerateResume}>
            <div className="tier-pills">
              {Object.entries(TIER_LABELS).map(([k, label]) => (
                <button
                  type="button"
                  key={k}
                  className={tier === k ? "sel" : ""}
                  onClick={() => setTier(k)}
                >
                  {label}
                </button>
              ))}
            </div>

            {tier === "tailored" && (
              <label className="field">
                <span>选择要定制投递的目标岗位 JD</span>
                <select value={effectiveJobId} onChange={(e) => setTargetJobId(e.target.value)}>
                  {s.jobs.length ? (
                    s.jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.company} · {j.title}（{j.direction}）
                      </option>
                    ))
                  ) : (
                    <option value="">请先在岗位库导入岗位</option>
                  )}
                </select>
              </label>
            )}

            {tier === "direction" && (
              <label className="field">
                <span>选择海投目标方向（自动聚合该方向代表 JD 共性）</span>
                <select value={targetDir} onChange={(e) => setTargetDir(e.target.value)}>
                  {allDirectionChoices.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="field">
              <span>本次定制侧重说明（选填）</span>
              <input
                value={userNotes}
                onChange={(e) => setUserNotes(e.target.value)}
                placeholder="例如：突出我在后端接口与评测集上的工作，弱化社团经历，控制在一页内…"
              />
            </label>

            <button
              className="primary"
              type="submit"
              disabled={genLoading || (!s.experiences.length && !s.projects.length)}
            >
              {genLoading ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
              {genLoading ? "正在按真实经历库定制简历…" : `生成${TIER_LABELS[tier]}`}
            </button>
          </form>
        </section>
      </div>

      {s.resumes.length > 0 ? (
        <section className="panel spaced">
          <div className="resume-toolbar">
            <div className="links">
              <FileText size={18} />
              <select
                className="resume-select"
                value={activeResume?.id || ""}
                onChange={(e) => setActiveResumeId(e.target.value)}
              >
                {s.resumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    [{TIER_LABELS[r.tier]}] {r.name}
                  </option>
                ))}
              </select>
              <button className="secondary sm-btn" onClick={() => setEditMode(!editMode)}>
                <Pencil size={14} /> {editMode ? "完成微调" : "在线微调文字 / 填空"}
              </button>
              <button
                className="icon-btn"
                title="删除此版简历"
                onClick={() =>
                  activeResume &&
                  open({
                    type: "confirm",
                    message: `删除简历版本「${activeResume.name}」？（底层真实经历库不会受影响）`,
                    action: () =>
                      commit((d) => {
                        d.resumes = d.resumes.filter((x) => x.id !== activeResume.id);
                      }, "简历版本已删除"),
                  })
                }
              >
                <Trash2 size={15} />
              </button>
            </div>

            <div className="links">
              <button
                className="secondary sm-btn"
                onClick={() => activeResume && downloadResumeMarkdown(activeResume)}
              >
                <Download size={14} /> 导出 .md
              </button>
              <button
                className="primary sm-btn"
                onClick={() => {
                  if (activeResume && !printResumeAsPdf(activeResume)) {
                    toast("浏览器拦截了打印窗口，请允许弹出窗口后重试");
                  }
                }}
              >
                <Printer size={15} /> 导出 A4 PDF
              </button>
            </div>
          </div>

          <div className="theme-bar">
            <span>
              <Palette size={15} /> 切换排版样式（换样式不改内容）：
            </span>
            {RESUME_THEMES.map((t) => (
              <button
                key={t.id}
                className={"theme-chip " + (activeResume?.theme === t.id ? "sel" : "")}
                onClick={() => changeTheme(t.id)}
                title={t.desc}
              >
                <i style={{ background: t.accent }} />
                {t.name}
              </button>
            ))}
          </div>

          {activeResume && (
            <div className="resume-studio-grid">
              <div className="resume-side-panel">
                {activeResume.placeholders?.length > 0 && (
                  <div className="placeholder-box">
                    <h4>
                      <AlertCircle size={16} /> 待补真实证据空位（{activeResume.placeholders.length} 处）
                    </h4>
                    <p className="muted">
                      遵循防造假原则，AI 未替你编造数字。你可以点击「在线微调文字」填入真实数据，或一键转为待办去补测：
                    </p>
                    <ul>
                      {activeResume.placeholders.map((ph, idx) => (
                        <li key={idx}>
                          <span>{ph}</span>
                          <button
                            className="link"
                            disabled={busy}
                            onClick={() => placeholderToTask(ph)}
                          >
                            <CalendarPlus size={13} /> 转待办
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeResume.changelog && (
                  <div className="changelog-box">
                    <h4>✨ 本版定制取舍说明</h4>
                    <p className="prose">{activeResume.changelog}</p>
                  </div>
                )}

                {editMode && (
                  <div className="inline-editor-box">
                    <h4>✏️ 在线微调简历要点（实时同步右侧 A4 预览）</h4>
                    <label className="field">
                      <span>姓名 / 求职意向 / 联系方式</span>
                      <input
                        value={activeResume.header.name}
                        placeholder="姓名"
                        onChange={(e) => {
                          const next = structuredClone(activeResume);
                          next.header.name = e.target.value;
                          void commit((d) => {
                            d.resumes = replace(d.resumes, next);
                          });
                        }}
                      />
                      <input
                        value={activeResume.header.targetRole}
                        placeholder="求职意向"
                        onChange={(e) => {
                          const next = structuredClone(activeResume);
                          next.header.targetRole = e.target.value;
                          void commit((d) => {
                            d.resumes = replace(d.resumes, next);
                          });
                        }}
                      />
                      <input
                        value={activeResume.header.contact}
                        placeholder="电话 | 邮箱 | GitHub"
                        onChange={(e) => {
                          const next = structuredClone(activeResume);
                          next.header.contact = e.target.value;
                          void commit((d) => {
                            d.resumes = replace(d.resumes, next);
                          });
                        }}
                      />
                    </label>
                    {(activeResume.sections || []).map((sec) => (
                      <div key={sec.id} className="edit-sec-group">
                        <b>{sec.title}</b>
                        {(sec.entries || []).map((ent) => (
                          <div key={ent.id} className="edit-ent-group">
                            <small>{ent.heading}</small>
                            {(ent.bullets || []).map((b, bIdx) => (
                              <textarea
                                key={bIdx}
                                rows={2}
                                defaultValue={b}
                                onBlur={(e) => {
                                  if (e.target.value !== b) {
                                    updateBulletText(sec.id, ent.id, bIdx, e.target.value);
                                  }
                                }}
                              />
                            ))}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="resume-preview-wrap">
                <ResumePreview resume={activeResume} />
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="panel spaced">
          <Empty icon={FileText} title="还没有生成定制简历版本">
            先在左上方上传现有简历（或使用预置示例经历），然后在右上方点击生成你的第一份通用版或岗位定制版简历。
          </Empty>
        </section>
      )}
    </>
  );
}
