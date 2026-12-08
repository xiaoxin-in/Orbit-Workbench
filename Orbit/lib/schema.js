import { z } from "zod";
import { stages, taskStages, projectStages, expKinds, verdicts, cleanUrl } from "./domain.js";

const id = z.string().min(1).max(140);
const shortStr = z.string().trim().max(240);
const name = z.string().trim().min(1).max(240);
const text = z.string().max(60000);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().max(50);
const link = z.string().max(3000).refine((v) => !v || !!cleanUrl(v));
const skill = z.string().min(1).max(90);

const alignmentSchema = z.object({
  direct: z.array(z.string().max(500)).max(80).default([]),
  transferable: z.array(z.string().max(500)).max(80).default([]),
  toVerify: z.array(z.string().max(500)).max(80).default([]),
  gaps: z.array(z.string().max(500)).max(80).default([]),
  verifyQuestions: z.array(z.string().max(500)).max(30).default([]),
});

const patchStepSchema = z.object({
  title: z.string().min(1).max(240),
  skill: z.string().max(90).default(""),
  minutes: z.number().int().min(10).max(480).default(90),
  deliverable: z.string().max(1000).default(""),
});

const projectPatchSchema = z.object({
  id,
  jobId: z.string().max(140).default(""),
  jobLabel: z.string().max(240).default(""),
  title: name,
  why: text.default(""),
  architectureDiff: text.default(""),
  steps: z.array(patchStepSchema).max(30).default([]),
  acceptance: text.default(""),
  resumeBulletPreview: text.default(""),
  createdAt: time,
  syncedToExp: z.boolean().optional(),
});

