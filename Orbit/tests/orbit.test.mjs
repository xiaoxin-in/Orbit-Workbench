import assert from "node:assert/strict";
import test from "node:test";
import {
  buildVisionContent,
  extractJson,
  parseNonStreamPayload,
  parseSSEText,
  stripThinkingBlocks,
  validateExternalUrl,
  validateImageDataUrls,
} from "../lib/ai.js";
import { checkHardGates, diff, inferDirection, initial, normalizeState, parseJD, score } from "../lib/domain.js";
import { parseGithubRepoInput } from "../lib/github.js";
import { planImageSlices } from "../lib/image-tools.js";
import { getRolePlaybook, INTERVIEW_ROUNDS, RESUME_THEMES } from "../lib/playbooks.js";
import { parsePatch } from "../lib/schema.js";
import { htmlToReadableText } from "../lib/search.js";

test("cross-industry direction inference and JD hard-gate checks", () => {
  assert.equal(inferDirection("腾讯 产品经理实习生 负责PRD与原型设计"), "产品经理");
  assert.equal(inferDirection("字节跳动 数据分析实习生 SQL与A/B实验"), "数据分析与商业分析");
  assert.equal(inferDirection("美团 前端开发实习生 TypeScript React"), "前端开发");
  assert.equal(inferDirection("深势科技 AI Agent 实习生 LangGraph RAG"), "AI 应用与 Agent 开发");

  const profile = { year: 2028, daysPerWeek: 3, monthsAvailable: 2 };
  const gate = checkHardGates("面向 2027 届毕业生，要求每周出勤 5 天，连续实习 4 个月以上", profile);
  assert.match(gate, /2027/);
  assert.match(gate, /每周 5 天/);
  assert.match(gate, /4 个月/);

  const parsed = parseJD("公司：星辰科技\n岗位：后端开发实习生\n城市：杭州\n岗位要求：熟悉 Python、FastAPI 与 SQL，了解 Docker 优先。", profile);
  assert.equal(parsed.company, "星辰科技");
  assert.equal(parsed.title, "后端开发实习生");
  assert.equal(parsed.location, "杭州");
  assert.ok(parsed.tags.some((t) => t.name === "FastAPI" && !t.optional));
  assert.ok(parsed.tags.some((t) => t.name === "Docker" && t.optional));
});

test("legacy v1 state seamlessly upgrades to v2 and passes Zod patch validation", () => {
  const legacyState = {
    profile: { id: "me", year: 2028, start: "2026-12-08", minutes: 210, levels: { Python: 2 } },
    jobs: [
      {
        id: "job-1",
        company: "测试企业",
        title: "Agent 开发实习生",
        location: "北京",
        direction: "Agent 开发",
        url: "https://example.com/job",
        source: "个人录入",
        jd: "熟悉 Python 与 RAG",
        requirements: "熟悉 Python 与 RAG",
        tags: [
          { name: "Python", optional: false, group: "" },
          { name: "RAG", optional: false, group: "" },
        ],
        stage: "关注中",
        added: "2026-12-08",
        updated: "2026-12-08T00:00:00+08:00",
        history: [],
        include: true,
        deadline: "",
      },
    ],
  };

  const upgraded = normalizeState(legacyState, "2026-12-08");
  assert.equal(upgraded.jobs[0].direction, "AI 应用与 Agent 开发");
  assert.equal(score(upgraded.jobs[0], upgraded), 50);

  const before = initial("2026-12-08");
  const after = structuredClone(before);
  after.experiences.push({
    id: "exp-new",
    kind: "实习经历",
    title: "某互联网公司 · 产品实习生",
    role: "AI 产品实习生",
    period: "2026.07 - 2026.10",
    context: "优化客服问答准确率",
    actions: "梳理高频意图并撰写 PRD",
    challenges: "平衡延迟与召回深度",
    results: "完成二期上线 [待补：补充问题解决率提升数据]",
    reflection: "",
    skills: ["PRD 与原型设计", "需求调研与分析"],
    followUps: [],
    updated: "2026-12-08",
  });

  const patch = diff(before, after);
  assert.equal(patch.length, 1);
  const validated = parsePatch({ revision: 1, patch });
  assert.ok(validated);
  assert.equal(validated.patch[0].section, "experiences");
});

