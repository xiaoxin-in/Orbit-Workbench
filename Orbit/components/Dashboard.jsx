"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BriefcaseBusiness,
  CalendarDays,
  CircleAlert,
  FileText,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Menu,
  MessageSquareQuote,
  PanelLeft,
  Plus,
  Settings2,
  SlidersHorizontal,
  UserRound,
  Wrench,
  X,
} from "lucide-react";
import { loadAISettings } from "../lib/client-ai";
import { dayPlus, diff, monday, plan, todayKey } from "../lib/domain";
import Modal from "./Forms";
import Home from "./Home";
import InterviewStudio from "./InterviewStudio";
import ResumeStudio from "./ResumeStudio";
import { Context } from "./shared";
import { Jobs, Workshop } from "./Views";

const pages = {
  overview: ["备战总览", LayoutDashboard, "个人求职画像、5 段式真实经历库与今日冲刺待办一处掌握。"],
  jobs: ["岗位发现与追踪", BriefcaseBusiness, "Agent 联网搜岗、批量快筛、GetOffer 四分类匹配诊断与投递漏斗跟踪。"],
  workshop: ["项目与技能工坊", Wrench, "读取现有 GitHub/本地项目，对照目标 JD 生成增量改造模块并拆解为冲刺日程。"],
  resumes: ["定制简历室", FileText, "上传 PDF/Word 拆解经历，按通用版、海投方向版、单岗定制版防造假生成并导出 6 套 A4 主题。"],
  interviews: ["模拟面试与复盘", MessageSquareQuote, "按一面至 HR 面分轮次深挖模拟，或导入真面回忆生成「左原答 · 右黄金改法」双栏卡片并回写简历。"],
};

const nav = [
  ["求职准备闭环", ["overview", "jobs", "workshop"]],
  ["临门投递与演练", ["resumes", "interviews"]],
];

