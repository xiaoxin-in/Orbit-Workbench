"use client";
import {
  ArrowRight,
  BookOpenCheck,
  BriefcaseBusiness,
  CalendarCheck2,
  Clock3,
  FileText,
  GraduationCap,
  Layers,
  ListChecks,
  MapPin,
  MessageSquareQuote,
  Pencil,
  Plus,
  Sparkles,
  Upload,
} from "lucide-react";
import { active, hours, priorities, visibleTasks } from "../lib/domain";
import { Empty, Heading, JobName, Match, Stage, Tags, TaskRow, useApp, VerdictPill } from "./shared";

function Metric({ label, value, unit, foot, icon: Icon, color, page }) {
  const { go } = useApp();
  return (
    <button className={"metric " + color} onClick={() => go(page)}>
      <span className="metric-label">
        <i>
          <Icon size={17} />
        </i>
        {label}
      </span>
      <span className="metric-bottom">
        <strong>
          {value}
          <small>{unit}</small>
        </strong>
        <span>{foot}</span>
      </span>
    </button>
  );
}

export default function Home() {
  const { s, today, go, open } = useApp();
  const ps = priorities(s);
  const tasks = visibleTasks(s);
  const day = tasks.filter((t) => t.date === today).sort((a, b) => a.id.localeCompare(b.id));
  const done = day.filter((t) => t.status === "已完成").length;
  const submitted = s.jobs.filter((j) => ["已投递", "面试中", "已获 Offer"].includes(j.stage)).length;
  const totalPatches = s.projects.reduce((acc, p) => acc + (p.patches?.length || 0), 0);
  const recentJobs = [...s.jobs].sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 4);
  const dirs = s.profile.targetDirections?.length ? s.profile.targetDirections : ["全方向实习备战"];

  return (
    <>
      <section className="hero">
        <div className="hero-image" />
        <div className="hero-copy">
          <span className="hero-kicker">
            <i />
            我的实习主攻方向
          </span>
          <h2>
            {dirs.slice(0, 2).join(" × ")}
            {dirs.length > 2 && <em> +{dirs.length - 2}</em>}
          </h2>
          <div className="hero-meta">
            <span>
              <GraduationCap />
              {s.profile.year} 届 · {s.profile.major || "不限专业"}
            </span>
            <i />
            <span>
              <CalendarCheck2 />
              每周 {s.profile.daysPerWeek || 4} 天 · 可实习 {s.profile.monthsAvailable || 3} 个月
            </span>
            <i />
            <span>
              <MapPin />
              {s.profile.targetCities || "城市不限"}
            </span>
            <i />
            <span>
              <Clock3 />
              每日备战 {hours(s.profile.minutes)} 小时
            </span>
          </div>
        </div>
      </section>

      <div className="metrics">
        <Metric
          label="目标岗位池"
          value={s.jobs.length}
          unit="个"
          foot={`${submitted} 已投递 · ${s.jobs.filter((j) => j.stage === "面试中").length} 面试中`}
          icon={BriefcaseBusiness}
          color="m-purple"
          page="jobs"
        />
        <Metric
          label="真实经历库"
          value={s.experiences.length}
          unit="段"
          foot="简历与面试共用底座"
          icon={BookOpenCheck}
          color="m-blue"
          page="resumes"
        />
        <Metric
          label="项目增量补丁"
          value={totalPatches}
          unit="套"
          foot={`${s.projects.length} 个项目 · ${ps.length} 项待补技能`}
          icon={Layers}
          color="m-orange"
          page="workshop"
        />
        <Metric
          label="定制简历 / 面试"
          value={`${s.resumes.length} / ${s.interviews.length}`}
          unit="份/场"
          foot="三层简历与双栏复盘"
          icon={MessageSquareQuote}
          color="m-green"
          page="interviews"
        />
      </div>

      <div className="workflow-strip">
        <button className="wf-step" onClick={() => go("jobs")}>
          <b>1. 搜岗与四分类初筛</b>
          <small>联网找岗 / 批量快贴，核查届别与出勤硬门槛</small>
          <ArrowRight size={15} />
        </button>
        <button className="wf-step" onClick={() => go("workshop")}>
          <b>2. 旧项目按 JD 增量改造</b>
          <small>读取 GitHub 仓库，加模块补齐核心产物证据</small>
          <ArrowRight size={15} />
        </button>
        <button className="wf-step" onClick={() => go("resumes")}>
          <b>3. 三层防造假简历室</b>
          <small>通用 / 海投方向 / 单岗定制，6 套 A4 主题导出</small>
          <ArrowRight size={15} />
        </button>
        <button className="wf-step" onClick={() => go("interviews")}>
          <b>4. 分轮次模拟与双栏复盘</b>
          <small>一面到 HR 面演练，左原答右黄金改法回写简历</small>
          <ArrowRight size={15} />
        </button>
      </div>

      <div className="pair">
        <section className="panel">
          <Heading
            icon={BookOpenCheck}
            action={
              <div className="head-actions">
                <button className="link" onClick={() => go("resumes")}>
                  <Upload size={14} /> 上传简历建档
                </button>
                <button className="link" onClick={() => open({ type: "experience" })}>
                  <Plus size={15} /> 新增经历
                </button>
              </div>
            }
          >
            真实经历库（GetOffer 5 段式底座）
          </Heading>
          <p className="muted sub">
            按「背景目标 → 个人动作 → 卡点与取舍 → 结果证据 → 复盘」统一沉淀，定制简历与模拟面试直接从这里调用真实事实。
          </p>
          {s.experiences.length ? (
            <div className="exp-list">
              {s.experiences.slice(0, 3).map((exp) => (
                <article className="exp-card" key={exp.id}>
                  <div className="rec-head">
                    <span className="pill violet">{exp.kind}</span>
                    <b>{exp.title}</b>
                    {exp.period && <small>{exp.period}</small>}
                    <button
                      className="icon-btn"
                      aria-label={`编辑 ${exp.title}`}
                      onClick={() => open({ type: "experience", id: exp.id })}
                    >
                      <Pencil size={15} />
                    </button>
                  </div>
                  {exp.role && <p className="exp-role">担任角色：{exp.role}</p>}
                  <p className="exp-line">
                    <b>核心动作：</b>
                    {exp.actions || "待补充本人负责的具体动作"}
                  </p>
                  {exp.results && (
                    <p className="exp-line">
                      <b>结果证据：</b>
                      {exp.results}
                    </p>
                  )}
                  <Tags list={exp.skills?.slice(0, 6)} />
                  {exp.followUps?.length > 0 && (
                    <div className="followup-hint">
                      <Sparkles size={14} />
                      <span>待挖厚追问：{exp.followUps[0]}</span>
                    </div>
                  )}
                </article>
              ))}
              {s.experiences.length > 3 && (
                <button className="link mt-sm" onClick={() => go("resumes")}>
                  在定制简历室查看全部 {s.experiences.length} 段经历
                </button>
              )}
            </div>
          ) : (
            <Empty
              icon={FileText}
              title="还没有录入真实经历"
              action={
                <div className="links">
                  <button className="primary" onClick={() => go("resumes")}>
                    上传 PDF / Word 简历自动拆解
                  </button>
                  <button className="secondary" onClick={() => open({ type: "experience" })}>
                    手动录入第一段经历
                  </button>
                </div>
              }
            >
              上传现有简历或录入一段课程项目/校园经历，后续 JD 匹配、改简历与模拟面试都会基于你的真实背景展开。
            </Empty>
          )}
        </section>

        <section className="panel today">
          <Heading
            icon={ListChecks}
            action={
              <button className="link" onClick={() => go("workshop")}>
                进入工坊日程
              </button>
            }
          >
            今日冲刺待办
          </Heading>
          <div className="day-summary">
            <span>
              <Clock3 size={14} />
              今日计划 {hours(day.reduce((a, t) => a + t.minutes, 0))} 小时
            </span>
            <span>
              <b>{done}</b> / {day.length} 已完成
            </span>
          </div>
          <div className="day-progress">
            <i style={{ width: (day.length ? (done / day.length) * 100 : 0) + "%" }} />
          </div>
          {day.slice(0, 4).map((t) => (
            <TaskRow t={t} key={t.id} />
          ))}
          {day.length > 4 && (
            <button className="link" onClick={() => go("workshop")}>
              查看今日全部 {day.length} 项任务
            </button>
          )}
          {!day.length && (
            <Empty
              title="今天还没有安排冲刺任务"
              action={
                <button className="secondary" onClick={() => open({ type: "task", date: today })}>
                  新增今日任务
                </button>
              }
            >
              你可以在「项目与技能工坊」生成旧项目增量改造方案，一键拆解为每日冲刺任务。
            </Empty>
          )}

          {ps[0] && (
            <div className="focus-banner">
              <Sparkles size={16} />
              <div>
                <b>当前最高优补齐技能：{ps[0].name}</b>
                <small>
                  在 {active(s).length} 个纳入规划的岗位中覆盖 {ps[0].count} 个（{ps[0].companies.slice(0, 3).join("、")}）
                </small>
              </div>
              <button className="link" onClick={() => go("workshop")}>
                去改造项目
              </button>
            </div>
          )}
        </section>
      </div>

      <section className="panel recent">
        <Heading
          icon={BriefcaseBusiness}
          action={
            <button className="link" onClick={() => go("jobs")}>
              全部岗位与 Agent 搜岗
            </button>
          }
        >
          近期目标岗位与投递判断
        </Heading>
        {recentJobs.length ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>公司 / 岗位</th>
                  <th>方向</th>
                  <th>投递建议</th>
                  <th>技能覆盖</th>
                  <th>当前阶段</th>
                </tr>
              </thead>
              <tbody>
                {recentJobs.map((j) => (
                  <tr key={j.id}>
                    <td>
                      <JobName j={j} companyFirst />
                      {j.hardGate && <small className="gate-warn">⚠ {j.hardGate}</small>}
                    </td>
                    <td>
                      <span className="pill blue">{j.direction}</span>
                    </td>
                    <td>{j.verdict ? <VerdictPill verdict={j.verdict} /> : <span className="muted">待 AI 诊断</span>}</td>
                    <td>
                      <Match j={j} />
                    </td>
                    <td>
                      <Stage j={j} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="还没有追踪岗位"
            action={
              <button className="primary" onClick={() => go("jobs")}>
                去搜岗或导入 JD
              </button>
            }
          />
        )}
      </section>
    </>
  );
}
