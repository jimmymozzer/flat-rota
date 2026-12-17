import { TASKS, Task } from "./tasks";

const DAY = 86400000;
// Week 0 starts Monday 2 November 2026.
const EPOCH = new Date(2026, 10, 2);

function mondayOf(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (x.getDay() + 6) % 7; // Mon = 0
  x.setDate(x.getDate() - dow);
  return x;
}

export function weekIndexOf(d: Date): number {
  return Math.round((mondayOf(d).getTime() - EPOCH.getTime()) / (7 * DAY));
}

export function weekStart(idx: number): Date {
  const x = new Date(EPOCH);
  x.setDate(x.getDate() + idx * 7);
  return x;
}

export function weekId(idx: number): string {
  const d = weekStart(idx);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function weekLabel(idx: number): string {
  const s = weekStart(idx);
  const e = new Date(s); e.setDate(e.getDate() + 6);
  const f = (d: Date, withMonth: boolean) =>
    d.toLocaleDateString("en-GB", withMonth ? { day: "numeric", month: "short" } : { day: "numeric" });
  const sameMonth = s.getMonth() === e.getMonth();
  return `${f(s, !sameMonth)} – ${f(e, true)}`;
}

export function isDue(t: Task, idx: number): boolean {
  if (t.until !== undefined && idx > t.until) return false;
  if (t.alsoDue && t.alsoDue.includes(idx)) return true;
  return idx >= t.phase && (idx - t.phase) % t.freq === 0;
}

export function ownerFor(t: Task, idx: number): 0 | 1 {
  if (t.fixed !== undefined) return t.fixed;
  if (t.weekOwners && t.weekOwners[idx] !== undefined) return t.weekOwners[idx];
  const occ = Math.floor((idx - t.phase) / t.freq);
  return ((((t.owner0 + occ) % 2) + 2) % 2) as 0 | 1;
}

// pulledFrom: the future week this occurrence belonged to, when it was done early and brought into `week`.
export type Duty = { task: Task; week: number; owner: 0 | 1; key: string; anyone?: boolean; pulledFrom?: number };

export function tickKey(week: number, taskId: string) {
  return `${weekId(week)}_${taskId}`;
}

export function dutiesFor(idx: number): Duty[] {
  if (idx < 0) return [];
  return TASKS.filter((t) => !t.runsOnly && isDue(t, idx)).map((t) => ({
    task: t, week: idx, owner: ownerFor(t, idx), key: tickKey(idx, t.id),
  }));
}

// The most recent past occurrence of each task, if it hasn't been ticked.
export function carriedOver(current: number, ticks: Record<string, Tick>): Duty[] {
  const out: Duty[] = [];
  for (const t of TASKS) {
    if (t.runsOnly) continue;
    if (t.until !== undefined && current > t.until) continue; // retired: replaced by newer jobs
    let prev = current - 1;
    while (prev >= 0 && !isDue(t, prev)) prev--;
    if (prev < 0) continue;
    const key = tickKey(prev, t.id);
    if (!ticks[key] && !isPulled(prev, t.id, ticks)) out.push({ task: t, week: prev, owner: ownerFor(t, prev), key });
  }
  return out;
}

export function nextDue(t: Task, from: number): number {
  let i = Math.max(from, 0);
  while (!isDue(t, i)) { i++; if (i > from + 200) return -1; }
  return i;
}

export type Tick = { by: number; at: string; legacy?: string };

// A tick on a retired combined job counts for each job that replaced it, unless that job has its own tick.
export function withLegacy(ticks: Record<string, Tick>): Record<string, Tick> {
  const out = { ...ticks };
  for (const k of Object.keys(ticks)) {
    const sep = k.indexOf("_");
    const wk = k.slice(0, sep), id = k.slice(sep + 1);
    for (const t of TASKS) {
      const reps = Array.isArray(t.replaces) ? t.replaces : t.replaces ? [t.replaces] : [];
      if (reps.includes(id) && !out[`${wk}_${t.id}`]) out[`${wk}_${t.id}`] = { ...ticks[k], legacy: k } as Tick;
    }
  }
  return out;
}

export function weekIndexOfId(id: string): number {
  const [y, m, d] = id.split("-").map(Number);
  return weekIndexOf(new Date(y, m - 1, d));
}

// Everything due in a week, plus any current job ticked that week even though it wasn't due
// (e.g. done early, or done before its schedule changed), so the work still shows and counts.
export function dutiesWithTicked(idx: number, ticks: Record<string, Tick>): Duty[] {
  if (idx < 0) return [];
  const due = dutiesFor(idx).filter((d) => !isPulled(idx, d.task.id, ticks));
  const extra = TASKS.filter((t) => !t.runsOnly && !isDue(t, idx) && !(t.until !== undefined && idx > t.until) && ticks[tickKey(idx, t.id)])
    .map((t) => ({ task: t, week: idx, owner: ownerFor(t, idx), key: tickKey(idx, t.id) }));
  const early = pulledInto(idx, ticks).flatMap(({ key, from, taskId }) => {
    const t = TASKS.find((x) => x.id === taskId);
    return t ? [{ task: t, week: idx, owner: ownerFor(t, from), key, pulledFrom: from }] : [];
  });
  return [...due, ...extra, ...early];
}

// Doing a future week's job early: ticking it writes
//   <week it was done>_early_<week it was due>_<taskId>
// so the job moves into the week it was done in (and counts there), and disappears from the
// future week. Owners are worked out from the week number alone, so the rotation for later weeks
// is unchanged; the job keeps the owner of the occurrence it came from. Unticking moves it back.
const EARLY_RE = /^(\d{4}-\d{2}-\d{2})_early_(\d{4}-\d{2}-\d{2})_(.+)$/;

export function earlyKey(doneWeek: number, dueWeek: number, taskId: string) {
  return `${weekId(doneWeek)}_early_${weekId(dueWeek)}_${taskId}`;
}

function earlyTicks(ticks: Record<string, Tick>) {
  const out: Array<{ key: string; done: number; from: number; taskId: string }> = [];
  for (const k of Object.keys(ticks)) {
    const m = EARLY_RE.exec(k);
    if (m) out.push({ key: k, done: weekIndexOfId(m[1]), from: weekIndexOfId(m[2]), taskId: m[3] });
  }
  return out;
}

export function pulledInto(idx: number, ticks: Record<string, Tick>) {
  return earlyTicks(ticks).filter((e) => e.done === idx);
}

export function isPulled(dueWeek: number, taskId: string, ticks: Record<string, Tick>) {
  return earlyTicks(ticks).some((e) => e.from === dueWeek && e.taskId === taskId);
}

// A missed occurrence that has been overtaken: the same job (rota or repeating custom) was ticked
// for a later occurrence, either in a later week or done early from a later week. Display only:
// the old one stays unticked and earns no minutes, it's just greyed out instead of nagging.
export function doneLater(taskId: string, week: number, ticks: Record<string, Tick>): boolean {
  const suffix = `_${taskId}`;
  for (const k of Object.keys(ticks)) {
    const m = EARLY_RE.exec(k);
    if (m) { if (m[3] === taskId && weekIndexOfId(m[2]) > week) return true; continue; }
    if (k.length === 10 + suffix.length && k.endsWith(suffix) && weekIndexOfId(k.slice(0, 10)) > week) return true;
  }
  return false;
}
