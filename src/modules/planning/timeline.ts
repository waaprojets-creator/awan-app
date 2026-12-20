import { getStorage } from '@/data/storage/storageService';
import { Planner } from '@/modules/planning/api';

import { WorkoutService } from '@/services/workoutService';
import { MealService } from '@/services/mealService';
import { IslamService } from '@/services/islamService';
import { SleepService } from '@/services/sleepService';
import { MeasurementService } from '@/services/measurementService';
import { WeightService } from '@/services/weightService';
import { JournalService } from '@/services/journalService';
import { HabitOccurrenceService } from '@/services/habitOccurrenceService';
import { WaterService } from '@/services/waterService';
import { TaskDoneService } from '@/services/taskDoneService';
import { SpiritualService } from '@/utils/spiritualService';
import { prayerTimesFor } from '@/utils/prayerSchedule';
import type { WaterIntakeLatest } from '@/data/schemas/nutrition/waterIntake';
import { isSanctuarized } from './sanctuary';
import { shouldDelegate } from '@/modules/finance/econometrics';
import { FinanceService } from '@/services/financeService';

import type { WorkoutSessionLatest } from '@/data/schemas/sport/routine';
import type { MealEntryLatest } from '@/data/schemas/nutrition/mealEntry';
import { PRAYER_NAMES, type PrayerLogLatest, type PrayerName } from '@/data/schemas/islam/prayerLog';
import type { QuranSessionLatest } from '@/data/schemas/islam/quranSession';
import type { SleepEntryLatest } from '@/data/schemas/sleep/sleepEntry';
import type { MeasurementLatest } from '@/data/schemas/anthropo/measurement';
import type { WeightEntryLatest } from '@/data/schemas/body/weightEntry';
import type { JournalEntryLatest } from '@/data/schemas/journal/journalEntry';
import type { HabitOccurrenceLatest } from '@/data/schemas/habits/habitOccurrence';
import type { ScheduleTaskLatest, TimeCategory } from '@/data/schemas/planning/scheduleTask';
import { tasksForDate } from './occurrences';
import type { DayScheduleLatest, ScheduledSlot } from '@/data/schemas/planning/daySchedule';
import { TASK_TYPE_META, type TaskType } from '@/data/schemas/planning/taskType';

// ─────────────────────────────────────────────────────────────────────────────
// Visionneur AWAN dans le temps.
//
// Pour une date donnée, agrège toutes les activités AWAN (lues via les requêtes
// `getByDate` de chaque domaine) en une liste unifiée et typée, placée dans le
// temps. Read-only sur les domaines : le Planning rend visible ce qui est déjà
// enregistré ; il n'écrit que ses propres tâches (type `tache`, via Planner).
// ─────────────────────────────────────────────────────────────────────────────

export interface TimelineItem {
  /** Clé unique dans la journée (préfixe type + id source). */
  id: string;
  type: TaskType;
  /** 'logged' = activité réellement enregistrée · 'planned' = tâche planifiée. */
  origin: 'logged' | 'planned';
  title: string;
  subtitle: string | null;
  /** Minutes depuis minuit (heure locale). null = non daté (marqueur sans heure). */
  startMin: number | null;
  /** Fin du bloc (minutes). null = ponctuel (pas de durée placée). */
  endMin: number | null;
  durationMin: number | null;
  /** Tâches planifiées / prières : statut de complétion. null = non applicable. */
  done: boolean | null;
  timeCategory: TimeCategory;
  /** Préfixe de clé storage source (trace). */
  sourceKey: string;
  /** Bloc sanctuarisé (sport, prière, Deep Work) : couleur distincte, jamais déplacé (J3). */
  locked?: boolean;
  /** Tâche de friction moins chère déléguée que la VHN : badge « À déléguer » (J6). */
  delegate?: boolean;
}

