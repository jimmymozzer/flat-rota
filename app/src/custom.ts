// Jobs the two of you add yourselves: one-offs (every = null) and repeating ones.
// A repeating job is due in its start week and every `every` weeks after, until `until` (inclusive).
import type { Task } from "./tasks";
import { type Duty, type Tick, isPulled, pulledInto, weekId, weekIndexOfId } from "./schedule";

export type Custom = {
  id: string; week: string; name: string; owner: 0 | 1 | null; minutes: number;
  every: 1 | 2 | 4 | 8 | 12 | null; // null = one-off
  turns: boolean; // alternate owner each time, starting with `owner`
  until: string | null; // week id of the last week it's due; null = ongoing
};

export const newCustomId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

export function customDue(c: Custom, idx: number): boolean {
  const start = weekIndexOfId(c.week);
  if (idx < start) return false;
  if (!c.every) return idx === start;
  if (c.until && idx > weekIndexOfId(c.until)) return false;
  return (idx - start) % c.every === 0;
}

function ownerAt(c: Custom, idx: number): 0 | 1 {
  const o = (c.owner ?? 0) as 0 | 1;
  if (!c.every || !c.turns || c.owner === null) return o;
  const occ = Math.floor((idx - weekIndexOfId(c.week)) / c.every);
  return ((o + occ) % 2) as 0 | 1;
}

export function customDuty(c: Custom, idx: number): Duty {
  const task: Task = {
    id: `c-${c.id}`, name: c.name, area: "One-off", freq: c.every ?? 1, phase: 0, owner0: 0, minutes: c.minutes,
    kit: [], steps: [], custom: { id: c.id, anyone: c.owner === null, weekId: weekId(idx), every: c.every },
  };
  return { task, week: idx, owner: ownerAt(c, idx), key: `${weekId(idx)}_c-${c.id}`, anyone: c.owner === null };
}

// Due that week, minus any occurrence done early in an earlier week, plus future occurrences
// done early in this week (the _early_ ticks, same as the rota jobs).
export function customDutiesFor(customs: Custom[], idx: number, ticks: Record<string, Tick> = {}): Duty[] {
  const due = customs.filter((c) => customDue(c, idx) && !isPulled(idx, `c-${c.id}`, ticks)).map((c) => customDuty(c, idx));
  const early = pulledInto(idx, ticks).flatMap(({ key, from, taskId }) => {
    const c = customs.find((x) => `c-${x.id}` === taskId);
    if (!c) return [];
    const d = customDuty(c, from);
    return [{ ...d, week: idx, key, pulledFrom: from }];
  });
  return [...due, ...early];
}

// One-offs carry over until ticked or removed. A repeating job carries over its most recent
// past occurrence if that wasn't ticked, like the rota jobs do.
export function customCarried(customs: Custom[], current: number, ticks: Record<string, Tick>): Duty[] {
  const out: Duty[] = [];
  for (const c of customs) {
    const start = weekIndexOfId(c.week);
    if (start >= current) continue;
    let prev = current - 1;
    if (c.every) { while (prev >= start && !customDue(c, prev)) prev--; if (prev < start) continue; }
    else prev = start;
    const d = customDuty(c, prev);
    if (!ticks[d.key] && !isPulled(prev, `c-${c.id}`, ticks)) out.push(d);
  }
  return out;
}

// The next week a repeating job is due, from `from` onwards; -1 if it has ended.
export function customNext(c: Custom, from: number): number {
  for (let i = Math.max(from, weekIndexOfId(c.week)); i < from + 60; i++) if (customDue(c, i)) return i;
  return -1;
}
