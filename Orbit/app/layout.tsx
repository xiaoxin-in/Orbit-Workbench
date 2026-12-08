import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Orbit 2.0 · AI 实习求职与备战工作台",
  description: "面向技术互联网与全行业校招实习生：从搜岗初筛、旧项目按 JD 增量改造、三层防造假简历定制到分轮次模拟面试与双栏复盘。",
  icons: { icon: "/favicon.svg" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