/** Données brutes d'une journée, déjà récupérées via les `getByDate` des domaines. */
export interface TimelineSources {
  sessions: WorkoutSessionLatest[];
  meals: MealEntryLatest[];
  prayerLog: PrayerLogLatest | null;
  quran: QuranSessionLatest[];
  sleep: SleepEntryLatest[];
  measurement: MeasurementLatest | null;
  weight: WeightEntryLatest | null;
  journal: JournalEntryLatest[];
  habits: HabitOccurrenceLatest[];
  /** Tâches actives planifiées pour la date. */
  tasks: ScheduleTaskLatest[];
  /** Résultat du scheduler (slots placés) pour la date, si calculé. */
  schedule: DayScheduleLatest | null;
  /** Jour affiché (identifiants des prières à venir). */
  date?: string;
  /** Hydratation du jour (J3). */
  water?: WaterIntakeLatest | null;
  /** Horaires théoriques des prières du jour : les prières non faites y apparaissent à venir (J3). */
  prayerTimes?: Record<PrayerName, string> | null;
  /** Coches des occurrences de tâches récurrentes du jour (J2). */
  doneTaskIds?: ReadonlySet<string>;
  /** Valeur horaire nette (J6) ; null/absent = pas de badge de délégation. */
  vhn?: number | null;
}

// ── Helpers temps ──────────────────────────────────────────────────────────────

