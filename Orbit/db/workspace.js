import { env } from "cloudflare:workers";
import { headers } from "next/headers";
import { initial, records, diff, todayKey, plan, monday, dayPlus, normalizeState, sections } from "../lib/domain";

export async function owner() {
  const h = await headers();
  return h.get("oai-authenticated-user-id") || (process.env.NODE_ENV === "development" ? "local-preview" : null);
}

const db = () => {
  if (!env.DB) throw new Error("Database unavailable");
  return env.DB;
};

export async function write(id, revision, patch) {
  const d = db();
  const ops = [];
  const up = patch.filter((p) => p.value !== null);
  const del = patch.filter((p) => p.value === null);
  const guard = "EXISTS (SELECT 1 FROM workspaces WHERE owner=? AND revision=?)";
  for (let i = 0; i < up.length; i += 20) {
    ops.push(
      d
        .prepare(
          `INSERT INTO workspace_entries (owner,section,entry_key,body) SELECT ?,json_extract(value,'$.section'),json_extract(value,'$.id'),json_extract(value,'$.value') FROM json_each(?) WHERE ${guard} ON CONFLICT(owner,section,entry_key) DO UPDATE SET body=excluded.body`
        )
        .bind(id, JSON.stringify(up.slice(i, i + 20)), id, revision)
    );
  }
  if (del.length) {
    ops.push(
      d
        .prepare(
          `DELETE FROM workspace_entries WHERE owner=? AND (section,entry_key) IN (SELECT json_extract(value,'$.section'),json_extract(value,'$.id') FROM json_each(?)) AND ${guard}`
        )
        .bind(id, JSON.stringify(del), id, revision)
    );
  }
  ops.push(d.prepare("UPDATE workspaces SET revision=revision+1 WHERE owner=? AND revision=?").bind(id, revision));
  const r = await d.batch(ops);
  return r.at(-1).meta.changes === 1;
}

export async function read(id, today = todayKey(), retry = 0) {
  const d = db();
  const row = await d.prepare("SELECT revision FROM workspaces WHERE owner=?").bind(id).first();
  if (!row || !row.revision) {
    await d.prepare("INSERT OR IGNORE INTO workspaces(owner,revision) VALUES (?,0)").bind(id).run();
    const state = initial(today);
    if (await write(id, 0, records(state))) return { state, revision: 1 };
  }
  const [m, v] = await d.batch([
    d.prepare("SELECT revision FROM workspaces WHERE owner=?").bind(id),
    d.prepare("SELECT section,body FROM workspace_entries WHERE owner=? ORDER BY rowid").bind(id),
  ]);
  const revision = m.results[0].revision;
  const raw = { experiences: [], jobs: [], projects: [], tasks: [], resumes: [], interviews: [] };
  for (const r of v.results) {
    if (r.section !== "profile" && !sections.includes(r.section)) {
      // Gracefully skip retired legacy sections such as `notices` or `reviews`
      continue;
    }
    const item = JSON.parse(r.body);
    if (r.section === "profile") raw.profile = item;
    else raw[r.section].push(item);
  }
  const state = normalizeState(raw, today);
  const next = { ...state, tasks: [...state.tasks] };
  plan(next, today, today);
  plan(next, dayPlus(monday(today), 7), today);

  // Persist both auto-scheduled tasks and any seamless v1 -> v2 schema upgrade defaults
  const rawComparable = {
    profile: raw.profile || {},
    experiences: raw.experiences || [],
    jobs: raw.jobs || [],
    projects: raw.projects || [],
    tasks: raw.tasks || [],
    resumes: raw.resumes || [],
    interviews: raw.interviews || [],
  };
  const p = diff(rawComparable, next);
  if (!p.length) return { state, revision };
  if (await write(id, revision, p)) return { state: next, revision: revision + 1 };
  if (retry < 2) return read(id, today, retry + 1);
  return { state, revision };
}
