import { describe, it, expect } from 'vitest';
import { buildSchedule } from '@/modules/planning/engine/greedy';
import type { ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';
import type { ScheduledSlot } from '@/data/schemas/planning/daySchedule';

// Référence : l'algorithme d'avant l'optimisation J1 (fenêtres libres recalculées
// et retriées pour chaque tâche). Le placement optimisé doit donner exactement
// les mêmes créneaux et les mêmes tâches non placées.
const CFG = { dayStartMin: 360, dayEndMin: 1320, gapMin: 5 };
const toMin = (h: string) => { const [a, b] = h.split(':').map(Number); return (a ?? 0) * 60 + (b ?? 0); };

function reference(date: string, tasks: ScheduleTaskLatest[]) {
  const active = tasks.filter(t => t.status === 'active' && t.scheduledDate === date);
  const placed = new Map<string, ScheduledSlot>();
  const unscheduled: string[] = [];
  const conflict = (s: number, e: number) => [...placed.values()].some(p => s < p.endMin && e > p.startMin);
  for (const t of active) {
    if (t.priority !== 1 || !t.timeHHMM) continue;
    const s = toMin(t.timeHHMM); const e = s + t.durationMin;
    if (conflict(s, e)) unscheduled.push(t.id); else placed.set(t.id, { taskId: t.id, startMin: s, endMin: e });
  }
  const flexible = active.filter(t => !(t.priority === 1 && t.timeHHMM)).sort((a, b) => a.priority - b.priority);
  for (const t of flexible) {
    const occ = [...placed.values()].map((s): [number, number] => [s.startMin, s.endMin + CFG.gapMin]).sort((a, b) => a[0] - b[0]);
    const wins: Array<[number, number]> = []; let c = CFG.dayStartMin;
    for (const [os, oe] of occ) { if (os > c) wins.push([c, os]); c = Math.max(c, oe); }
    if (c < CFG.dayEndMin) wins.push([c, CFG.dayEndMin]);
    const earliest = t.dependsOn.reduce((m, d) => { const p = placed.get(d); return p ? Math.max(m, p.endMin + CFG.gapMin) : m; }, CFG.dayStartMin);
    let slot: ScheduledSlot | null = null;
    for (const [ws, we] of wins) { const s = Math.max(ws, earliest); if (we - s >= t.durationMin) { slot = { taskId: t.id, startMin: s, endMin: s + t.durationMin }; break; } }
    if (slot) placed.set(t.id, slot); else unscheduled.push(t.id);
  }
  return { slots: [...placed.values()].sort((a, b) => a.startMin - b.startMin), unscheduled };
}

// Générateur pseudo-aléatoire déterministe (mulberry32).
function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const D = '2026-12-21';
function randomTasks(seed: number, n: number): ScheduleTaskLatest[] {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => {
    const anchored = r() < 0.2;
    const h = 5 + Math.floor(r() * 18);
    return {
      v: 5, id: `t${i}`, date: D, scheduledDate: r() < 0.9 ? D : '2026-12-22',
      title: `T${i}`, durationMin: 5 + Math.floor(r() * 120), priority: (1 + Math.floor(r() * 3)) as 1 | 2 | 3,
      domain: 'general', tags: [], dependsOn: i > 0 && r() < 0.2 ? [`t${Math.floor(r() * i)}`] : [],
      timeHHMM: anchored ? `${String(h).padStart(2, '0')}:${r() < 0.5 ? '00' : '30'}` : undefined,
      status: r() < 0.9 ? 'active' : 'done', timeCategory: null, rrule: null,
    };
  });
}

describe('buildSchedule optimisé — équivalence avec l\'algorithme de référence', () => {
  it.each([5, 20, 60, 150, 300])('%i tâches, 40 jeux aléatoires : créneaux identiques', (n) => {
    for (let seed = 1; seed <= 40; seed++) {
      const tasks = randomTasks(seed * 1000 + n, n);
      const out = buildSchedule(D, tasks, CFG);
      const ref = reference(D, tasks);
      expect(out.slots).toEqual(ref.slots);
      expect(out.unscheduled).toEqual(ref.unscheduled);
    }
  });
});