/** "HH:MM" → minutes depuis minuit. */
export function hhmmToMin(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** timestamp unix ms → minutes depuis minuit (heure locale). */
export function tsToMin(timestamp: number): number {
  const d = new Date(timestamp);
  return d.getHours() * 60 + d.getMinutes();
}

const PRAYER_LABELS: Record<PrayerName, string> = {
  fajr_sunnah: 'Sunna Fajr',
  sobh: 'Sobh',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
  witr: 'Witr',
};

function metaCat(type: TaskType): TimeCategory {
  return TASK_TYPE_META[type].timeCategory;
}

// ── Mappers (purs) ───────────────────────────────────────────────────────────

export function mapWorkout(s: WorkoutSessionLatest): TimelineItem {
  const startMin = tsToMin(s.startTime);
  const dur = s.durationMin ?? 0;
  return {
    id: `sport.${s.id}`,
    type: 'sport',
    origin: 'logged',
    title: s.name,
    subtitle: s.rpe != null ? `RPE ${s.rpe}` : null,
    startMin,
    endMin: s.endTime != null ? tsToMin(s.endTime) : startMin + dur,
    durationMin: s.durationMin ?? null,
    done: true,
    timeCategory: metaCat('sport'),
    sourceKey: 'sport.session',
    locked: true,
  };
}

export function mapMeal(m: MealEntryLatest): TimelineItem {
  return {
    id: `nutrition.${m.id}`,
    type: 'nutrition',
    origin: 'logged',
    title: m.name,
    subtitle: `${Math.round(m.kcal)} kcal`,
    startMin: m.timeHHMM ? hhmmToMin(m.timeHHMM) : tsToMin(m.timestamp),
    endMin: null,
    durationMin: null,
    done: true,
    timeCategory: metaCat('nutrition'),
    sourceKey: 'nutrition.meal',
  };
}

/**
 * Prières du jour. Accomplies : enregistrées, à leur heure de journal. Non
 * accomplies : à venir, à l'heure théorique (`times`), si elle est fournie.
 */
export function mapPrayers(
  log: PrayerLogLatest | null,
  times: Record<PrayerName, string> | null = null,
  date: string | null = log?.date ?? null,
): TimelineItem[] {
  const out: TimelineItem[] = [];
  for (const p of PRAYER_NAMES) {
    const done = log?.prayers[p] === true;
    if (!done && !times) continue;
    const t = (done ? log?.prayerTimes?.[p] : null) ?? times?.[p] ?? null;
    out.push({
      id: `islam.prayer.${date}.${p}`,
      type: 'islam',
      origin: done ? 'logged' : 'planned',
      title: PRAYER_LABELS[p],
      subtitle: 'Prière',
      startMin: t ? hhmmToMin(t) : null,
      endMin: null,
      durationMin: null,
      done,
      timeCategory: metaCat('islam'),
      sourceKey: 'islam.prayer',
      locked: true,
    });
  }
  return out;
}

/** Prises d'eau du jour, une ligne par prise. */
export function mapWater(w: WaterIntakeLatest): TimelineItem[] {
  return w.entries.map((e, i) => ({
    id: `nutrition.water.${w.date}.${i}`,
    type: 'nutrition' as const,
    origin: 'logged' as const,
    title: `Eau · ${e.ml} ml`,
    subtitle: `Total ${w.totalMl} ml`,
    startMin: hhmmToMin(e.timeHHMM),
    endMin: null,
    durationMin: null,
    done: null,
    timeCategory: metaCat('nutrition'),
    sourceKey: 'nutrition.water',
  }));
}

export function mapQuran(q: QuranSessionLatest): TimelineItem {
  const startMin = tsToMin(q.timestamp);
  const durationMin = q.durationMin ?? null;
  return {
    id: `islam.quran.${q.id}`,
    type: 'islam',
    origin: 'logged',
    title: `Coran — ${q.ayahsRead} ayahs`,
    subtitle: null,
    startMin,
    endMin: durationMin != null ? startMin + durationMin : null,
    durationMin,
    done: true,
    timeCategory: metaCat('islam'),
    sourceKey: 'islam.quran.session',
  };
}

export function mapSleep(e: SleepEntryLatest): TimelineItem {
  return {
    id: `sommeil.${e.id}`,
    type: 'sommeil',
    origin: 'logged',
    title: `Sommeil — ${e.durationH} h`,
    subtitle: `Qualité ${e.quality}/5`,
    startMin: e.bedtime ? hhmmToMin(e.bedtime) : null,
    endMin: e.wakeTime ? hhmmToMin(e.wakeTime) : null,
    durationMin: Math.round(e.durationH * 60),
    done: true,
    timeCategory: metaCat('sommeil'),
    sourceKey: 'sleep.entry',
  };
}

export function mapMeasurement(m: MeasurementLatest): TimelineItem {
  const bf = m.bf_pct_jp7 ?? m.body_fat_pct;
  return {
    id: `mensuration.measure.${m.date}`,
    type: 'mensuration',
    origin: 'logged',
    title: 'Mensuration',
    subtitle: bf != null ? `MG ${bf}%` : null,
    startMin: tsToMin(m.savedAt),
    endMin: null,
    durationMin: null,
    done: true,
    timeCategory: metaCat('mensuration'),
    sourceKey: 'anthropo.measurement',
  };
}

export function mapWeight(w: WeightEntryLatest): TimelineItem {
  return {
    id: `mensuration.weight.${w.date}`,
    type: 'mensuration',
    origin: 'logged',
    title: w.weight != null ? `Poids — ${w.weight} kg` : 'BPM repos',
    subtitle: w.bpm_rest != null ? `${w.bpm_rest} bpm` : null,
    startMin: tsToMin(w.savedAt),
    endMin: null,
    durationMin: null,
    done: true,
    timeCategory: metaCat('mensuration'),
    sourceKey: 'weight.entry',
  };
}

export function mapJournal(j: JournalEntryLatest): TimelineItem {
  return {
    id: `journal.${j.id}`,
    type: 'journal',
    origin: 'logged',
    title: 'Journal',
    subtitle: `Humeur ${j.mood}/5`,
    startMin: tsToMin(j.timestamp),
    endMin: null,
    durationMin: null,
    done: true,
    timeCategory: metaCat('journal'),
    sourceKey: 'journal.entry',
  };
}

export function mapHabit(h: HabitOccurrenceLatest): TimelineItem {
  const startMin = h.timeHHMM ? hhmmToMin(h.timeHHMM) : tsToMin(h.timestamp);
  const durationMin = h.durationMin ?? null;
  return {
    id: `habitude.${h.id}`,
    type: 'habitude',
    origin: 'logged',
    title: h.habitName,
    subtitle: null,
    startMin,
    endMin: durationMin != null ? startMin + durationMin : null,
    durationMin,
    done: true,
    timeCategory: metaCat('habitude'),
    sourceKey: 'habit.occurrence',
  };
}

/** `doneToday` : coche de l'occurrence du jour, pour une tâche récurrente. */
export function mapTask(t: ScheduleTaskLatest, slot: ScheduledSlot | null, doneToday = false, vhn: number | null = null): TimelineItem {
  const startMin = slot ? slot.startMin : (t.timeHHMM ? hhmmToMin(t.timeHHMM) : null);
  const endMin = slot ? slot.endMin : (startMin != null ? startMin + t.durationMin : null);
  return {
    id: `tache.${t.id}`,
    type: 'tache',
    origin: 'planned',
    title: t.title,
    subtitle: t.domain,
    startMin,
    endMin,
    durationMin: t.durationMin,
    done: t.rrule ? doneToday : t.status === 'done',
    timeCategory: t.timeCategory ?? null,
    sourceKey: 'planning.task',
    locked: slot?.locked ?? isSanctuarized(t),
    delegate: shouldDelegate(t, vhn),
  };
}

// ── Assemblage (pur) ─────────────────────────────────────────────────────────

/** Trie par heure de début (non datés en fin), puis par titre. */
export function sortTimeline(items: TimelineItem[]): TimelineItem[] {
  return [...items].sort((a, b) => {
    const am = a.startMin ?? Number.POSITIVE_INFINITY;
    const bm = b.startMin ?? Number.POSITIVE_INFINITY;
    if (am !== bm) return am - bm;
    return a.title.localeCompare(b.title);
  });
}

/** Construit la timeline triée d'une journée à partir des données déjà récupérées. */
export function assembleTimeline(sources: TimelineSources): TimelineItem[] {
  const items: TimelineItem[] = [];

  for (const s of sources.sessions) items.push(mapWorkout(s));
  for (const m of sources.meals) items.push(mapMeal(m));
  const prayerDate = sources.date ?? sources.prayerLog?.date ?? null;
  items.push(...mapPrayers(sources.prayerLog, sources.prayerTimes ?? null, prayerDate));
  if (sources.water) items.push(...mapWater(sources.water));
  for (const q of sources.quran) items.push(mapQuran(q));
  for (const e of sources.sleep) items.push(mapSleep(e));
  if (sources.measurement) items.push(mapMeasurement(sources.measurement));
  if (sources.weight) items.push(mapWeight(sources.weight));
  for (const j of sources.journal) items.push(mapJournal(j));
  for (const h of sources.habits) items.push(mapHabit(h));
  for (const t of sources.tasks) {
    const slot = sources.schedule?.slots.find(sl => sl.taskId === t.id) ?? null;
    items.push(mapTask(t, slot, sources.doneTaskIds?.has(t.id) ?? false, sources.vhn ?? null));
  }

  return sortTimeline(items);
}

// ── Service (I/O) ────────────────────────────────────────────────────────────

export const TimelineService = {
  /** Agrège toutes les activités AWAN d'une date via les requêtes getByDate. */
  async getByDate(date: string): Promise<TimelineItem[]> {
    const storage = await getStorage();
    const planner = new Planner(storage);

    const [
      sessions, meals, prayerLog, quran, sleep,
      measurement, weight, journal, habits, activeTasks, schedule, water, doneTaskIds,
    ] = await Promise.all([
      WorkoutService.getSessionsByDate(date),
      MealService.getByDate(date),
      IslamService.getPrayerLog(date),
      IslamService.getQuranSessionsByDate(date),
      SleepService.getByDate(date),
      MeasurementService.getByDate(date),
      WeightService.getByDate(date),
      JournalService.getByDate(date),
      HabitOccurrenceService.getByDate(date),
      planner.getActiveTasks(),
      planner.getSchedule(date),
      WaterService.getByDate(date),
      TaskDoneService.getByDate(date),
    ]);
    // VHN : tolérée absente (profil non saisi ou calcul en échec → pas de badge).
    const vhn = await FinanceService.econometrics(date).then((e) => e.vhn).catch(() => null);

    const tasks = tasksForDate(activeTasks, date);
    const prayerTimes = prayerTimesFor(date, SpiritualService.getCachedLocation());
    return assembleTimeline({
      sessions, meals, prayerLog, quran, sleep,
      measurement, weight, journal, habits, tasks, schedule,
      date, water, prayerTimes, doneTaskIds, vhn,
    });
  },
};
