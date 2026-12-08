"use client";
import { RESUME_THEMES } from "../lib/playbooks";

const THEME_PALETTES = {
  navy: {
    accent: "#1e3a5f",
    sub: "#3b5980",
    bg: "#ffffff",
    tint: "#f1f5f9",
    border: "#cbd5e1",
    font: '"Inter", "PingFang SC", "Microsoft YaHei", sans-serif',
    headerStyle: "centered-bar",
  },
  classic: {
    accent: "#111827",
    sub: "#374151",
    bg: "#ffffff",
    tint: "#f4f4f5",
    border: "#111827",
    font: '"Inter", "PingFang SC", "SimHei", sans-serif',
    headerStyle: "left-clean",
  },
  cobalt: {
    accent: "#1d4ed8",
    sub: "#1e40af",
    bg: "#ffffff",
    tint: "#eff6ff",
    border: "#93c5fd",
    font: '"Inter", "PingFang SC", "Microsoft YaHei", sans-serif',
    headerStyle: "banner",
  },
  cinnabar: {
    accent: "#991b1b",
    sub: "#7f1d1d",
    bg: "#ffffff",
    tint: "#fef2f2",
    border: "#fca5a5",
    font: '"Inter", "PingFang SC", "Microsoft YaHei", sans-serif',
    headerStyle: "timeline",
  },
  pine: {
    accent: "#166534",
    sub: "#14532d",
    bg: "#ffffff",
    tint: "#f0fdf4",
    border: "#86efac",
    font: '"Inter", "PingFang SC", "Microsoft YaHei", sans-serif',
    headerStyle: "left-clean",
  },
  paper: {
    accent: "#78350f",
    sub: "#92400e",
    bg: "#fffdf9",
    tint: "#fef3c7",
    border: "#d6d3d1",
    font: '"Georgia", "Songti SC", "STSong", "Noto Serif CJK SC", serif',
    headerStyle: "centered-bar",
  },
};

