"use client";
import { useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarDays,
  Camera,
  ChartNoAxesColumnIncreasing,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ExternalLink,
  FileSpreadsheet,
  FolderGit2,
  GitBranch,
  Globe,
  GripVertical,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Target,
  Wrench,
} from "lucide-react";
import { postAI } from "../lib/client-ai";
import {
  active,
  dayPlus,
  hours,
  level,
  monday,
  normalizeExperience,
  normalizeJob,
  priorities,
  replan,
  saveJob,
  score,
  short,
  stages,
  stats,
  taskStages,
  uid,
  visibleTasks,
} from "../lib/domain";
import { Empty, Heading, JobName, Match, Stage, Tags, TaskRow, useApp, VerdictPill } from "./shared";

const barColors = ["#7856e1", "#876ae7", "#9882ea", "#aa96ed", "#b7a8ec"];

export function Chart() {
  const { s } = useApp();
  const rows = stats(s).slice(0, 6);
  const base = Math.max(1, active(s).length);
  return rows.length ? (
    <div className="chart" aria-label="技能需求排行">
      {rows.map((v, i) => (
        <div className="bar-row" key={v.name}>
          <span>{v.name}</span>
          <div>
            <i style={{ width: (v.count / base) * 100 + "%", background: barColors[i % barColors.length] }} />
          </div>
          <b>
            {v.count}
            <small> 岗</small>
          </b>
        </div>
      ))}
    </div>
  ) : (
    <Empty title="等待岗位技能数据">导入或搜索岗位 JD 后会自动生成核心能力分布。</Empty>
  );
}

