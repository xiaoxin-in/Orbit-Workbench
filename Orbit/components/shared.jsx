"use client";
import { createContext, useContext } from "react";
import { Box, Check, Clock3, Inbox } from "lucide-react";
import { score, stages, stageJob } from "../lib/domain";

export const Context = createContext(null);
export const useApp = () => useContext(Context);

export function Heading({ icon: Icon, children, action }) {
  return (
    <div className="panel-head">
      <h2>
        {Icon && <Icon size={19} />} {children}
      </h2>
      {action}
    </div>
  );
}

export function Empty({ icon: Icon = Inbox, title, children, action }) {
  return (
    <div className="empty">
      <span>
        <Icon size={22} />
      </span>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Mark({ job: j }) {
  const company = j.company || "";
  const k = company.includes("字节")
    ? "byte"
    : company.includes("地平线")
    ? "horizon"
    : company.includes("深势")
    ? "deep"
    : company.includes("智矩")
    ? "aide"
    : "generic";
  return (
    <span className={"mark " + k} aria-hidden="true">
      {k === "byte" ? (
        <>
          <i />
          <i />
          <i />
          <i />
        </>
      ) : k === "deep" ? (
        <Box size={22} />
      ) : k === "horizon" ? (
        "H"
      ) : k === "aide" ? (
        "A"
      ) : (
        company.slice(0, 1) || "岗"
      )}
    </span>
  );
}

export function JobName({ j, companyFirst = false }) {
  const { open } = useApp();
  return (
    <button className="company" onClick={() => open({ type: "detail", id: j.id })}>
      <Mark job={j} />
      <span>
        <b>{companyFirst ? j.company : j.title}</b>
        <small>{companyFirst ? j.title : j.company + (j.location ? " · " + j.location : "")}</small>
      </span>
    </button>
  );
}

export function Match({ j }) {
  const { s } = useApp();
  const v = score(j, s);
  return (
    <span className="match">
      <i>
        <em style={{ width: (v ?? 0) + "%" }} />
      </i>
      <b>{v === null ? "待解析" : v + "%"}</b>
    </span>
  );
}

export const tone = (v) =>
  ({
    关注中: "neutral",
    准备投递: "orange",
    已投递: "blue",
    面试中: "violet",
    "已获 Offer": "green",
    已结束: "neutral",
  }[v] || "violet");

export const verdictTone = (v) =>
  ({
    方向版可直接投: "green",
    建议定制冲刺: "violet",
    需先补齐短板: "orange",
    硬条件不符: "red",
  }[v] || "neutral");

export function VerdictPill({ verdict }) {
  if (!verdict) return null;
  return <span className={"pill " + verdictTone(verdict)}>{verdict}</span>;
}

export function Stage({ j }) {
  const { commit, today, busy } = useApp();
  return (
    <select
      aria-label={j.company + " " + j.title + " 投递状态"}
      className={"stage " + tone(j.stage)}
      disabled={busy}
      value={j.stage}
      onChange={(e) => {
        const v = e.target.value;
        void commit((d) => stageJob(d, j.id, v, today), "投递进度已保存");
      }}
    >
      {stages.map((x) => (
        <option key={x}>{x}</option>
      ))}
    </select>
  );
}

export function Tags({ list }) {
  return (
    <div className="tags">
      {(list || []).map((k) => (
        <span className="tag" key={k}>
          {k}
        </span>
      ))}
    </div>
  );
}

export function TaskRow({ t }) {
  const { open, commit, busy } = useApp();
  const done = t.status === "已完成";
  return (
    <div className={"task-row " + (done ? "done" : "")}>
      <button
        className={"check " + (done ? "on" : "")}
        disabled={busy}
        aria-pressed={done}
        aria-label={(done ? "取消完成 " : "完成任务 ") + t.title}
        onClick={() =>
          void commit(
            (s) => {
              const item = s.tasks.find((x) => x.id === t.id);
              if (item) item.status = done ? "待开始" : "已完成";
            },
            done ? "任务已恢复" : "已记录任务完成"
          )
        }
      >
        {done && <Check size={12} strokeWidth={3} />}
      </button>
      <button className="task-text" onClick={() => open({ type: "task", id: t.id })}>
        <b>{t.title}</b>
        <small>
          <i className={"type-dot type-" + t.type} />
          {t.type}
          <em /> {t.skill || "备战行动"}
        </small>
      </button>
      <span className="duration">
        <Clock3 size={12} />
        {t.minutes} 分钟
      </span>
    </div>
  );
}