export const schemas = {
  profile: z.object({
    id: z.literal("me"),
    name: z.string().max(120).default(""),
    contact: z.string().max(300).default(""),
    school: z.string().max(180).default(""),
    major: z.string().max(180).default("计算机科学与技术"),
    degree: z.string().max(60).default("本科"),
    year: z.number().int().min(2020).max(2100),
    targetDirections: z.array(z.string().min(1).max(90)).max(20).default(["AI 应用与 Agent 开发"]),
    targetCities: z.string().max(240).default(""),
    daysPerWeek: z.number().int().min(1).max(7).default(4),
    monthsAvailable: z.number().int().min(1).max(24).default(3),
    start: date,
    minutes: z.number().int().min(30).max(480),
    levels: z.record(z.number().int().min(0).max(2)),
    preferences: z.string().max(4000).default(""),
  }),

  experiences: z.object({
    id,
    kind: z.enum(expKinds),
    title: name,
    role: shortStr.default(""),
    period: z.string().max(120).default(""),
    context: text.default(""),
    actions: text.default(""),
    challenges: text.default(""),
    results: text.default(""),
    reflection: text.default(""),
    skills: z.array(skill).max(80).default([]),
    followUps: z.array(z.string().max(500)).max(20).default([]),
    updated: date,
  }),

  jobs: z.object({
    id,
    company: name,
    title: name,
    location: z.string().max(180).default(""),
    direction: z.string().trim().min(1).max(90),
    url: link.default(""),
    source: z.string().max(180).default("个人录入"),
    jd: text.min(1),
    requirements: text.default(""),
    tags: z
      .array(
        z.object({
          name: skill,
          optional: z.boolean(),
          group: z.string().max(90).default(""),
        })
      )
      .max(160)
      .default([]),
    stage: z.enum(stages),
    added: date,
    updated: time,
    history: z.array(z.object({ at: time, stage: z.enum(stages) })).max(2000).default([]),
    include: z.boolean(),
    deadline: z.union([date, z.literal("")]).default(""),
    verdict: z.enum(verdicts).default(""),
    verdictSummary: z.string().max(2000).default(""),
    hardGate: z.string().max(1000).default(""),
    alignment: alignmentSchema.default({}),
  }),

  projects: z.object({
    id,
    title: name,
    summary: text.default(""),
    result: text.default(""),
    skills: z.array(skill).max(120).default([]),
    status: z.enum(projectStages),
    url: link.default(""),
    demo: link.default(""),
    updated: date,
    idea: z.string().max(140).default(""),
    repoSnapshot: z
      .object({
        fullName: z.string().max(240),
        language: z.string().max(80).default(""),
        treeSummary: text.default(""),
        readmeExcerpt: text.default(""),
      })
      .nullable()
      .default(null),
    patches: z.array(projectPatchSchema).max(40).default([]),
  }),

  tasks: z.object({
    id,
    date,
    title: name,
    skill: z.string().max(90).default(""),
    minutes: z.number().int().min(1).max(480),
    type: z.string().max(40).default("自定义"),
    detail: text.default(""),
    auto: z.boolean(),
    pinned: z.boolean(),
    hidden: z.boolean(),
    status: z.enum(taskStages),
    sourceId: z.string().max(140).default(""),
  }),

  resumes: z.object({
    id,
    name,
    tier: z.enum(["general", "direction", "tailored"]),
    targetDirection: z.string().max(120).default(""),
    targetJobId: z.string().max(140).default(""),
    theme: z.enum(["navy", "classic", "cobalt", "cinnabar", "pine", "paper"]).default("navy"),
    header: z.object({
      name: z.string().max(120).default(""),
      targetRole: z.string().max(180).default(""),
      contact: z.string().max(400).default(""),
      education: z.string().max(400).default(""),
    }),
    summary: z.string().max(4000).default(""),
    skillLines: z
      .array(
        z.object({
          category: z.string().max(120),
          items: z.string().max(2000),
        })
      )
      .max(20)
      .default([]),
    sections: z
      .array(
        z.object({
          id,
          title: z.string().min(1).max(120),
          entries: z
            .array(
              z.object({
                id,
                heading: z.string().min(1).max(240),
                subheading: z.string().max(240).default(""),
                period: z.string().max(120).default(""),
                bullets: z.array(z.string().max(2000)).max(20).default([]),
              })
            )
            .max(30)
            .default([]),
        })
      )
      .max(12)
      .default([]),
    placeholders: z.array(z.string().max(600)).max(50).default([]),
    changelog: text.default(""),
    updated: time,
  }),

  interviews: z.object({
    id,
    mode: z.enum(["mock", "review"]),
    company: z.string().max(180).default(""),
    jobTitle: z.string().max(180).default(""),
    jobId: z.string().max(140).default(""),
    resumeId: z.string().max(140).default(""),
    round: z.enum(["业务一面", "业务二面", "主管终面", "HR 面"]).default("业务一面"),
    feedbackStyle: z.enum(["end", "per_question"]).default("end"),
    targetCount: z.number().int().min(2).max(8).default(5),
    status: z.enum(["in_progress", "completed"]).default("in_progress"),
    coveragePlan: z
      .object({
        hardSkills: z.array(z.string().max(120)).max(20).default([]),
        softSkills: z.array(z.string().max(120)).max(20).default([]),
        focusExperience: z.string().max(400).default(""),
      })
      .default({}),
    messages: z
      .array(
        z.object({
          role: z.enum(["interviewer", "candidate", "coach"]),
          content: text,
          questionIndex: z.number().int().min(0).max(30).optional(),
          isFollowUp: z.boolean().optional(),
        })
      )
      .max(120)
      .default([]),
    rawTranscript: text.default(""),
    report: z
      .object({
        overallVerdict: text.default(""),
        distanceToPass: text.default(""),
        hardCoverage: z
          .array(z.object({ skill: z.string().max(140), performance: z.string().max(500) }))
          .max(25)
          .default([]),
        softCoverage: z
          .array(z.object({ skill: z.string().max(140), performance: z.string().max(500) }))
          .max(25)
          .default([]),
        nextRoundPrep: z.array(z.string().max(1000)).max(15).default([]),
        newResumeFacts: z
          .array(
            z.object({
              id,
              summary: z.string().max(400),
              detail: text,
              adopted: z.boolean().optional(),
            })
          )
          .max(20)
          .default([]),
        cards: z
          .array(
            z.object({
              id,
              question: text,
              intent: z.string().max(1000).default(""),
              tag: z.enum(["答得好", "需补强", "要重练"]),
              userAnswer: text.default(""),
              improvedAnswer: text.default(""),
              whyChanged: text.default(""),
              nextTip: z.string().max(1000).default(""),
            })
          )
          .max(40)
          .default([]),
      })
      .nullable()
      .default(null),
    updated: time,
  }),
};

export function parsePatch(value) {
  if (
    !Number.isInteger(value?.revision) ||
    value.revision < 0 ||
    !Array.isArray(value.patch) ||
    value.patch.length < 1 ||
    value.patch.length > 5000
  ) {
    return null;
  }
  const patch = [];
  for (const p of value.patch) {
    if (!p || !Object.hasOwn(schemas, p.section) || !id.safeParse(p.id).success) return null;
    if (p.value === null && p.section !== "profile") {
      patch.push({ section: p.section, id: p.id, value: null });
      continue;
    }
    const parsed = schemas[p.section].safeParse(p.value);
    if (!parsed.success || parsed.data.id !== p.id) return null;
    patch.push({ section: p.section, id: p.id, value: parsed.data });
  }
  return { revision: value.revision, patch };
}
