"use client";
import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpenCheck,
  BriefcaseBusiness,
  Camera,
  Check,
  CheckCircle2,
  ExternalLink,
  FolderGit2,
  GitBranch,
  GraduationCap,
  ImagePlus,
  KeyRound,
  ListChecks,
  Loader2,
  Pencil,
  PlugZap,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { buildAIHeaders, LLM_PRESETS, loadAISettings, postAI, saveAISettings } from "../lib/client-ai";
import { imageFilesFromClipboard, makeVisionTestImage, screenshotToDataUrls } from "../lib/image-tools";
import {
  buildLocalAlignment,
  cleanUrl,
  directions,
  expKinds,
  hours,
  names,
  normalizeExperience,
  parseJD,
  plan,
  priorities,
  projectStages,
  replace,
  replan,
  saveJob,
  skillNames,
  stages,
  tagJD,
  taskStages,
  uid,
  verdicts,
  visibleTasks,
} from "../lib/domain";
import { Mark, Match, Stage, Tags, useApp, VerdictPill } from "./shared";

function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

function Footer({ remove, title = "保存", busyOverride = false }) {
  const { busy, close } = useApp();
  const locked = busy || busyOverride;
  return (
    <div className="form-foot">
      {remove && (
        <button className="del" type="button" disabled={locked} onClick={remove}>
          <Trash2 size={15} />
          删除
        </button>
      )}
      <i />
      <button className="secondary" disabled={locked} type="button" onClick={close}>
        取消
      </button>
      <button className="primary" disabled={locked} type="submit">
        {locked ? "处理中…" : title}
      </button>
    </div>
  );
}

const emptyJob = {
  jd: "",
  company: "",
  title: "",
  location: "",
  url: "",
  direction: directions[0],
  requirements: "",
  tagText: "",
  stage: stages[0],
  deadline: "",
  include: true,
  verdict: "",
  verdictSummary: "",
  hardGate: "",
  alignment: { direct: [], transferable: [], toVerify: [], gaps: [], verifyQuestions: [] },
};