export function Jobs() {
  const { s, today, open, go, commit, toast, busy, handleAIException } = useApp();
  const [q, setQ] = useState("");
  const [dir, setDir] = useState("全部方向");
  const [stage, setStage] = useState("全部");
  const [sort, setSort] = useState("最近更新");

  // Agent Job Discovery & Batch Triage Drawer State
  const [toolTab, setToolTab] = useState(""); // "" | "discover" | "batch"
  const [searchPrompt, setSearchPrompt] = useState("");
  const [batchInput, setBatchInput] = useState("");
  const [linkInput, setLinkInput] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [candidates, setCandidates] = useState([]);
  const [candidateSummary, setCandidateSummary] = useState("");

  const allDirs = ["全部方向", ...new Set(s.jobs.map((j) => j.direction).filter(Boolean))];

  const rows = s.jobs
    .filter(
      (j) =>
        (dir === "全部方向" || j.direction === dir) &&
        (stage === "全部" || j.stage === stage) &&
        [j.company, j.title, j.location, j.direction, j.verdict, ...j.tags.map((t) => t.name)]
          .join(" ")
          .toLowerCase()
          .includes(q.toLowerCase().trim())
    )
    .sort((a, b) =>
      sort === "匹配度优先" ? (score(b, s) ?? -1) - (score(a, s) ?? -1) : b.updated.localeCompare(a.updated)
    );

  async function runDiscover(e) {
    e.preventDefault();
    setAiLoading(true);
    try {
      const res = await postAI("/api/ai/jobs", {
        action: "discover",
        query: searchPrompt,
        profile: s.profile,
        experiences: s.experiences,
        projects: s.projects,
      });
      setCandidates(res.jobs || []);
      setCandidateSummary(res.summary || "");
      if (!(res.jobs || []).length) toast("未检索到公开岗位，可尝试更换关键词或使用批量粘贴初筛");
    } catch (err) {
      handleAIException(err);
    } finally {
      setAiLoading(false);
    }
  }

  async function runBatchOrLink(e) {
    e.preventDefault();
    if (!batchInput.trim() && !linkInput.trim()) {
      toast("请粘贴岗位招聘链接或招聘文本");
      return;
    }
    setAiLoading(true);
    try {
      if (linkInput.trim() && !batchInput.trim()) {
        const res = await postAI("/api/ai/jobs", {
          action: "analyze",
          url: linkInput.trim(),
          profile: s.profile,
          experiences: s.experiences,
          projects: s.projects,
        });
        setCandidates(res.job ? [res.job] : []);
        setCandidateSummary("已从招聘网页链接提取并完成四分类匹配诊断。");
      } else {
        const res = await postAI("/api/ai/jobs", {
          action: "batch_screen",
          rawBatchText: linkInput.trim() ? `${linkInput.trim()}\n${batchInput}` : batchInput,
          profile: s.profile,
          experiences: s.experiences,
          projects: s.projects,
        });
        setCandidates(res.jobs || []);
        setCandidateSummary(res.summary || "");
      }
    } catch (err) {
      handleAIException(err);
    } finally {
      setAiLoading(false);
    }
  }

  async function adoptCandidate(cand, index) {
    const newJob = normalizeJob(
      {
        ...cand,
        id: uid(),
        stage: "关注中",
        added: today,
        updated: new Date().toISOString(),
        include: cand.verdict !== "硬条件不符",
      },
      s.profile,
      today
    );
    const ok = await commit((d) => saveJob(d, newJob, null, today), `已加入「${newJob.company} · ${newJob.title}」`);
    if (ok) {
      setCandidates((prev) => prev.filter((_, idx) => idx !== index));
    }
  }

  return (
    <>
      <div className="pipe-grid">
        {stages.map((v) => (
          <button key={v} className={stage === v ? "sel" : ""} onClick={() => setStage(stage === v ? "全部" : v)}>
            <span>{v}</span>
            <b>{s.jobs.filter((j) => j.stage === v).length}</b>
          </button>
        ))}
      </div>

      <section className="panel agent-bar">
        <div className="spread wrap-gap">
          <div>
            <h3>
              <Sparkles size={17} /> Agent 找岗推荐与批量初筛
            </h3>
            <p className="muted">
              支持按你的专业届别联网检索公开实习岗位，或一次性粘贴微信群/牛客多条招聘信息自动核查硬门槛并分级。
            </p>
          </div>
          <div className="links">
            <button className="secondary" onClick={() => open({ type: "job" })}>
              <Camera size={15} /> 截图识别录入
            </button>
            <button
              className={toolTab === "discover" ? "primary" : "secondary"}
              onClick={() => setToolTab(toolTab === "discover" ? "" : "discover")}
            >
              <Globe size={15} /> 联网搜岗推荐
            </button>
            <button
              className={toolTab === "batch" ? "primary" : "secondary"}
              onClick={() => setToolTab(toolTab === "batch" ? "" : "batch")}
            >
              <Layers size={15} /> 链接抓取 / 批量快筛
            </button>
          </div>
        </div>

        {toolTab === "discover" && (
          <form className="agent-box" onSubmit={runDiscover}>
            <div className="input-row">
              <input
                value={searchPrompt}
                onChange={(e) => setSearchPrompt(e.target.value)}
                placeholder={`输入求职诉求（留空则按档案自动检索：${s.profile.year}届 ${(s.profile.targetDirections || []).join("/")} ${s.profile.targetCities} 实习）`}
              />
              <button className="primary" type="submit" disabled={aiLoading}>
                {aiLoading ? <Loader2 size={16} className="spin" /> : <Search size={16} />}
                {aiLoading ? "正在检索与初筛…" : "开始搜岗"}
              </button>
            </div>
            <small className="muted">
              需在右上角「AI 配置」填入搜索 API Key（支持博查 Bocha / Tavily / Serper）；未配搜索 Key 可使用旁边的「链接抓取 / 批量快筛」。
            </small>
          </form>
        )}

        {toolTab === "batch" && (
          <form className="agent-box" onSubmit={runBatchOrLink}>
            <input
              type="url"
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              placeholder="可选：粘贴公开校招/实习网页链接（http:// 或 https://），自动抓取页面正文"
            />
            <textarea
              rows={4}
              value={batchInput}
              onChange={(e) => setBatchInput(e.target.value)}
              placeholder="或者把微信群、小红书、牛客看到的 1~8 条实习 JD 一股脑粘贴到这里，Agent 会自动拆分岗位、核对毕业届别与出勤要求，并给出海投/定制建议…"
            />
            <div className="spread">
              <small className="muted">若部分招聘网启用了登录或验证码保护，直接复制文字粘贴效果最稳。</small>
              <button className="primary" type="submit" disabled={aiLoading}>
                {aiLoading ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
                {aiLoading ? "AI 正在拆解与四分类诊断…" : "一键智能初筛"}
              </button>
            </div>
          </form>
        )}

        {(candidateSummary || candidates.length > 0) && (
          <div className="candidate-results">
            <div className="spread">
              <b>{candidateSummary || `筛选出 ${candidates.length} 个候选岗位`}</b>
              <button
                className="link"
                onClick={() => {
                  setCandidates([]);
                  setCandidateSummary("");
                }}
              >
                清空结果
              </button>
            </div>
            <div className="cand-grid">
              {candidates.map((c, idx) => (
                <article className="cand-card" key={idx}>
                  <div className="spread">
                    <div>
                      <b>{c.title}</b>
                      <small className="block-sub">
                        {c.company}
                        {c.location ? ` · ${c.location}` : ""} · {c.direction}
                      </small>
                    </div>
                    <VerdictPill verdict={c.verdict} />
                  </div>
                  {c.hardGate && (
                    <div className="gate-box">
                      <AlertTriangle size={14} /> {c.hardGate}
                    </div>
                  )}
                  {c.verdictSummary && <p className="cand-note">{c.verdictSummary}</p>}
                  <Tags list={(c.tags || []).slice(0, 6).map((t) => t.name)} />
                  <div className="spread mt-sm">
                    {c.url ? (
                      <a className="link" href={c.url} target="_blank" rel="noreferrer">
                        原链接 <ExternalLink size={13} />
                      </a>
                    ) : (
                      <span />
                    )}
                    <button className="primary sm-btn" disabled={busy} onClick={() => adoptCandidate(c, idx)}>
                      <Plus size={14} /> 加入岗位库
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="panel flush spaced">
        <div className="tabs">
          {allDirs.map((k) => (
            <button className={dir === k ? "sel" : ""} key={k} onClick={() => setDir(k)}>
              {k}
              <small>{s.jobs.filter((j) => k === "全部方向" || j.direction === k).length}</small>
            </button>
          ))}
        </div>
        <div className="filters">
          <label className="search">
            <Search size={17} />
            <input
              placeholder="搜索公司、岗位、城市或技能"
              aria-label="搜索岗位"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <select aria-label="筛选投递状态" value={stage} onChange={(e) => setStage(e.target.value)}>
            {["全部", ...stages].map((k) => (
              <option key={k} value={k}>
                {k === "全部" ? "全部状态" : k}
              </option>
            ))}
          </select>
          <select aria-label="岗位排序" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option>最近更新</option>
            <option>匹配度优先</option>
          </select>
        </div>

        {rows.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {["岗位 / 公司", "方向与投递判断", "核心要求", "技能匹配", "投递阶段", "联动操作"].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((j) => (
                  <tr key={j.id}>
                    <td>
                      <JobName j={j} />
                      {j.hardGate && <small className="minor gate-warn">⚠ {j.hardGate}</small>}
                      {!j.include && <small className="minor">未纳入技能规划</small>}
                    </td>
                    <td>
                      <div className="tags">
                        <span className="pill blue">{j.direction}</span>
                        {j.verdict && <VerdictPill verdict={j.verdict} />}
                      </div>
                    </td>
                    <td>
                      <div className="tags">
                        <Tags list={j.tags.slice(0, 3).map((t) => t.name)} />
                        {j.tags.length > 3 && (
                          <button className="tag" onClick={() => open({ type: "detail", id: j.id })}>
                            +{j.tags.length - 3}
                          </button>
                        )}
                      </div>
                    </td>
                    <td>
                      <Match j={j} />
                    </td>
                    <td>
                      <Stage j={j} />
                    </td>
                    <td>
                      <div className="row-actions">
                        <button className="link" title="针对该岗位改造现有项目" onClick={() => go("workshop", { jobId: j.id })}>
                          改项目
                        </button>
                        <button className="link" title="针对该岗位生成定制简历" onClick={() => go("resumes", { jobId: j.id })}>
                          改简历
                        </button>
                        <button className="link" title="针对该岗位开启模拟面试" onClick={() => go("interviews", { jobId: j.id })}>
                          练面试
                        </button>
                        <button
                          className="icon-btn"
                          aria-label={"编辑 " + j.company + " 岗位"}
                          onClick={() => open({ type: "job", id: j.id })}
                        >
                          <Pencil size={15} />
                        </button>
                        {j.url && (
                          <a
                            className="icon-btn"
                            aria-label={"打开 " + j.company + " 招聘页"}
                            href={j.url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <ExternalLink size={15} />
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="没有符合筛选条件的岗位"
            action={
              <button
                className="secondary"
                onClick={() => {
                  setQ("");
                  setDir("全部方向");
                  setStage("全部");
                  if (!s.jobs.length) open({ type: "job" });
                }}
              >
                {s.jobs.length ? "重置筛选" : "录入第一份岗位 JD"}
              </button>
            }
          />
        )}
        <div className="panel-foot">
          <span>共 {rows.length} 个岗位（点击岗位名可查看 GetOffer 四分类匹配详情与待核实追问）</span>
          <span>点击右侧「改项目 / 改简历 / 练面试」可带着该岗位上下文一键流转</span>
        </div>
      </section>
    </>
  );
}

function WeekControl() {
  const { week, weekTo, today, busy } = useApp();
  return (
    <div className="week-ctrl">
      <CalendarDays size={17} />
      <b>
        {week.slice(0, 4)} · {short(week)} – {short(dayPlus(week, 6))}
      </b>
      <button disabled={busy} className="icon-btn" aria-label="上一周" onClick={() => weekTo(dayPlus(week, -7))}>
        <ChevronLeft size={16} />
      </button>
      <button disabled={busy} className="icon-btn" aria-label="下一周" onClick={() => weekTo(dayPlus(week, 7))}>
        <ChevronRight size={16} />
      </button>
      {week !== monday(today) && (
        <button className="link" onClick={() => weekTo(today)}>
          回到本周
        </button>
      )}
    </div>
  );
}

export function Workshop() {
  const { s, today, week, day, setDay, open, commit, toast, busy, focusTarget, handleAIException } = useApp();
  const [subTab, setSubTab] = useState("patch"); // "patch" | "schedule" | "skills"
  const [boardMode, setBoardMode] = useState(false);
  const [drag, setDrag] = useState("");

  // Project Patch Generator State
  const [selectedProjId, setSelectedProjId] = useState("");
  const [selectedJobId, setSelectedJobId] = useState("");
  const [customGoal, setCustomGoal] = useState("");
  const [ghInput, setGhInput] = useState("");
  const [ghLoading, setGhLoading] = useState(false);
  const [patchLoading, setPatchLoading] = useState(false);

  const effectiveProjId =
    s.projects.some((p) => p.id === selectedProjId)
      ? selectedProjId
      : s.projects[0]?.id || "";
  const preferredJobId = selectedJobId || focusTarget?.jobId || "";
  const effectiveJobId =
    s.jobs.some((j) => j.id === preferredJobId)
      ? preferredJobId
      : s.jobs[0]?.id || "";

  async function importGithubRepo(e) {
    e.preventDefault();
    if (!ghInput.trim()) return;
    setGhLoading(true);
    try {
      const res = await postAI("/api/ai/project-patch", {
        action: "inspect_repo",
        githubUrl: ghInput.trim(),
      });
      const proj = {
        id: uid(),
        title: res.project.title,
        summary: res.project.summary,
        result: res.project.result,
        skills: res.project.skills || [],
        status: "进行中",
        url: res.project.url,
        demo: "",
        updated: today,
        idea: "",
        repoSnapshot: res.project.repoSnapshot,
        patches: [],
      };
      const ok = await commit((d) => {
        d.projects = [proj, ...d.projects];
      }, `已导入 GitHub 仓库「${proj.title}」`);
      if (ok) {
        setSelectedProjId(proj.id);
        setGhInput("");
      }
    } catch (err) {
      handleAIException(err);
    } finally {
      setGhLoading(false);
    }
  }

  async function generatePatch(e) {
    e.preventDefault();
    const project = s.projects.find((p) => p.id === effectiveProjId);
    const job = s.jobs.find((j) => j.id === effectiveJobId);
    if (!project || !job) {
      toast("请先确保至少有一个现有项目和一份目标岗位 JD");
      return;
    }
    setPatchLoading(true);
    try {
      const res = await postAI("/api/ai/project-patch", {
        action: "generate_patch",
        project,
        job,
        profile: s.profile,
        customGoal,
      });
      await commit((d) => {
        const target = d.projects.find((p) => p.id === project.id);
        if (target) {
          if (res.repoSnapshot && !target.repoSnapshot) target.repoSnapshot = res.repoSnapshot;
          target.patches = [res.patch, ...(target.patches || [])];
          target.updated = today;
        }
      }, "已生成针对目标 JD 的 MVP 增量改造方案！");
      setCustomGoal("");
    } catch (err) {
      handleAIException(err);
    } finally {
      setPatchLoading(false);
    }
  }

  async function schedulePatchSteps(project, patch) {
    if (!patch.steps?.length) return;
    await commit((d) => {
      let cursorDate = today;
      let usedToday = visibleTasks(d)
        .filter((t) => t.date === cursorDate && (t.pinned || !t.auto || t.status !== "待开始"))
        .reduce((a, t) => a + t.minutes, 0);

      for (const st of patch.steps) {
        if (usedToday + st.minutes > d.profile.minutes && usedToday > 0) {
          cursorDate = dayPlus(cursorDate, 1);
          usedToday = visibleTasks(d)
            .filter((t) => t.date === cursorDate && (t.pinned || !t.auto || t.status !== "待开始"))
            .reduce((a, t) => a + t.minutes, 0);
        }
        d.tasks.unshift({
          id: uid(),
          date: cursorDate,
          title: `[${project.title}] ${st.title}`,
          skill: st.skill || "项目改造",
          minutes: st.minutes,
          type: "项目改造",
          detail: `目标岗位：${patch.jobLabel}\n交付产物要求：${st.deliverable}`,
          auto: false,
          pinned: true,
          hidden: false,
          status: "待开始",
          sourceId: patch.id,
        });
        usedToday += st.minutes;
      }
      replan(d, today);
    }, `已将 ${patch.steps.length} 个改造步骤排入冲刺日程`);
    setSubTab("schedule");
  }

  async function syncPatchToExperience(project, patch) {
    const exp = normalizeExperience(
      {
        id: uid(),
        kind: "项目经历",
        title: `${project.title}（${patch.title}）`,
        role: "独立/核心改造开发",
        period: today.slice(0, 7).replace("-", "."),
        context: `${project.summary}\n改造动因：${patch.why}`,
        actions: `${patch.architectureDiff}\n核心实施：${(patch.steps || []).map((st) => st.title).join("；")}`,
        challenges: `验收与边界要求：${patch.acceptance}`,
        results: patch.resumeBulletPreview || project.result,
        reflection: "",
        skills: [
          ...new Set([...(project.skills || []), ...(patch.steps || []).map((st) => st.skill).filter(Boolean)]),
        ].slice(0, 12),
        followUps: ["请将结果中的 [待补：...] 替换为你实际跑通后的真实测试指标或产物截图记录。"],
        updated: today,
      },
      today
    );
    await commit((d) => {
      d.experiences = [exp, ...d.experiences];
      const p = d.projects.find((x) => x.id === project.id);
      const pt = p?.patches?.find((x) => x.id === patch.id);
      if (pt) pt.syncedToExp = true;
    }, "已沉淀入「真实经历库」，现在可去定制简历室直接选用！");
  }

  // Tasks & Skills computations
  const tasks = visibleTasks(s);
  const byDate = (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);
  const weekRows = tasks.filter((t) => t.date >= week && t.date <= dayPlus(week, 6)).sort(byDate);
  const dayItems = tasks.filter((t) => t.date === day).sort(byDate);
  const moveTask = (id, status) =>
    commit((d) => {
      const x = d.tasks.find((t) => t.id === id);
      if (x) x.status = status;
    }, "任务状态已更新");

  const skillRows = stats(s);
  const prioritySkills = priorities(s);
  const activeJobCount = active(s).length;

  return (
    <>
      <div className="sub-nav">
        <button className={subTab === "patch" ? "sel" : ""} onClick={() => setSubTab("patch")}>
          <Wrench size={16} /> 旧项目按 JD 增量改造
        </button>
        <button className={subTab === "schedule" ? "sel" : ""} onClick={() => setSubTab("schedule")}>
          <CalendarDays size={16} /> 冲刺日程与行动看板
        </button>
        <button className={subTab === "skills" ? "sel" : ""} onClick={() => setSubTab("skills")}>
          <ChartNoAxesColumnIncreasing size={16} /> 岗位技能缺口矩阵
        </button>
      </div>

      {subTab === "patch" && (
        <>
          <div className="pair">
            <section className="panel">
              <Heading
                icon={GitBranch}
                action={
                  <button className="link" onClick={() => open({ type: "project" })}>
                    <Plus size={15} /> 手动录入项目
                  </button>
                }
              >
                第一步：导入你手头现有的项目
              </Heading>
              <p className="muted sub">
                输入公开 GitHub 仓库链接，自动读取代码目录结构、依赖清单与 README；没有代码仓库的课程/产品/运营项目也可点击右上角手动录入。
              </p>
              <form className="input-row mt" onSubmit={importGithubRepo}>
                <input
                  value={ghInput}
                  onChange={(e) => setGhInput(e.target.value)}
                  placeholder="https://github.com/用户名/项目仓库名"
                />
                <button className="secondary" type="submit" disabled={ghLoading || !ghInput.trim()}>
                  {ghLoading ? <Loader2 size={15} className="spin" /> : <GitBranch size={15} />}
                  {ghLoading ? "读取仓库中…" : "读取 GitHub"}
                </button>
              </form>

              <div className="proj-mini-list mt">
                {s.projects.map((p) => (
                  <div
                    key={p.id}
                    className={"proj-mini " + (p.id === effectiveProjId ? "active" : "")}
                    onClick={() => setSelectedProjId(p.id)}
                  >
                    <div className="spread">
                      <b>{p.title}</b>
                      <div className="links">
                        {p.repoSnapshot && <span className="pill green">已读源码树</span>}
                        <span className="pill neutral">{p.status}</span>
                        <button
                          className="icon-btn"
                          aria-label={`编辑 ${p.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            open({ type: "project", id: p.id });
                          }}
                        >
                          <Pencil size={14} />
                        </button>
                      </div>
                    </div>
                    <p className="clamp-2">{p.summary}</p>
                    <Tags list={(p.skills || []).slice(0, 6)} />
                  </div>
                ))}
                {!s.projects.length && <Empty title="还没有现有项目">导入 GitHub 仓库或手动录入一个课程大作业/半成品项目。</Empty>}
              </div>
            </section>

            <section className="panel">
              <Heading icon={Sparkles}>第二步：选定目标 JD 生成「MVP 增量补丁」</Heading>
              <p className="muted sub">
                不推倒重来！Agent 对照你的现有项目与目标岗位 JD，设计 3~7 天内可落地、能直接写进简历并经得起面试追问的高价值新增模块。
              </p>
              <form className="form-stack mt" onSubmit={generatePatch}>
                <label className="field">
                  <span>选择要改造的现有项目</span>
                  <select value={effectiveProjId} onChange={(e) => setSelectedProjId(e.target.value)}>
                    {s.projects.length ? (
                      s.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title}
                        </option>
                      ))
                    ) : (
                      <option value="">请先在左侧添加项目</option>
                    )}
                  </select>
                </label>

                <label className="field">
                  <span>选择要对标的目标岗位 JD</span>
                  <select value={effectiveJobId} onChange={(e) => setSelectedJobId(e.target.value)}>
                    {s.jobs.length ? (
                      s.jobs.map((j) => (
                        <option key={j.id} value={j.id}>
                          {j.company} · {j.title}（{j.direction}）
                        </option>
                      ))
                    ) : (
                      <option value="">请先在岗位库导入 JD</option>
                    )}
                  </select>
                </label>

                <label className="field">
                  <span>附加改造偏好（选填）</span>
                  <input
                    value={customGoal}
                    onChange={(e) => setCustomGoal(e.target.value)}
                    placeholder="例如：我只有 4 天备战时间，希望重点补齐评测集或高并发缓存设计…"
                  />
                </label>

                <button
                  className="primary"
                  type="submit"
                  disabled={patchLoading || !s.projects.length || !s.jobs.length}
                >
                  {patchLoading ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
                  {patchLoading ? "正在结合项目架构与 JD 设计改造方案…" : "生成 MVP 增量改造方案"}
                </button>
              </form>
            </section>
          </div>

          <section className="panel spaced">
            <Heading icon={FolderGit2}>已生成的项目增量改造方案库</Heading>
            {s.projects.some((p) => p.patches?.length) ? (
              <div className="patch-list">
                {s.projects.flatMap((proj) =>
                  (proj.patches || []).map((pt) => (
                    <article className="patch-card" key={pt.id}>
                      <div className="rec-head">
                        <span className="pill violet">{proj.title}</span>
                        <ArrowUpRight size={15} />
                        <span className="pill blue">对标：{pt.jobLabel}</span>
                        <h3>{pt.title}</h3>
                      </div>

                      <div className="patch-grid">
                        <div className="patch-block">
                          <h4>🎯 为什么加这块最有效</h4>
                          <p className="prose">{pt.why}</p>
                          <h4 className="mt">🧩 具体模块 / 文件改造路径</h4>
                          <p className="prose">{pt.architectureDiff}</p>
                        </div>

                        <div className="patch-block">
                          <h4>📋 分步实施与交付产物</h4>
                          <ol className="step-list">
                            {(pt.steps || []).map((st, idx) => (
                              <li key={idx}>
                                <b>
                                  {st.title} <small>({st.minutes} 分钟 · {st.skill})</small>
                                </b>
                                <span>产物：{st.deliverable}</span>
                              </li>
                            ))}
                          </ol>
                          <h4 className="mt">✅ 防追问验收标准</h4>
                          <p className="prose">{pt.acceptance}</p>
                        </div>
                      </div>

                      {pt.resumeBulletPreview && (
                        <div className="bullet-preview">
                          <b>📄 改造完成后可写入简历的 STAR 预览（未实测指标保留待补空位）：</b>
                          <p>{pt.resumeBulletPreview}</p>
                        </div>
                      )}

                      <div className="links mt">
                        <button
                          className="primary sm-btn"
                          disabled={busy}
                          onClick={() => schedulePatchSteps(proj, pt)}
                        >
                          <CalendarDays size={14} /> 一键排入冲刺日程
                        </button>
                        <button
                          className="secondary sm-btn"
                          disabled={busy}
                          onClick={() => syncPatchToExperience(proj, pt)}
                        >
                          <Check size={14} />
                          {pt.syncedToExp ? "再次同步至经历库" : "已完成改造 · 沉淀入真实经历库"}
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </div>
            ) : (
              <Empty icon={Wrench} title="还没有生成增量改造方案">
                在上方选择一个现有项目与目标岗位 JD，几秒钟即可获得贴合该岗位招聘要求的定制升级蓝图。
              </Empty>
            )}
          </section>
        </>
      )}

      {subTab === "schedule" && (
        <>
          <div className="view-tools">
            <WeekControl />
            <div className="links">
              <span className="meta">
                <Clock3 size={15} /> 每日备战预算 {hours(s.profile.minutes)} 小时
              </span>
              <button className="secondary sm-btn" onClick={() => setBoardMode(!boardMode)}>
                {boardMode ? "切换为周日程视图" : "切换为三列看板"}
              </button>
              <button className="primary sm-btn" onClick={() => open({ type: "task", date: day })}>
                <Plus size={15} /> 新增任务
              </button>
            </div>
          </div>

          {boardMode ? (
            <div className="kanban">
              {taskStages.map((k, i) => {
                const cards = weekRows.filter((t) => t.status === k);
                return (
                  <section
                    key={k}
                    className={"kan-col k" + i + (drag === k ? " over" : "")}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDrag(k);
                    }}
                    onDragLeave={() => setDrag("")}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDrag("");
                      const id = e.dataTransfer.getData("text/plain");
                      if (tasks.some((t) => t.id === id)) void moveTask(id, k);
                    }}
                  >
                    <div className="col-head">
                      <i />
                      {k}
                      <small>{cards.length}</small>
                    </div>
                    {cards.map((t) => (
                      <article
                        className="task-card"
                        key={t.id}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}
                        onDragEnd={() => setDrag("")}
                      >
                        <div className="spread">
                          <span className={"pill " + ["violet", "blue", "green"][i]}>{t.type} · {t.skill || "备战"}</span>
                          <GripVertical size={15} />
                        </div>
                        <button className="card-title" onClick={() => open({ type: "task", id: t.id })}>
                          {t.title}
                        </button>
                        <p className="meta">
                          <CalendarDays size={13} />
                          {short(t.date)}　<Clock3 size={13} />
                          {t.minutes} 分钟
                        </p>
                        <select
                          aria-label={t.title + " 状态"}
                          value={t.status}
                          disabled={busy}
                          onChange={(e) => void moveTask(t.id, e.target.value)}
                        >
                          {taskStages.map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      </article>
                    ))}
                    {!cards.length && <div className="kan-empty">本周暂无{k}任务</div>}
                  </section>
                );
              })}
            </div>
          ) : (
            <section className="panel">
              <div className="week-strip">
                {["周一", "周二", "周三", "周四", "周五", "周六", "周日"].map((v, i) => {
                  const d = dayPlus(week, i);
                  const m = weekRows.filter((t) => t.date === d).reduce((a, t) => a + t.minutes, 0);
                  return (
                    <button key={d} className={d === day ? "sel" : ""} aria-pressed={d === day} onClick={() => setDay(d)}>
                      <small>{d === today ? "今天" : v}</small>
                      <b>{Number(d.slice(-2))}</b>
                      <span>{m ? hours(m) + " h" : "—"}</span>
                    </button>
                  );
                })}
              </div>
              <Heading
                icon={CalendarDays}
                action={
                  <button className="link" onClick={() => open({ type: "task", date: day })}>
                    <Plus size={15} /> 在当日添加任务
                  </button>
                }
              >
                {short(day)} 冲刺安排
              </Heading>
              <p className="muted sub">
                {dayItems.length} 项任务 · 计划 {hours(dayItems.reduce((a, t) => a + t.minutes, 0))} 小时 · 已完成{" "}
                {hours(dayItems.filter((t) => t.status === "已完成").reduce((a, t) => a + t.minutes, 0))} 小时
              </p>
              {dayItems.map((t) => (
                <TaskRow t={t} key={t.id} />
              ))}
              {!dayItems.length && <Empty title="这一天还没有安排任务" />}
            </section>
          )}
        </>
      )}

      {subTab === "skills" && (
        <>
          <div className="pair">
            <section className="panel">
              <Heading icon={ChartNoAxesColumnIncreasing}>目标岗位需求频次排行</Heading>
              <p className="muted sub">统计当前纳入规划的 {activeJobCount} 份目标 JD 中的技能覆盖情况</p>
              <Chart />
            </section>
            <section className="panel">
              <Heading icon={Target}>最高优待补齐能力</Heading>
              <p className="muted sub">综合核心要求权重、出现频次与你当前的个人熟练度</p>
              {prioritySkills.slice(0, 4).map((t, i) => (
                <div className="priority" key={t.name}>
                  <i>{i + 1}</i>
                  <div>
                    <b>{t.name}</b>
                    <small>{t.companies.join("、")}</small>
                  </div>
                  <span className="pill violet">{t.count} 个岗位</span>
                </div>
              ))}
              {!prioritySkills.length && <Empty title="当前所有已识别技能均已覆盖" />}
            </section>
          </div>

          <section className="panel flush">
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>能力 / 技术点</th>
                    <th>目标岗位覆盖</th>
                    <th>核心要求 / 加分项</th>
                    <th>我的当前水平（修改后自动更新计划）</th>
                  </tr>
                </thead>
                <tbody>
                  {skillRows.map((t) => (
                    <tr key={t.name}>
                      <td>
                        <b>{t.name}</b>
                      </td>
                      <td>
                        {t.count} / {activeJobCount} 岗
                      </td>
                      <td>
                        {t.core} 核心 / {t.count - t.core} 加分
                      </td>
                      <td>
                        <select
                          aria-label={t.name + " 熟练度"}
                          value={level(s, t.name)}
                          disabled={busy}
                          onChange={(e) => {
                            const v = +e.target.value;
                            void commit((d) => {
                              d.profile.levels[t.name] = v;
                              replan(d, today);
                            }, `已更新「${t.name}」熟练度并重算备战计划`);
                          }}
                        >
                          {["待学习", "有基础", "可独立实践"].map((k, i) => (
                            <option key={k} value={i}>
                              {k}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!skillRows.length && <Empty icon={FileSpreadsheet} title="导入目标岗位 JD 后自动展示能力矩阵" />}
          </section>
        </>
      )}
    </>
  );
}