test("SSRF URL guard, JSON extraction, GitHub repo parser, and playbooks", () => {
  assert.equal(validateExternalUrl("https://api.deepseek.com/v1"), "https://api.deepseek.com/v1");
  assert.throws(() => validateExternalUrl("http://127.0.0.1:8080/v1"), /https|回环|内网/);
  assert.throws(() => validateExternalUrl("https://192.168.1.10/api"), /回环|内网/);
  assert.throws(() => validateExternalUrl("https://localhost/api"), /回环|内网/);

  const parsedJson = extractJson("模型输出如下：\n```json\n{\"verdict\": \"建议定制冲刺\", \"tags\": [\"SQL\",]}\n```");
  assert.equal(parsedJson.verdict, "建议定制冲刺");

  assert.deepEqual(parseGithubRepoInput("https://github.com/beautfulmt/GetOffer.git"), {
    owner: "beautfulmt",
    repo: "GetOffer",
  });
  assert.deepEqual(parseGithubRepoInput("owner-name/repo_name"), {
    owner: "owner-name",
    repo: "repo_name",
  });

  const htmlParsed = htmlToReadableText("<html><head><title>校招岗位</title><script>alert(1)</script></head><body><p>岗位要求：熟悉 SQL</p></body></html>");
  assert.equal(htmlParsed.title, "校招岗位");
  assert.match(htmlParsed.text, /熟悉 SQL/);

  const customPlaybook = getRolePlaybook("金融量化投研");
  assert.equal(customPlaybook.category, "自定义方向");
  assert.equal(RESUME_THEMES.length, 6);
  assert.equal(Object.keys(INTERVIEW_ROUNDS).length, 4);
});

test("SSE streaming, thinking-model <think> stripping, and array content blocks", () => {
  const withThink = "<think>先分析 { fake: 1 } 是否冲突</think>\n{\"company\":\"字节跳动\",\"title\":\"后端实习生\"}";
  assert.equal(stripThinkingBlocks(withThink), '{"company":"字节跳动","title":"后端实习生"}');
  assert.equal(extractJson(withThink).company, "字节跳动");

  const sseRaw = [
    'data: {"choices":[{"delta":{"reasoning_content":"正在核对届别..."}}]}',
    'data: {"choices":[{"delta":{"content":"{\\"company\\":\\"美团\\","}}]}',
    'data: {"choices":[{"delta":{"content":"\\"verdict\\":\\"方向版可直接投\\"}"},"finish_reason":"stop"}]}',
    "data: [DONE]",
  ].join("\n");

  const sseParsed = parseSSEText(sseRaw);
  assert.equal(sseParsed.reasoning, "正在核对届别...");
  assert.equal(sseParsed.finishReason, "stop");
  assert.equal(extractJson(sseParsed.content).company, "美团");

  const arrayPayload = {
    choices: [
      {
        finish_reason: "stop",
        message: {
          content: [
            { type: "thinking", text: "internal reasoning" },
            { type: "text", text: '{"company":"腾讯"}' },
          ],
        },
      },
    ],
  };
  const nonStream = parseNonStreamPayload(arrayPayload);
  assert.equal(extractJson(nonStream.content).company, "腾讯");
});

test("screenshot vision validation and long-screenshot vertical slicing", () => {
  const sampleImg = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const validated = validateImageDataUrls([sampleImg]);
  assert.equal(validated.length, 1);

  const visionMsg = buildVisionContent("请识别岗位截图", validated);
  assert.equal(visionMsg.length, 2);
  assert.equal(visionMsg[0].type, "text");
  assert.equal(visionMsg[1].type, "image_url");
  assert.equal(visionMsg[1].image_url.url, sampleImg);

  assert.throws(() => validateImageDataUrls([]), /至少上传/);
  assert.throws(() => validateImageDataUrls(["https://example.com/a.png"]), /格式无效/);

  // Normal screenshot stays 1 slice
  const normalPlan = planImageSlices(1200, 1800);
  assert.equal(normalPlan.slices.length, 1);

  // Tall mobile long screenshot (e.g. 2160 x 14000) is downscaled to 1400px wide and sliced with overlap
  const tallPlan = planImageSlices(2160, 14000);
  assert.equal(tallPlan.outWidth, 1400);
  assert.ok(tallPlan.slices.length >= 3);
  assert.ok(tallPlan.slices[1].y < tallPlan.slices[0].h, "consecutive slices overlap so text lines are not split");
});
