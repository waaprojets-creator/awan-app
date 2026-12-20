import type { ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';
import type { DayScheduleLatest, ScheduledSlot } from '@/data/schemas/planning/daySchedule';
import { dateId } from '@/utils/id';
import { tasksForDate } from '../occurrences';
import { isSanctuarized } from '../sanctuary';

export interface SchedulerConfig {
  dayStartMin: number;
  dayEndMin: number;
  gapMin: number;
}

const DEFAULT_CONFIG: SchedulerConfig = {
  dayStartMin: 360,
  dayEndMin: 1320,
  gapMin: 5,
};

export function buildSchedule(
  date: string,
  tasks: ScheduleTaskLatest[],
  config: Partial<SchedulerConfig> = {},
): DayScheduleLatest {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  const active = tasksForDate(tasks, date);

  const placed = new Map<string, ScheduledSlot>();
  // Intervalles occupés [début, fin + gap], triés par début et tenus à jour à
  // chaque placement : évite de retrier tous les créneaux pour chaque tâche
  // (O(n² log n) → O(n²) à faible constante ; J1 : 300 tâches < 8 ms).
  const occupied: Array<[number, number]> = [];
  const place = (slot: ScheduledSlot) => {
    placed.set(slot.taskId, slot);
    insertSorted(occupied, [slot.startMin, slot.endMin + cfg.gapMin]);
  };
  const unscheduled: string[] = [];

  // Ancres : blocs sanctuarisés à heure fixe d'abord (sport, prières, Deep Work :
  // jamais déplacés, quelle que soit leur priorité), puis priorité 1 à heure fixe.
  // Une ancre ordinaire en conflit avec un bloc sanctuarisé reste non placée.
  const isAnchor = (t: ScheduleTaskLatest) => !!t.timeHHMM && (t.priority === 1 || isSanctuarized(t));
  const anchors = [
    ...active.filter(t => isAnchor(t) && isSanctuarized(t)),
    ...active.filter(t => isAnchor(t) && !isSanctuarized(t)),
  ];
  for (const task of anchors) {
    const start = timeToMin(task.timeHHMM!);
    const end = start + task.durationMin;
    if (hasConflict(start, end, placed)) {
      unscheduled.push(task.id);
    } else {
      const locked = isSanctuarized(task);
      place({ taskId: task.id, startMin: start, endMin: end, ...(locked ? { locked } : {}) });
    }
  }

  // Le reste (sans heure fixe, ou heure indicative en priorité 2-3) = placement greedy
  // Blocs sanctuarisés sans heure (Deep Work notamment, J7) placés d'abord :
  // leur créneau est réservé avant toute tâche ordinaire, friction comprise,
  // et verrouillé. Puis priorité 1 < 2 < 3.
  const flexible = active
    .filter(t => !isAnchor(t))
    .sort((a, b) => Number(isSanctuarized(b)) - Number(isSanctuarized(a)) || a.priority - b.priority);

  for (const task of flexible) {
    const slot = findBestSlot(task, placed, occupied, cfg);
    if (!slot) {
      unscheduled.push(task.id);
    } else {
      place(isSanctuarized(task) ? { ...slot, locked: true } : slot);
    }
  }

  const slots = [...placed.values()].sort((a, b) => a.startMin - b.startMin);

  return {
    v: 1,
    id: dateId(date),
    date,
    generatedAt: Date.now(),
    slots,
    unscheduled,
  };
}

function timeToMin(timeHHMM: string): number {
  const [h, m] = timeHHMM.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function findBestSlot(
  task: ScheduleTaskLatest,
  placed: Map<string, ScheduledSlot>,
  occupied: ReadonlyArray<readonly [number, number]>,
  cfg: SchedulerConfig,
): ScheduledSlot | null {
  const earliest = task.dependsOn.reduce((max, depId) => {
    const dep = placed.get(depId);
    return dep ? Math.max(max, dep.endMin + cfg.gapMin) : max;
  }, cfg.dayStartMin);

  // Parcours des fenêtres libres dans l'ordre, sans les matérialiser :
  // première fenêtre assez longue après `earliest`.
  const fits = (winStart: number, winEnd: number): ScheduledSlot | null => {
    const start = Math.max(winStart, earliest);
    return winEnd - start >= task.durationMin
      ? { taskId: task.id, startMin: start, endMin: start + task.durationMin }
      : null;
  };
  let cursor = cfg.dayStartMin;
  for (const [oStart, oEnd] of occupied) {
    if (oStart > cursor) {
      const slot = fits(cursor, oStart);
      if (slot) return slot;
    }
    cursor = Math.max(cursor, oEnd);
  }
  return cursor < cfg.dayEndMin ? fits(cursor, cfg.dayEndMin) : null;
}

/** Insère en gardant le tri par début (recherche dichotomique). */
function insertSorted(arr: Array<[number, number]>, item: [number, number]): void {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid]![0] <= item[0]) lo = mid + 1;
    else hi = mid;
  }
  arr.splice(lo, 0, item);
}

function hasConflict(start: number, end: number, placed: Map<string, ScheduledSlot>): boolean {
  for (const s of placed.values()) {
    if (start < s.endMin && end > s.startMin) return true;
  }
  return false;
}