export default function Dashboard({ seed, rev, date, mode }) {
  const [s, setS] = useState(seed);
  const [access, setAccess] = useState(mode);
  const [page, setPage] = useState(() => {
    if (typeof window !== "undefined") {
      const p = window.location.hash.slice(1);
      if (Object.hasOwn(pages, p)) return p;
    }
    return "overview";
  });
  const [focusTarget, setFocusTarget] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [drawer, setDrawer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [today, setToday] = useState(date);
  const [week, setWeek] = useState(monday(date));
  const [day, setDay] = useState(date);
  const [serverCaps, setServerCaps] = useState(null);
  const [hasClientKey, setHasClientKey] = useState(() => Boolean(loadAISettings().apiKey));

  const current = useRef(seed);
  const revision = useRef(rev);
  const locked = useRef(false);
  const timer = useRef(null);
  const openRef = useRef(false);

  useEffect(() => {
    openRef.current = Boolean(dialog);
  }, [dialog]);

  const toast = useCallback((msg) => {
    setMessage(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(""), 4800);
  }, []);

  const close = useCallback(() => setDialog(null), []);
  const open = useCallback((d) => {
    setDrawer(false);
    setDialog(d);
  }, []);

  const go = useCallback((p, target = null) => {
    setDrawer(false);
    const nextP = Object.hasOwn(pages, p) ? p : "overview";
    setPage(nextP);
    if (target) setFocusTarget(target);
    setDialog(null);
    if (location.hash !== "#" + nextP) location.hash = nextP;
    window.scrollTo(0, 0);
  }, []);

  const refreshAICaps = useCallback(() => {
    setHasClientKey(Boolean(loadAISettings().apiKey));
    fetch("/api/ai/ping", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setServerCaps(data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fetch("/api/ai/ping", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setServerCaps(data);
      })
      .catch(() => {});

    const hash = () => {
      const p = location.hash.slice(1);
      setPage(Object.hasOwn(pages, p) ? p : "overview");
      setDrawer(false);
      setDialog(null);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", hash);
    return () => window.removeEventListener("hashchange", hash);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/workspace", { cache: "no-store" });
      if (!r.ok) {
        if (r.status === 401) setAccess("signin");
        return false;
      }
      const p = await r.json();
      if (locked.current) return false;
      current.current = p.state;
      revision.current = p.revision;
      setS(p.state);
      setAccess("ready");
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== "visible" || locked.current || openRef.current) return;
      const d = todayKey();
      if (d !== today) {
        setToday(d);
        setWeek(monday(d));
        setDay(d);
      }
      void refresh();
    };
    document.addEventListener("visibilitychange", check);
    const tok = setInterval(() => {
      if (todayKey() !== today) check();
    }, 60000);
    return () => {
      document.removeEventListener("visibilitychange", check);
      clearInterval(tok);
    };
  }, [today, refresh]);

  const commit = useCallback(
    async (fn, success) => {
      if (locked.current) {
        toast("正在保存上一项更改");
        return false;
      }
      if (access !== "ready") {
        toast(access === "signin" ? "登录后可保存个人记录" : "请先重新连接工作台");
        return false;
      }
      const before = current.current;
      const next = structuredClone(before);
      try {
        fn(next);
      } catch {
        toast("无法更新这项记录，请重新打开后再试");
        return false;
      }
      const patch = diff(before, next);
      if (!patch.length) {
        if (success) toast(success);
        return true;
      }
      locked.current = true;
      setBusy(true);
      try {
        const r = await fetch("/api/workspace", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ revision: revision.current, patch }),
        });
        if (r.status === 409) {
          locked.current = false;
          await refresh();
          toast("其他标签页已更新记录，已同步最新版本，请核对后重试");
          return false;
        }
        const data = await r.json();
        if (!r.ok) {
          if (r.status === 401) setAccess("signin");
          toast(data.error || "保存失败，请重试");
          return false;
        }
        current.current = next;
        setS(next);
        revision.current = data.revision;
        if (success) toast(success);
        return true;
      } catch {
        toast("暂时无法确认保存结果，请稍后重试");
        return false;
      } finally {
        setBusy(false);
        locked.current = false;
      }
    },
    [access, toast, refresh]
  );

  const handleAIException = useCallback(
    (err) => {
      const msg = err?.message || "AI 请求失败，请稍后重试";
      toast(msg);
      if (["MISSING_API_KEY", "MISSING_SEARCH_KEY", "AUTH_FAILED", "VISION_NOT_SUPPORTED", "MODEL_NOT_FOUND"].includes(err?.code)) {
        setDialog({ type: "settings" });
      }
    },
    [toast]
  );

  const weekTo = async (d) => {
    const w = monday(d);
    if (
      dayPlus(w, 6) >= today &&
      !s.tasks.some((t) => t.date >= w && t.date <= dayPlus(w, 6)) &&
      !(await commit((n) => plan(n, w, today)))
    ) {
      return;
    }
    setWeek(w);
    setDay(w === monday(today) ? today : w);
  };

  const dt = new Date(today + "T12:00:00+08:00");
  const aiReady = Boolean(hasClientKey || serverCaps?.hasServerLLMKey);
  const action = {
    overview: ["编辑求职画像", "profile"],
    jobs: ["录入岗位 JD", "job"],
    workshop: ["录入现有项目", "project"],
    resumes: ["新增真实经历", "experience"],
  }[page];

  return (
    <Context.Provider
      value={{
        s,
        today,
        page,
        focusTarget,
        go,
        open,
        close,
        commit,
        toast,
        busy,
        week,
        weekTo,
        day,
        setDay,
        serverCaps,
        refreshAICaps,
        handleAIException,
      }}
    >
      <div className="app">
        {drawer && <button className="shade" aria-label="收起导航" onClick={() => setDrawer(false)} />}

        <aside className={"sidebar " + (drawer ? "show" : "")} aria-label="主导航">
          <button className="brand" onClick={() => go("overview")}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/favicon.svg" alt="" width="42" height="42" />
            <span>
              <b>Orbit</b>
              <small>实习求职工作台 2.0</small>
            </span>
          </button>

          <nav>
            {nav.map(([group, items]) => (
              <div className="nav-group" key={group}>
                <p>{group}</p>
                {items.map((k) => {
                  const Icon = pages[k][1];
                  return (
                    <button
                      className="nav-item"
                      aria-current={k === page ? "page" : undefined}
                      key={k}
                      onClick={() => go(k)}
                    >
                      <Icon size={19} />
                      <span>{pages[k][0]}</span>
                      {k === page && <i />}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="side-foot">
            <button className="nav-item" onClick={() => open({ type: "settings" })}>
              <KeyRound size={18} />
              <span>AI 与搜索配置</span>
              <b className={"count " + (aiReady ? "ready" : "warn")}>{aiReady ? "已就绪" : "待配"}</b>
            </button>

            <button className="profile-button" onClick={() => open({ type: "profile" })}>
              <span className="avatar">
                <GraduationCap size={21} />
              </span>
              <span>
                <b>{s.profile.name || "我的求职画像"}</b>
                <small>
                  {s.profile.year} 届 · {(s.profile.major || "未填专业").slice(0, 8)}
                </small>
              </span>
              <Settings2 size={16} />
            </button>
          </div>
        </aside>

        <div className="shell">
          <header className="topbar">
            <div className="crumb">
              <button
                className="icon-btn menu"
                aria-label="展开导航"
                aria-expanded={drawer}
                onClick={() => setDrawer(!drawer)}
              >
                <Menu size={21} />
              </button>
              <PanelLeft size={17} className="crumb-icon" />
              <span>实习求职闭环</span>
              <i>/</i>
              <b>{pages[page][0]}</b>
            </div>

            <div className="top-right">
              <span className="top-date">
                <CalendarDays size={15} />
                {dt.toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai", month: "long", day: "numeric" })}{" "}
                <span>{dt.toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai", weekday: "long" })}</span>
              </span>
              <button
                className={"ai-status-btn " + (aiReady ? "on" : "off")}
                onClick={() => open({ type: "settings" })}
              >
                <KeyRound size={14} />
                <span>{aiReady ? "AI 配置" : "填入 API Key"}</span>
              </button>
              <button className="top-avatar" aria-label="打开求职画像" onClick={() => open({ type: "profile" })}>
                <UserRound size={17} />
              </button>
            </div>
          </header>

          <main>
            <div className="page-head">
              <div>
                <h1>{pages[page][0]}</h1>
                <p>{pages[page][2]}</p>
              </div>
              {action && (
                <button className="primary main-action" onClick={() => open({ type: action[1], date: today })}>
                  {page === "overview" ? <SlidersHorizontal size={16} /> : <Plus size={17} />} {action[0]}
                </button>
              )}
            </div>

            {access !== "ready" && (
              <div className="alert">
                <CircleAlert size={16} />
                {access === "error" ? (
                  <>
                    暂时无法读取已保存记录。
                    <button
                      className="link"
                      onClick={() => refresh().then((ok) => toast(ok ? "连接已恢复" : "仍无法连接，请稍后重试"))}
                    >
                      重新连接
                    </button>
                  </>
                ) : (
                  <>
                    登录后可保存个人记录。
                    <a href="/signin-with-chatgpt?return_to=/" target="_top">
                      登录
                    </a>
                  </>
                )}
              </div>
            )}

            {page === "overview" ? (
              <Home />
            ) : page === "jobs" ? (
              <Jobs />
            ) : page === "workshop" ? (
              <Workshop />
            ) : page === "resumes" ? (
              <ResumeStudio />
            ) : (
              <InterviewStudio />
            )}
          </main>
        </div>

        {dialog && <Modal dialog={dialog} key={dialog.type + "-" + (dialog.id || "")} />}
        {message && (
          <div className="toast" role="status">
            {message}
            <button className="icon-btn" aria-label="关闭提示" onClick={() => setMessage("")}>
              <X size={15} />
            </button>
          </div>
        )}
      </div>
    </Context.Provider>
  );
}