function JobForm({ id }) {
  const { s, today, open, close, commit, toast } = useApp();
  const old = s.jobs.find((j) => j.id === id);
  const [v, set] = useState(
    old ? { ...old, tagText: (old.tags || []).map((x) => x.name).join("、") } : { ...emptyJob }
  );
  const [screenshots, setScreenshots] = useState([]); // Array<{ id, name, dataUrls }>
  const [dragOver, setDragOver] = useState(false);
  const [err, setErr] = useState("");
  const [errCode, setErrCode] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeHint, setAnalyzeHint] = useState("");
  const shotInputRef = useRef(null);
  const prev = useRef(parseJD(old?.jd || "", s.profile));
  const change = (key, value) => set((f) => ({ ...f, [key]: value }));

  function extractLocal(raw, force = false) {
    const p = parseJD(raw, s.profile);
    const last = prev.current;
    prev.current = p;
    set((f) => {
      const next = { ...f, jd: raw };
      for (const key of ["company", "title", "location", "url", "direction", "requirements", "deadline", "hardGate"]) {
        const available = !f[key] || f[key] === last[key] || (!f.jd && key === "direction");
        if ((force || available) && (p[key] || !f.jd || f[key] === last[key])) next[key] = p[key];
      }
      const edited = names(f.tagText);
      const add = edited.filter((n) => !last.tags.some((t) => t.name === n));
      const removed = last.tags.filter((t) => !edited.includes(t.name)).map((t) => t.name);
      next.tagText = (
        force
          ? p.tags.map((t) => t.name)
          : [...new Set([...p.tags.filter((t) => !removed.includes(t.name)).map((t) => t.name), ...add])]
      ).join("、");
      return next;
    });
  }

  async function runAIDiagnosis(overrideImages = null) {
    const activeImages = overrideImages ?? screenshots.flatMap((x) => x.dataUrls);
    if (!activeImages.length && !v.jd.trim() && !v.url.trim()) {
      setErr("请先上传/粘贴岗位截图、粘贴招聘 JD 文本，或填入公开岗位链接。");
      setErrCode("");
      return;
    }
    setErr("");
    setErrCode("");
    setAnalyzing(true);
    setAnalyzeHint(activeImages.length ? "正在读取截图文字并进行四分类匹配诊断…" : "AI 正在解析 JD 与四分类匹配诊断…");
    try {
      const res = await postAI("/api/ai/jobs", {
        action: "analyze",
        images: activeImages,
        jdText: v.jd,
        url: v.url,
        direction: v.direction,
        profile: s.profile,
        experiences: s.experiences,
        projects: s.projects,
      });
      const j = res.job;
      set((f) => ({
        ...f,
        company: j.company || f.company,
        title: j.title || f.title,
        location: j.location || f.location,
        direction: j.direction || f.direction,
        url: j.url || f.url,
        jd: j.jd || f.jd,
        requirements: j.requirements || f.requirements,
        deadline: j.deadline || f.deadline,
        tagText: (j.tags || []).map((t) => t.name).join("、") || f.tagText,
        hardGate: j.hardGate || "",
        verdict: j.verdict || "",
        verdictSummary: j.verdictSummary || "",
        alignment: j.alignment || f.alignment,
      }));
      toast(activeImages.length ? "已从截图提取 JD 并完成四分类匹配诊断！" : "已完成 AI 提取与 GetOffer 四分类匹配诊断！");
    } catch (e) {
      const msg = e?.message || "AI 识别失败，请稍后重试。";
      setErr(msg);
      setErrCode(e?.code || "");
      toast(msg);
    } finally {
      setAnalyzing(false);
      setAnalyzeHint("");
    }
  }

  async function ingestScreenshotFiles(files) {
    const list = Array.from(files || []).filter((f) => String(f.type || "").startsWith("image/"));
    if (!list.length) return;
    setErr("");
    setErrCode("");
    setAnalyzing(true);
    setAnalyzeHint("正在压缩处理截图…");
    try {
      const added = [];
      for (const file of list.slice(0, 4)) {
        const dataUrls = await screenshotToDataUrls(file);
        added.push({
          id: uid(),
          name: file.name || "剪贴板截图.jpg",
          dataUrls,
        });
      }
      const merged = [...screenshots, ...added].slice(0, 6);
      setScreenshots(merged);
      const allDataUrls = merged.flatMap((x) => x.dataUrls).slice(0, 8);
      await runAIDiagnosis(allDataUrls);
    } catch (e) {
      setAnalyzing(false);
      setAnalyzeHint("");
      const msg = e?.message || "读取截图失败";
      setErr(msg);
      toast(msg);
    }
  }

  function handlePaste(e) {
    const imgFiles = imageFilesFromClipboard(e);
    if (imgFiles.length > 0) {
      e.preventDefault();
      void ingestScreenshotFiles(imgFiles);
    }
  }

  const input = (key, label, opts = {}) => (
    <Field label={label} hint={opts.hint}>
      <input
        name={key}
        type={opts.type || "text"}
        value={v[key] || ""}
        onChange={(e) => change(key, e.target.value)}
        required={opts.required}
        maxLength={opts.max || 3000}
        placeholder={opts.placeholder}
      />
    </Field>
  );

  async function submit(e) {
    e.preventDefault();
    setErr("");
    setErrCode("");
    if (!v.company.trim() || !v.title.trim() || !v.jd.trim()) {
      setErr("请补充公司、岗位名称和 JD 原文（若已选截图，请先等待或点击「识别截图」提取文字）。");
      return;
    }
    if (v.url && !cleanUrl(v.url)) {
      setErr("投递链接应以 http:// 或 https:// 开头。");
      return;
    }
    const at = new Date().toISOString();
    const known = tagJD(v.jd + "\n" + v.requirements);
    const { tagText, ...fields } = v;
    const j = {
      ...fields,
      id: old?.id || uid(),
      company: v.company.trim(),
      title: v.title.trim(),
      direction: v.direction.trim() || "通用实习岗位",
      jd: v.jd.trim(),
      url: cleanUrl(v.url),
      requirements: v.requirements.trim() || v.jd.trim(),
      tags: names(tagText).map((name) => known.find((t) => t.name === name) || { name, optional: false, group: "" }),
      added: old?.added || today,
      updated: at,
      source: screenshots.length ? "截图识别" : old && old.jd === v.jd && old.url === v.url ? old.source : "个人录入",
      history: [...(old?.history || []), ...((old?.stage || stages[0]) !== v.stage ? [{ at, stage: v.stage }] : [])],
    };
    if (await commit((d) => saveJob(d, j, old, today), "岗位已保存，备战计划已同步更新")) close();
  }

  return (
    <form onSubmit={submit} onPaste={handlePaste}>
      <div className="form-body">
        <div
          className={"shot-dropzone " + (dragOver ? "over" : "")}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (!analyzing) void ingestScreenshotFiles(e.dataTransfer?.files);
          }}
        >
          <input
            ref={shotInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            multiple
            style={{ display: "none" }}
            onChange={(e) => {
              const files = e.target.files;
              e.target.value = "";
              void ingestScreenshotFiles(files);
            }}
          />
          <div className="shot-head">
            <span className="shot-icon">
              <Camera size={19} />
            </span>
            <div>
              <b>直接识别招聘截图（支持手机长截图、多图与 Ctrl+V 直接粘贴）</b>
              <small>截完图后直接按 Ctrl+V，或点击右侧按钮上传图片，AI 会自动提取 JD 原文并完成匹配诊断</small>
            </div>
            <button
              type="button"
              className="secondary sm-btn"
              disabled={analyzing}
              onClick={() => shotInputRef.current?.click()}
            >
              <ImagePlus size={15} /> 上传截图
            </button>
          </div>

          {screenshots.length > 0 && (
            <div className="shot-thumbs">
              {screenshots.map((sh) => (
                <div className="shot-thumb" key={sh.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sh.dataUrls[0]} alt={sh.name} />
                  <span>
                    {sh.name}
                    {sh.dataUrls.length > 1 ? ` (${sh.dataUrls.length}段长图)` : ""}
                  </span>
                  <button
                    type="button"
                    aria-label={`移除 ${sh.name}`}
                    disabled={analyzing}
                    onClick={() => setScreenshots((prevList) => prevList.filter((x) => x.id !== sh.id))}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="link"
                disabled={analyzing}
                onClick={() => runAIDiagnosis()}
              >
                <Sparkles size={13} /> 重新识别截图
              </button>
            </div>
          )}
        </div>

        <div className="jd-box">
          <Field label="招聘 JD 原文（识别截图后自动填入，也可直接粘贴文字或填下方链接）" hint="粘贴文字即刻本地提取基础信息；点击「AI 深度诊断」可跨行业提取技能并生成四分类匹配结论。">
            <textarea
              required
              rows={5}
              maxLength={40000}
              value={v.jd}
              placeholder={"粘贴任意行业或技术岗位的招聘信息（若上方上传或 Ctrl+V 粘贴了截图，识别出的原文会自动填到这里）…"}
              onChange={(e) => extractLocal(e.target.value)}
            />
          </Field>
          <div className="links mt-sm">
            <button type="button" className="primary sm-btn" disabled={analyzing} onClick={() => runAIDiagnosis()}>
              {analyzing ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
              {analyzing ? analyzeHint || "AI 正在诊断…" : "AI 深度识别与匹配诊断"}
            </button>
            <button
              type="button"
              className="link"
              disabled={!v.jd.trim() || analyzing}
              onClick={() => {
                extractLocal(v.jd, true);
                toast("已按本地规则重新识别基础字段");
              }}
            >
              本地快速重识别
            </button>
          </div>
        </div>

        {err && (
          <div className="gate-box">
            <AlertTriangle size={16} />
            <div style={{ flex: 1 }}>
              <span>{err}</span>
              {["MISSING_API_KEY", "VISION_NOT_SUPPORTED", "AUTH_FAILED", "MODEL_NOT_FOUND"].includes(errCode) && (
                <div className="mt-sm">
                  <button type="button" className="secondary sm-btn" onClick={() => open({ type: "settings" })}>
                    <KeyRound size={13} /> 打开 AI 与识图模型配置
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {v.verdict && (
          <div className="info-banner">
            <VerdictPill verdict={v.verdict} />
            <span>{v.verdictSummary || "已完成岗位匹配评估"}</span>
          </div>
        )}
        {v.hardGate && (
          <div className="gate-box">
            <AlertTriangle size={15} /> {v.hardGate}
          </div>
        )}

        <div className="form-grid">
          {input("company", "公司名称", { required: true, max: 180 })}
          {input("title", "岗位名称", { required: true, max: 180 })}
        </div>
        {input("url", "投递或来源链接（选填）", { type: "url", placeholder: "https://" })}
        <div className="form-grid">
          <Field label="岗位方向（支持选择或直接输入任意行业岗位）">
            <input
              list="direction-presets"
              value={v.direction}
              onChange={(e) => change("direction", e.target.value)}
              placeholder="如：后端开发 / 产品经理 / 金融投研"
              required
            />
            <datalist id="direction-presets">
              {directions.map((k) => (
                <option key={k} value={k} />
              ))}
            </datalist>
          </Field>
          {input("location", "工作地点", { placeholder: "城市或远程", max: 180 })}
        </div>
        <Field label="核心岗位要求">
          <textarea
            rows={3}
            maxLength={40000}
            value={v.requirements}
            onChange={(e) => change("requirements", e.target.value)}
          />
        </Field>
        {input("tagText", "核心能力 / 技能标签", { hint: "以顿号或逗号分隔，支持技术栈、产品方法论或行业能力词。" })}
        <div className="form-grid">
          <Field label="当前投递阶段">
            <select value={v.stage} onChange={(e) => change("stage", e.target.value)}>
              {stages.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </Field>
          <Field label="投递建议结论">
            <select value={v.verdict || ""} onChange={(e) => change("verdict", e.target.value)}>
              {verdicts.map((k) => (
                <option key={k} value={k}>
                  {k || "暂未标注"}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="form-grid">
          {input("deadline", "截止日期（选填）", { type: "date" })}
          <label className="switch mt">
            <input type="checkbox" checked={v.include} onChange={(e) => change("include", e.target.checked)} />
            纳入能力统计与备战计划
          </label>
        </div>
      </div>
      <Footer
        busyOverride={analyzing}
        title={old ? "保存岗位更新" : "保存岗位"}
        remove={
          old
            ? () =>
                open({
                  type: "confirm",
                  message: `移除「${old.company} · ${old.title}」？`,
                  action: () => commit((d) => saveJob(d, null, old, today), "岗位已移除"),
                })
            : undefined
        }
      />
    </form>
  );
}

function Detail({ id }) {
  const { s, today, open, close, go, commit, toast, handleAIException } = useApp();
  const [diagnosing, setDiagnosing] = useState(false);
  const [verifyNote, setVerifyNote] = useState("");
  const j = s.jobs.find((v) => v.id === id);
  if (!j) return <p className="form-body">岗位已移除。</p>;

  const align = buildLocalAlignment(j, s);

  async function refreshAIDiagnosis() {
    setDiagnosing(true);
    try {
      const res = await postAI("/api/ai/jobs", {
        action: "analyze",
        jdText: j.jd,
        url: j.url,
        direction: j.direction,
        profile: s.profile,
        experiences: s.experiences,
        projects: s.projects,
      });
      const out = res.job;
      await commit((d) => {
        const updated = {
          ...j,
          direction: out.direction || j.direction,
          tags: out.tags?.length ? out.tags : j.tags,
          hardGate: out.hardGate,
          verdict: out.verdict,
          verdictSummary: out.verdictSummary,
          alignment: out.alignment,
          updated: new Date().toISOString(),
        };
        saveJob(d, updated, j, today);
      }, "已更新 GetOffer 四分类匹配诊断报告");
    } catch (err) {
      handleAIException(err);
    } finally {
      setDiagnosing(false);
    }
  }

  async function saveVerifyAnswer() {
    if (!verifyNote.trim()) return;
    const exp = normalizeExperience(
      {
        id: uid(),
        kind: "项目经历",
        title: `针对「${j.company} · ${j.title}」补充核实的经历事实`,
        role: "本人亲历补充",
        period: today.slice(0, 7).replace("-", "."),
        context: `回应岗位待核实问题：${(align.verifyQuestions || []).join("；")}`,
        actions: verifyNote.trim(),
        results: "",
        skills: j.tags.slice(0, 4).map((t) => t.name),
        updated: today,
      },
      today
    );
    const ok = await commit((d) => {
      d.experiences = [exp, ...d.experiences];
    }, "补充事实已存入「真实经历库」，可点击「AI 重新诊断」更新匹配结论！");
    if (ok) {
      setVerifyNote("");
      toast("已写入真实经历库");
    }
  }

  return (
    <>
      <div className="form-body">
        <div className="detail-title">
          <Mark job={j} />
          <div>
            <h3>{j.title}</h3>
            <p>
              {j.company}
              {j.location && " · " + j.location}
            </p>
          </div>
        </div>

        <div className="tags">
          <span className="pill blue">{j.direction}</span>
          <Stage j={j} />
          {j.verdict && <VerdictPill verdict={j.verdict} />}
          <button className="link" disabled={diagnosing} onClick={refreshAIDiagnosis}>
            {diagnosing ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />}
            {diagnosing ? "正在深度诊断…" : "AI 四分类深度诊断"}
          </button>
        </div>

        {j.hardGate && (
          <div className="gate-box">
            <AlertTriangle size={15} /> 硬门槛提醒：{j.hardGate}
          </div>
        )}

        <div className="detail-score">
          <div className="spread">
            <b>{j.verdictSummary || "当前技能与经历覆盖度"}</b>
            <Match j={j} />
          </div>
          <small>GetOffer 匹配法不看虚浮总分，重点核查下方四类证据分布。</small>
        </div>

        <div className="align-grid">
          <div className="align-box a-direct">
            <h4>✅ 有直接证据（{align.direct?.length || 0}）</h4>
            {align.direct?.length ? (
              <ul>
                {align.direct.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            ) : (
              <p className="muted">暂未识别到直接匹配的经历证据</p>
            )}
          </div>

          <div className="align-box a-trans">
            <h4>🔄 有可迁移证据（{align.transferable?.length || 0}）</h4>
            {align.transferable?.length ? (
              <ul>
                {align.transferable.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            ) : (
              <p className="muted">点击上方「AI 四分类深度诊断」挖掘可迁移能力</p>
            )}
          </div>

          <div className="align-box a-verify">
            <h4>❓ 待向你核实（{align.toVerify?.length || 0}）</h4>
            {align.toVerify?.length ? (
              <ul>
                {align.toVerify.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            ) : (
              <p className="muted">暂无待核实项</p>
            )}
          </div>

          <div className="align-box a-gap">
            <h4>🚧 明确差距（{align.gaps?.length || 0}）</h4>
            {align.gaps?.length ? (
              <ul>
                {align.gaps.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            ) : (
              <p className="muted">核心技能要求均已覆盖</p>
            )}
          </div>
        </div>

        {align.verifyQuestions?.length > 0 && (
          <div className="jd-box">
            <h4>💬 待核实快速追问（回答后直接存入经历库）</h4>
            <ul className="clean-ul">
              {align.verifyQuestions.map((q, idx) => (
                <li key={idx}>{q}</li>
              ))}
            </ul>
            <textarea
              rows={2}
              className="mt-sm"
              value={verifyNote}
              onChange={(e) => setVerifyNote(e.target.value)}
              placeholder="若你其实做过相关工作，直接用大白话写下你做了什么、结果如何，点击下方按钮补充进经历库…"
            />
            <button type="button" className="secondary sm-btn mt-sm" disabled={!verifyNote.trim()} onClick={saveVerifyAnswer}>
              补充进真实经历库
            </button>
          </div>
        )}

        <section>
          <h4>全部能力标签</h4>
          <Tags list={j.tags.map((t) => t.name + (t.optional ? " · 加分" : ""))} />
        </section>

        <details>
          <summary>查看完整招聘 JD 原文</summary>
          <p className="prose">{j.jd}</p>
        </details>

        <div className="links">
          <button
            className="secondary sm-btn"
            onClick={() => {
              close();
              go("workshop", { jobId: j.id });
            }}
          >
            针对此岗改造项目
          </button>
          <button
            className="secondary sm-btn"
            onClick={() => {
              close();
              go("resumes", { jobId: j.id });
            }}
          >
            针对此岗定制简历
          </button>
          <button
            className="secondary sm-btn"
            onClick={() => {
              close();
              go("interviews", { jobId: j.id });
            }}
          >
            针对此岗模拟面试
          </button>
        </div>

        <p className="source">
          来源 · {j.source}
          {j.deadline && "　截止 " + j.deadline} · 添加于 {j.added}
        </p>
      </div>
      <footer className="form-foot">
        <i />
        <button className="secondary" onClick={() => open({ type: "job", id })}>
          <Pencil size={15} />
          编辑岗位
        </button>
        {j.url && (
          <a className="primary" href={j.url} target="_blank" rel="noreferrer">
            <ExternalLink size={15} />
            打开招聘页
          </a>
        )}
      </footer>
    </>
  );
}

function ExperienceForm({ id }) {
  const { s, today, open, close, commit } = useApp();
  const old = s.experiences.find((e) => e.id === id);
  const [v, set] = useState(
    old
      ? { ...old, skillText: (old.skills || []).join("、") }
      : {
          kind: "项目经历",
          title: "",
          role: "",
          period: "",
          context: "",
          actions: "",
          challenges: "",
          results: "",
          reflection: "",
          skillText: "",
          followUps: [],
        }
  );
  const [err, setErr] = useState("");
  const change = (k, val) => set((p) => ({ ...p, [k]: val }));

  async function submit(e) {
    e.preventDefault();
    setErr("");
    if (!v.title.trim()) {
      setErr("请填写项目、公司或活动名称。");
      return;
    }
    const { skillText, ...rest } = v;
    const item = normalizeExperience(
      {
        ...rest,
        id: old?.id || uid(),
        title: v.title.trim(),
        skills: names(skillText),
        updated: today,
      },
      today
    );
    if (
      await commit((d) => {
        d.experiences = replace(d.experiences, item);
      }, "真实经历已保存")
    ) {
      close();
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="form-body">
        {v.followUps?.length > 0 && (
          <div className="jd-box">
            <h4>💡 学长追问提示（回答这些问题进下方字段，简历就能写得非常扎实）</h4>
            <ul className="clean-ul">
              {v.followUps.map((q, i) => (
                <li key={i}>{q}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="form-grid">
          <Field label="经历类型">
            <select value={v.kind} onChange={(e) => change("kind", e.target.value)}>
              {expKinds.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </Field>
          <Field label="起止时间">
            <input
              value={v.period}
              onChange={(e) => change("period", e.target.value)}
              placeholder="如：2026.06 - 2026.09"
            />
          </Field>
        </div>
        <div className="form-grid">
          <Field label="项目 / 公司 / 组织名称">
            <input
              required
              value={v.title}
              onChange={(e) => change("title", e.target.value)}
              placeholder="如：校园二手书交易与智能检索平台"
            />
          </Field>
          <Field label="本人角色与分工">
            <input
              value={v.role}
              onChange={(e) => change("role", e.target.value)}
              placeholder="如：后端独立开发 / 产品负责人"
            />
          </Field>
        </div>
        <Field label="1. 背景与目标（解决谁的什么问题？原来怎么处理？）">
          <textarea rows={2} value={v.context} onChange={(e) => change("context", e.target.value)} />
        </Field>
        <Field label="2. 我做了什么（本人具体动作、使用的技术/工具或方法）">
          <textarea rows={3} value={v.actions} onChange={(e) => change("actions", e.target.value)} />
        </Field>
        <Field label="3. 卡点与取舍判断（遇到什么难点？比较过哪些备选方案？面试必追问！）">
          <textarea rows={2} value={v.challenges} onChange={(e) => change("challenges", e.target.value)} />
        </Field>
        <Field label="4. 结果与可验证证据（交付物、链接或有来源的真实数据，不编造数字）">
          <textarea rows={2} value={v.results} onChange={(e) => change("results", e.target.value)} />
        </Field>
        <Field label="5. 复盘反思（如果再做一遍会怎样改进？选填）">
          <textarea rows={2} value={v.reflection} onChange={(e) => change("reflection", e.target.value)} />
        </Field>
        <Field label="关联技能标签（以顿号或逗号分隔）">
          <input
            value={v.skillText}
            onChange={(e) => change("skillText", e.target.value)}
            placeholder="Python、FastAPI、需求调研、SQL…"
          />
        </Field>
        {err && <p className="error">{err}</p>}
      </div>
      <Footer
        title="保存进真实经历库"
        remove={
          old
            ? () =>
                open({
                  type: "confirm",
                  message: `从经历库删除「${old.title}」？`,
                  action: () =>
                    commit((d) => {
                      d.experiences = d.experiences.filter((x) => x.id !== old.id);
                    }, "经历已删除"),
                })
            : undefined
        }
      />
    </form>
  );
}

function RecordForm({ dialog }) {
  const { s, today, open, close, commit, handleAIException } = useApp();
  const { id, type, date } = dialog;
  const section = { task: "tasks", project: "projects" }[type];
  const old = s[section].find((x) => x.id === id);

  const defaults =
    type === "task"
      ? {
          title: "",
          date: date || today,
          skill: "",
          minutes: 60,
          status: "待开始",
          type: "自定义",
          detail: "",
          auto: false,
          hidden: false,
          sourceId: "",
        }
      : {
          title: "",
          summary: "",
          result: "",
          status: "进行中",
          url: "",
          demo: "",
          idea: "",
          skills: [],
          repoSnapshot: null,
          patches: [],
        };

  const [v, set] = useState({ ...defaults, ...old, skillText: (old?.skills || []).join("、") });
  const [err, setErr] = useState("");
  const [ghFetching, setGhFetching] = useState(false);
  const change = (k, x) => set((p) => ({ ...p, [k]: x }));

  async function pullGithub() {
    if (!v.url.trim()) return;
    setGhFetching(true);
    try {
      const res = await postAI("/api/ai/project-patch", {
        action: "inspect_repo",
        githubUrl: v.url.trim(),
      });
      set((prev) => ({
        ...prev,
        title: res.project.title || prev.title,
        summary: res.project.summary || prev.summary,
        result: res.project.result || prev.result,
        url: res.project.url || prev.url,
        skillText: (res.project.skills || []).join("、") || prev.skillText,
        repoSnapshot: res.project.repoSnapshot || prev.repoSnapshot,
      }));
    } catch (e) {
      handleAIException(e);
    } finally {
      setGhFetching(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    setErr("");
    if (!v.title.trim()) {
      setErr("请填写名称。");
      return;
    }
    if (type === "project" && [v.url, v.demo].some((x) => x && !cleanUrl(x))) {
      setErr("链接应以 http:// 或 https:// 开头。");
      return;
    }
    const { skillText, ...values } = v;
    const item = { ...values, id: old?.id || uid(), title: v.title.trim() };

    if (type === "task") {
      item.pinned = true;
    }
    if (type === "project") {
      Object.assign(item, {
        skills: names(skillText),
        url: cleanUrl(v.url),
        demo: cleanUrl(v.demo),
        updated: today,
      });
    }
    if (
      await commit((d) => {
        if (type === "task" && old?.auto && old.date !== v.date) {
          d.tasks = replace(d.tasks, { ...old, hidden: true, pinned: true });
          item.id = uid();
          item.auto = false;
        }
        d[section] = replace(d[section], item);
        if (type === "task") {
          replan(d, today);
          if (v.date >= today) plan(d, v.date, today, true);
        }
      }, "记录已保存")
    ) {
      close();
    }
  }

  const remove = old
    ? () =>
        open({
          type: "confirm",
          message: `删除「${old.title}」？`,
          action: () =>
            commit((d) => {
              if (type === "task" && old.auto) {
                d.tasks = replace(d.tasks, { ...old, hidden: true, pinned: true });
              } else {
                d[section] = d[section].filter((t) => t.id !== id);
              }
              if (type === "task") replan(d, today);
            }, "记录已删除"),
        })
    : undefined;

  return (
    <form onSubmit={submit}>
      <div className="form-body">
        {type === "project" && (
          <Field label="代码仓库或项目链接（填公开 GitHub 链接可一键读取结构）">
            <div className="input-row">
              <input
                type="url"
                value={v.url}
                onChange={(e) => change("url", e.target.value)}
                placeholder="https://github.com/用户名/仓库名"
              />
              <button
                type="button"
                className="secondary"
                disabled={ghFetching || !v.url.trim()}
                onClick={pullGithub}
              >
                {ghFetching ? <Loader2 size={15} className="spin" /> : <GitBranch size={15} />}
                读取仓库
              </button>
            </div>
          </Field>
        )}

        <Field label={type === "project" ? "项目名称" : "任务名称"}>
          <input required value={v.title} onChange={(e) => change("title", e.target.value)} />
        </Field>

        {type === "task" ? (
          <>
            <div className="form-grid">
              <Field label="执行日期">
                <input type="date" required value={v.date} onChange={(e) => change("date", e.target.value)} />
              </Field>
              <Field label="预计时长（分钟）">
                <input
                  type="number"
                  required
                  min={10}
                  max={480}
                  value={v.minutes}
                  onChange={(e) => change("minutes", Number(e.target.value))}
                />
              </Field>
            </div>
            <div className="form-grid">
              <Field label="关联技能 / 模块">
                <input value={v.skill} onChange={(e) => change("skill", e.target.value)} />
              </Field>
              <Field label="当前状态">
                <select value={v.status} onChange={(e) => change("status", e.target.value)}>
                  {taskStages.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="具体动作与交付物要求">
              <textarea rows={3} value={v.detail} onChange={(e) => change("detail", e.target.value)} />
            </Field>
          </>
        ) : (
          <>
            <Field label="现有项目架构与已实现内容">
              <textarea
                rows={4}
                value={v.summary}
                onChange={(e) => change("summary", e.target.value)}
                placeholder="描述该项目目前做到了哪一步、用了什么技术或方法论，Agent 会在此基础上为你设计针对不同岗位 JD 的增量改造方案…"
              />
            </Field>
            <div className="form-grid">
              <Field label="项目状态">
                <select value={v.status} onChange={(e) => change("status", e.target.value)}>
                  {projectStages.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
              <Field label="涉及技能 / 工具">
                <input
                  value={v.skillText}
                  onChange={(e) => change("skillText", e.target.value)}
                  placeholder="以顿号分隔"
                />
              </Field>
            </div>
            <Field label="已有交付物与验证记录">
              <textarea
                rows={2}
                value={v.result}
                onChange={(e) => change("result", e.target.value)}
                placeholder="已完成的接口、实验结果、原型或测试指标"
              />
            </Field>
            <Field label="在线演示链接（选填）">
              <input
                type="url"
                value={v.demo}
                onChange={(e) => change("demo", e.target.value)}
                placeholder="https://"
              />
            </Field>
          </>
        )}
        {err && <p className="error">{err}</p>}
      </div>
      <Footer busyOverride={ghFetching} title={type === "project" ? "保存项目" : "保存任务"} remove={remove} />
    </form>
  );
}

function Profile() {
  const { s, today, close, commit } = useApp();
  const [v, set] = useState(structuredClone(s.profile));
  const [customSkill, setCustomSkill] = useState("");
  const [customDir, setCustomDir] = useState("");
  const [err, setErr] = useState("");

  const ls = [
    ...new Set([...Object.keys(v.levels || {}), ...priorities(s).slice(0, 6).map((t) => t.name)]),
  ];

  function toggleDirection(d) {
    const cur = v.targetDirections || [];
    const next = cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d];
    set({ ...v, targetDirections: next });
  }

  async function submit(e) {
    e.preventDefault();
    if (!v.targetDirections?.length) {
      setErr("请至少保留一个意向岗位方向。");
      return;
    }
    const locked = new Map();
    for (const t of visibleTasks(s).filter((t) => t.date >= today && (t.pinned || !t.auto || t.status !== "待开始"))) {
      locked.set(t.date, (locked.get(t.date) || 0) + t.minutes);
    }
    if (
      await commit((d) => {
        d.profile = v;
        replan(d, today);
      }, "求职画像与备战计划已更新")
    ) {
      close();
    }
  }

  const allDirTags = [...new Set([...directions, ...(v.targetDirections || [])])];

  return (
    <form onSubmit={submit}>
      <div className="form-body">
        <div className="profile-banner">
          <GraduationCap />
          <div>
            <b>跨行业实习求职画像</b>
            <small>支持所有技术/互联网岗位及自定义行业方向，用于搜岗初筛、简历表头与硬门槛核查</small>
          </div>
        </div>

        <div className="form-grid">
          <Field label="姓名（用于生成简历表头，选填）">
            <input value={v.name || ""} onChange={(e) => set({ ...v, name: e.target.value })} placeholder="如：张同学" />
          </Field>
          <Field label="联系方式（电话 / 邮箱 / GitHub）">
            <input
              value={v.contact || ""}
              onChange={(e) => set({ ...v, contact: e.target.value })}
              placeholder="138xxxx | xxx@edu.cn | github.com/xxx"
            />
          </Field>
        </div>

        <div className="form-grid">
          <Field label="学校名称">
            <input value={v.school || ""} onChange={(e) => set({ ...v, school: e.target.value })} placeholder="所在高校" />
          </Field>
          <Field label="所学专业（支持任意学科专业）">
            <input
              required
              value={v.major || ""}
              onChange={(e) => set({ ...v, major: e.target.value })}
              placeholder="如：软件工程 / 统计学 / 传播学 / 金融学"
            />
          </Field>
        </div>

        <div className="form-grid">
          <Field label="在读学历">
            <select value={v.degree || "本科"} onChange={(e) => set({ ...v, degree: e.target.value })}>
              {["本科", "硕士", "博士", "专科"].map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </Field>
          <Field label="预计毕业届别">
            <input
              type="number"
              required
              min={2024}
              max={2035}
              value={v.year || ""}
              onChange={(e) => set({ ...v, year: +e.target.value })}
            />
          </Field>
        </div>

        <Field label="目标实习方向（可多选，也可输入其他任意行业岗位）">
          <div className="chips">
            {allDirTags.map((d) => (
              <button
                type="button"
                key={d}
                className={(v.targetDirections || []).includes(d) ? "sel" : ""}
                onClick={() => toggleDirection(d)}
              >
                {d}
              </button>
            ))}
          </div>
          <div className="add-skill mt-sm">
            <input
              value={customDir}
              onChange={(e) => setCustomDir(e.target.value)}
              placeholder="输入其他行业方向（如：游戏策划 / 量化投研 / 快消市场）"
            />
            <button
              type="button"
              className="secondary"
              disabled={!customDir.trim()}
              onClick={() => {
                const val = customDir.trim();
                if (!(v.targetDirections || []).includes(val)) {
                  set({ ...v, targetDirections: [...(v.targetDirections || []), val] });
                }
                setCustomDir("");
              }}
            >
              添加方向
            </button>
          </div>
        </Field>

        <div className="form-grid">
          <Field label="意向实习城市">
            <input
              value={v.targetCities || ""}
              onChange={(e) => set({ ...v, targetCities: e.target.value })}
              placeholder="如：北京 / 上海 / 杭州 / 深圳"
            />
          </Field>
          <Field label="每日备战投入预算">
            <select value={v.minutes} onChange={(e) => set({ ...v, minutes: +e.target.value })}>
              {[90, 120, 150, 180, 210, 240, 300].map((m) => (
                <option key={m} value={m}>
                  每日 {hours(m)} 小时（{m} 分钟）
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="form-grid">
          <Field label="每周可出勤天数">
            <select value={v.daysPerWeek || 4} onChange={(e) => set({ ...v, daysPerWeek: +e.target.value })}>
              {[2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  每周 {n} 天
                </option>
              ))}
            </select>
          </Field>
          <Field label="可连续实习时长">
            <select value={v.monthsAvailable || 3} onChange={(e) => set({ ...v, monthsAvailable: +e.target.value })}>
              {[2, 3, 4, 5, 6, 9, 12].map((m) => (
                <option key={m} value={m}>
                  至少 {m} 个月
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="附加求职诉求（选填，Agent 搜岗与初筛时参考）">
          <input
            value={v.preferences || ""}
            onChange={(e) => set({ ...v, preferences: e.target.value })}
            placeholder="例如：优先找有转正机会的暑期实习，或可远程的初创团队"
          />
        </Field>

        <h4>个人技能与能力熟练度</h4>
        {ls.map((k) => (
          <div className="level-row" key={k}>
            <span>{k}</span>
            <select
              aria-label={k + " 熟练度"}
              value={v.levels[k] || 0}
              onChange={(e) => set({ ...v, levels: { ...v.levels, [k]: +e.target.value } })}
            >
              {["待学习", "有基础", "可独立实践"].map((x, i) => (
                <option key={x} value={i}>
                  {x}
                </option>
              ))}
            </select>
          </div>
        ))}
        <div className="add-skill">
          <input
            placeholder="添加任意专业技能或工具"
            aria-label="添加其他技能"
            maxLength={60}
            list="skill-list"
            value={customSkill}
            onChange={(e) => setCustomSkill(e.target.value)}
          />
          <datalist id="skill-list">
            {skillNames.map((x) => (
              <option key={x} value={x} />
            ))}
          </datalist>
          <button
            type="button"
            className="secondary"
            disabled={!customSkill.trim()}
            onClick={() => {
              const k =
                skillNames.find((x) => x.toLowerCase() === customSkill.trim().toLowerCase()) || customSkill.trim();
              set({ ...v, levels: { ...v.levels, [k]: v.levels[k] ?? 1 } });
              setCustomSkill("");
            }}
          >
            添加
          </button>
        </div>
        {err && <p className="error">{err}</p>}
      </div>
      <Footer title="保存求职画像" />
    </form>
  );
}

function AISettingsModal() {
  const { close, toast, refreshAICaps, serverCaps } = useApp();
  const [cfg, setCfg] = useState(() => loadAISettings());
  const [testing, setTesting] = useState(""); // "" | "llm" | "search"
  const [testResult, setTestResult] = useState(null);

  function applyPreset(p) {
    setCfg((prev) => ({
      ...prev,
      baseUrl: p.baseUrl,
      model: p.model,
      visionModel: p.visionModel ?? prev.visionModel,
    }));
  }

  async function runTest(target) {
    setTesting(target);
    setTestResult(null);
    try {
      const payload =
        target === "vision" ? { target: "vision", image: makeVisionTestImage() } : { target };
      const res = await fetch("/api/ai/ping", {
        method: "POST",
        headers: buildAIHeaders(cfg),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setTestResult({ ok: false, text: data.error || "连接测试未通过" });
      } else if (target === "search") {
        setTestResult({
          ok: true,
          text: `联网搜索（${data.provider}）连接成功！返回 ${data.count} 条测试结果，耗时 ${data.latencyMs}ms`,
        });
      } else if (target === "vision") {
        setTestResult({
          ok: true,
          text: `识图模型（${data.model}）看图成功！识别结果：「${data.reply}」，耗时 ${data.latencyMs}ms`,
        });
      } else {
        setTestResult({
          ok: true,
          text: `大模型（${data.model}）连接成功！密钥来源：${data.keySource === "client" ? "当前浏览器配置" : "服务端默认配置"}，耗时 ${data.latencyMs}ms`,
        });
      }
    } catch (e) {
      setTestResult({ ok: false, text: e?.message || "网络请求失败" });
    } finally {
      setTesting("");
    }
  }

  function handleSave(e) {
    e.preventDefault();
    saveAISettings(cfg);
    refreshAICaps();
    toast("AI 与搜索配置已保存在本地浏览器");
    close();
  }

  return (
    <form onSubmit={handleSave}>
      <div className="form-body">
        <div className="profile-banner">
          <KeyRound />
          <div>
            <b>双模式 AI 与联网搜索配置</b>
            <small>
              既支持在项目 <code>Orbit/.dev.vars</code> 配置服务端默认密钥，也可在下方填入个人密钥覆盖（仅存于你当前浏览器 <code>localStorage</code>，不上传数据库）。
            </small>
          </div>
        </div>

        <div className="caps-row">
          <span className={"pill " + (serverCaps?.hasServerLLMKey ? "green" : "neutral")}>
            服务端默认 LLM Key：{serverCaps?.hasServerLLMKey ? "已配置" : "未配置"}
          </span>
          <span className={"pill " + (serverCaps?.hasServerSearchKey ? "green" : "neutral")}>
            服务端默认搜索 Key：{serverCaps?.hasServerSearchKey ? "已配置" : "未配置"}
          </span>
          <span className={"pill " + (serverCaps?.hasServerGithubToken ? "green" : "neutral")}>
            服务端 GitHub Token：{serverCaps?.hasServerGithubToken ? "已配置" : "未配置（走公开匿名额度）"}
          </span>
        </div>

        <Field label="快捷选择主流 OpenAI 兼容服务商">
          <div className="chips">
            {LLM_PRESETS.map((p) => (
              <button
                type="button"
                key={p.label}
                className={cfg.baseUrl === p.baseUrl ? "sel" : ""}
                onClick={() => applyPreset(p)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </Field>

        <div className="form-grid">
          <Field label="API Base URL" hint={`留空则用服务端默认：${serverCaps?.defaultBaseUrl || "https://api.deepseek.com/v1"}`}>
            <input
              value={cfg.baseUrl}
              onChange={(e) => setCfg({ ...cfg, baseUrl: e.target.value })}
              placeholder="https://api.deepseek.com/v1"
            />
          </Field>
          <Field label="模型名称 (Model)" hint={`留空则用服务端默认：${serverCaps?.defaultModel || "deepseek-chat"}`}>
            <input
              value={cfg.model}
              onChange={(e) => setCfg({ ...cfg, model: e.target.value })}
              placeholder="deepseek-chat / qwen-plus / gpt-4.1-mini"
            />
          </Field>
        </div>

        <Field label="大模型 API Key（本地 BYOK 覆盖）" hint="若服务端 .dev.vars 已配置默认 Key，此处可留空；填入后优先使用此处 Key。">
          <div className="input-row">
            <input
              type="password"
              value={cfg.apiKey}
              onChange={(e) => setCfg({ ...cfg, apiKey: e.target.value })}
              placeholder="sk-..."
            />
            <button type="button" className="secondary" disabled={Boolean(testing)} onClick={() => runTest("llm")}>
              {testing === "llm" ? <Loader2 size={15} className="spin" /> : <PlugZap size={15} />}
              测试大模型
            </button>
          </div>
        </Field>

        <Field
          label="识图视觉模型 (Vision Model，选填 · 用于识别岗位 JD 截图)"
          hint="若主模型本身支持视觉（如 gpt-4.1-mini / gemini-2.5-flash / qwen-vl-max / claude）可留空；若主模型为纯文本（如官方 deepseek-chat），请填同平台支持看图的模型名（如 qwen-vl-plus / glm-4v-plus）。"
        >
          <div className="input-row">
            <input
              value={cfg.visionModel || ""}
              onChange={(e) => setCfg({ ...cfg, visionModel: e.target.value })}
              placeholder={serverCaps?.defaultVisionModel || "留空则复用上方主模型识图"}
            />
            <button type="button" className="secondary" disabled={Boolean(testing)} onClick={() => runTest("vision")}>
              {testing === "vision" ? <Loader2 size={15} className="spin" /> : <Camera size={15} />}
              测试识图
            </button>
          </div>
        </Field>

        <div className="form-grid">
          <Field label="联网搜岗引擎（可选）">
            <select
              value={cfg.searchProvider}
              onChange={(e) => setCfg({ ...cfg, searchProvider: e.target.value })}
            >
              <option value="bocha">博查搜索 (Bocha · 国内直连推荐)</option>
              <option value="tavily">Tavily AI Search</option>
              <option value="serper">Serper (Google Search API)</option>
            </select>
          </Field>
          <Field label="联网搜索 API Key（可选）">
            <div className="input-row">
              <input
                type="password"
                value={cfg.searchApiKey}
                onChange={(e) => setCfg({ ...cfg, searchApiKey: e.target.value })}
                placeholder="未填仍可用链接抓取与批量粘贴初筛"
              />
              <button type="button" className="secondary" disabled={Boolean(testing)} onClick={() => runTest("search")}>
                {testing === "search" ? <Loader2 size={15} className="spin" /> : "测搜索"}
              </button>
            </div>
          </Field>
        </div>

        <Field label="GitHub Personal Access Token（可选，提高读取公开仓库速率上限）">
          <input
            type="password"
            value={cfg.githubToken}
            onChange={(e) => setCfg({ ...cfg, githubToken: e.target.value })}
            placeholder="ghp_...（不填也可匿名读取公开 GitHub 仓库）"
          />
        </Field>

        {testResult && (
          <div className={testResult.ok ? "info-banner" : "gate-box"}>
            {testResult.ok ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            <span>{testResult.text}</span>
          </div>
        )}
      </div>
      <div className="form-foot">
        <button
          type="button"
          className="del"
          onClick={() => {
            const cleared = {
              baseUrl: "",
              apiKey: "",
              model: "",
              visionModel: "",
              searchProvider: "bocha",
              searchApiKey: "",
              githubToken: "",
            };
            setCfg(cleared);
            saveAISettings(cleared);
            refreshAICaps();
            toast("已清除浏览器本地保存的密钥");
          }}
        >
          清空本地密钥
        </button>
        <i />
        <button type="button" className="secondary" onClick={close}>
          取消
        </button>
        <button type="submit" className="primary">
          <Check size={15} /> 保存配置
        </button>
      </div>
    </form>
  );
}

export default function Modal({ dialog }) {
  const { close, busy } = useApp();
  const box = useRef(null);
  const busyRef = useRef(busy);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useEffect(() => {
    const old = document.activeElement;
    const style = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    box.current?.focus();
    const key = (e) => {
      if (e.key === "Escape" && !busyRef.current) close();
      if (e.key === "Tab") {
        const nodes = [
          ...box.current.querySelectorAll("button:not(:disabled),a[href],select,input:not(:disabled),textarea,summary"),
        ];
        if (!nodes.length) return;
        if (e.shiftKey && (document.activeElement === box.current || document.activeElement === nodes[0])) {
          e.preventDefault();
          nodes.at(-1).focus();
        } else if (!e.shiftKey && document.activeElement === nodes.at(-1)) {
          e.preventDefault();
          nodes[0].focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = style;
      document.removeEventListener("keydown", key);
      old?.focus?.();
    };
  }, [close]);

  const t = dialog.type;
  const title = {
    job: dialog.id ? "编辑岗位与 AI 诊断" : "录入岗位 JD",
    detail: "岗位详情与 GetOffer 四分类匹配报告",
    experience: dialog.id ? "编辑真实经历" : "新增 5 段式真实经历",
    task: dialog.id ? "编辑冲刺任务" : "新增冲刺任务",
    project: dialog.id ? "编辑项目" : "录入现有项目",
    profile: "跨行业求职画像与能力档案",
    settings: "AI 模型与联网搜索配置",
    confirm: "确认操作",
  }[t];

  const Icon = {
    job: BriefcaseBusiness,
    detail: BriefcaseBusiness,
    experience: BookOpenCheck,
    task: ListChecks,
    project: FolderGit2,
    profile: GraduationCap,
    settings: KeyRound,
    confirm: Trash2,
  }[t];

  const wide = ["detail", "job", "experience", "profile", "settings"].includes(t);

  return (
    <div
      className="backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) close();
      }}
    >
      <div
        ref={box}
        className={"dialog " + (t === "confirm" ? "compact" : wide ? "wide" : "")}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
      >
        <div className="dialog-head">
          <span>
            <Icon size={20} />
          </span>
          <h2 id="dialog-title">{title}</h2>
          <button className="icon-btn" disabled={busy} aria-label="关闭弹窗" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {t === "job" ? (
          <JobForm id={dialog.id} />
        ) : t === "detail" ? (
          <Detail id={dialog.id} />
        ) : t === "experience" ? (
          <ExperienceForm id={dialog.id} />
        ) : t === "profile" ? (
          <Profile />
        ) : t === "settings" ? (
          <AISettingsModal />
        ) : t === "confirm" ? (
          <>
            <p className="form-body">{dialog.message}</p>
            <div className="form-foot">
              <i />
              <button className="secondary" onClick={close}>
                取消
              </button>
              <button
                className="danger"
                disabled={busy}
                onClick={async () => {
                  if (await dialog.action()) close();
                }}
              >
                确认删除
              </button>
            </div>
          </>
        ) : (
          <RecordForm dialog={dialog} />
        )}
      </div>
    </div>
  );
}