function renderWithPlaceholders(text = "") {
  const parts = String(text).split(/(\[待补[^\]]*\])/g);
  return parts.map((part, idx) =>
    part.startsWith("[待补") ? (
      <mark key={idx} className="resume-placeholder-mark">
        {part}
      </mark>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export function resumeToMarkdown(resume) {
  if (!resume) return "";
  const lines = [
    `# ${resume.header?.name || "个人简历"}`,
    resume.header?.targetRole ? `**求职意向**：${resume.header.targetRole}` : "",
    resume.header?.education ? `**教育背景**：${resume.header.education}` : "",
    resume.header?.contact ? `**联系方式**：${resume.header.contact}` : "",
    "",
  ].filter((x, i) => x !== "" || i === 4);

  if (resume.summary) {
    lines.push("## 个人优势", resume.summary, "");
  }
  if (resume.skillLines?.length) {
    lines.push("## 专业技能");
    for (const sl of resume.skillLines) {
      lines.push(`- **${sl.category}**：${sl.items}`);
    }
    lines.push("");
  }
  for (const sec of resume.sections || []) {
    lines.push(`## ${sec.title}`);
    for (const ent of sec.entries || []) {
      lines.push(`### ${ent.heading}${ent.subheading ? ` | ${ent.subheading}` : ""}${ent.period ? ` （${ent.period}）` : ""}`);
      for (const b of ent.bullets || []) {
        lines.push(`- ${b}`);
      }
      lines.push("");
    }
  }
  return lines.join("\n").trim() + "\n";
}

export function downloadResumeMarkdown(resume) {
  const md = resumeToMarkdown(resume);
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeName = (resume.name || "简历").replace(/[\\/:*?"<>|]/g, "-");
  a.href = url;
  a.download = `${safeName}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function printResumeAsPdf(resume) {
  if (!resume || typeof window === "undefined") return false;
  const p = THEME_PALETTES[resume.theme] || THEME_PALETTES.navy;
  const themeMeta = RESUME_THEMES.find((t) => t.id === resume.theme) || RESUME_THEMES[0];
  const safeTitle = `${(resume.name || "个人简历").replace(/[\\/:*?"<>|]/g, "-")}-${themeMeta.name}`;

  const skillsHtml = (resume.skillLines || []).length
    ? `<section class="sec">
        <h2>专业技能</h2>
        <ul class="skills">
          ${resume.skillLines
            .map((sl) => `<li><strong>${escapeHtml(sl.category)}：</strong>${escapeHtml(sl.items)}</li>`)
            .join("")}
        </ul>
      </section>`
    : "";

  const sectionsHtml = (resume.sections || [])
    .map(
      (sec) => `<section class="sec">
        <h2>${escapeHtml(sec.title)}</h2>
        ${(sec.entries || [])
          .map(
            (ent) => `<div class="entry">
              <div class="entry-head">
                <div>
                  <span class="heading">${escapeHtml(ent.heading)}</span>
                  ${ent.subheading ? `<span class="sub">${escapeHtml(ent.subheading)}</span>` : ""}
                </div>
                ${ent.period ? `<span class="period">${escapeHtml(ent.period)}</span>` : ""}
              </div>
              <ul>
                ${(ent.bullets || []).map((b) => `<li>${escapeHtml(b)}</li>`).join("")}
              </ul>
            </div>`
          )
          .join("")}
      </section>`
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(safeTitle)}</title>
<style>
  @page { size: A4 portrait; margin: 11mm 13mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body {
    margin: 0;
    padding: 0;
    background: ${p.bg};
    color: #1f2937;
    font-family: ${p.font};
    font-size: 9.6pt;
    line-height: 1.52;
  }
  .sheet { max-width: 190mm; margin: 0 auto; }
  header {
    padding: ${p.headerStyle === "banner" ? "12px 16px" : "0 0 10px 0"};
    background: ${p.headerStyle === "banner" ? p.tint : "transparent"};
    border-bottom: 2px solid ${p.accent};
    border-radius: ${p.headerStyle === "banner" ? "6px" : "0"};
    text-align: ${p.headerStyle === "centered-bar" ? "center" : "left"};
    margin-bottom: 11px;
  }
  h1 { margin: 0; font-size: 18pt; color: ${p.accent}; letter-spacing: 0.02em; }
  .role { font-size: 10pt; font-weight: 600; color: ${p.sub}; margin-top: 3px; }
  .meta { font-size: 8.8pt; color: #4b5563; margin-top: 4px; }
  .sec { margin-top: 10px; }
  h2 {
    margin: 0 0 6px 0;
    font-size: 10.6pt;
    color: ${p.accent};
    border-bottom: 1px solid ${p.border};
    padding-bottom: 2px;
    letter-spacing: 0.03em;
  }
  .summary { margin: 0; font-size: 9.3pt; color: #374151; }
  .skills { margin: 0; padding-left: 15px; }
  .skills li { margin-bottom: 2.5px; }
  .entry {
    margin-bottom: 8px;
    ${p.headerStyle === "timeline" ? `border-left: 2px solid ${p.border}; padding-left: 9px;` : ""}
  }
  .entry-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  .heading { font-weight: 700; font-size: 9.9pt; color: #111827; }
  .sub { font-size: 9.1pt; color: ${p.sub}; margin-left: 8px; font-weight: 600; }
  .period { font-size: 8.7pt; color: #6b7280; white-space: nowrap; }
  ul { margin: 3px 0 0 0; padding-left: 16px; }
  li { margin-bottom: 2.5px; text-align: justify; }
</style>
</head>
<body>
  <div class="sheet">
    <header>
      <h1>${escapeHtml(resume.header?.name || "个人简历")}</h1>
      ${resume.header?.targetRole ? `<div class="role">${escapeHtml(resume.header.targetRole)}</div>` : ""}
      ${resume.header?.education ? `<div class="meta">${escapeHtml(resume.header.education)}</div>` : ""}
      ${resume.header?.contact ? `<div class="meta">${escapeHtml(resume.header.contact)}</div>` : ""}
    </header>
    ${resume.summary ? `<section class="sec"><h2>个人优势</h2><p class="summary">${escapeHtml(resume.summary)}</p></section>` : ""}
    ${skillsHtml}
    ${sectionsHtml}
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() { window.focus(); window.print(); }, 180);
    };
  </script>
</body>
</html>`;

  const win = window.open("", "_blank", "width=900,height=1100");
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}

export default function ResumePreview({ resume }) {
  if (!resume) return null;
  const p = THEME_PALETTES[resume.theme] || THEME_PALETTES.navy;

  return (
    <div
      className="resume-a4-preview"
      style={{
        "--r-accent": p.accent,
        "--r-sub": p.sub,
        "--r-bg": p.bg,
        "--r-tint": p.tint,
        "--r-border": p.border,
        fontFamily: p.font,
      }}
    >
      <header className={`r-head r-head-${p.headerStyle}`}>
        <h1>{resume.header?.name || "你的姓名"}</h1>
        {resume.header?.targetRole && <div className="r-role">{renderWithPlaceholders(resume.header.targetRole)}</div>}
        {resume.header?.education && <div className="r-meta">{renderWithPlaceholders(resume.header.education)}</div>}
        {resume.header?.contact && <div className="r-meta">{renderWithPlaceholders(resume.header.contact)}</div>}
      </header>

      {resume.summary && (
        <section className="r-sec">
          <h2>个人优势</h2>
          <p className="r-summary">{renderWithPlaceholders(resume.summary)}</p>
        </section>
      )}

      {resume.skillLines?.length > 0 && (
        <section className="r-sec">
          <h2>专业技能</h2>
          <ul className="r-list">
            {resume.skillLines.map((sl, i) => (
              <li key={i}>
                <strong>{sl.category}：</strong>
                {renderWithPlaceholders(sl.items)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(resume.sections || []).map((sec) => (
        <section className="r-sec" key={sec.id}>
          <h2>{sec.title}</h2>
          {(sec.entries || []).map((ent) => (
            <div className={`r-entry ${p.headerStyle === "timeline" ? "r-timeline" : ""}`} key={ent.id}>
              <div className="r-entry-head">
                <div>
                  <b className="r-heading">{ent.heading}</b>
                  {ent.subheading && <span className="r-subheading">{ent.subheading}</span>}
                </div>
                {ent.period && <span className="r-period">{ent.period}</span>}
              </div>
              <ul className="r-list">
                {(ent.bullets || []).map((b, idx) => (
                  <li key={idx}>{renderWithPlaceholders(b)}</li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
