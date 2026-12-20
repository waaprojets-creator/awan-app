import type { PrayerLogLatest } from '@/data/schemas/islam/prayerLog';
import type { MealEntryLatest } from '@/data/schemas/nutrition/mealEntry';
import type { SleepEntryLatest } from '@/data/schemas/sleep/sleepEntry';
import type { WorkoutSessionLatest } from '@/data/schemas/sport/routine';
import type { ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';
import { type DayScheduleLatest } from '@/data/schemas/planning/daySchedule';

// ─── Types ────────────────────────────────────────────────────────────────────
export type TimeView = 'jour' | 'semaine' | 'mois' | 'annee';
export type LayerKey = 'sommeil' | 'islam' | 'nutrition' | 'travail' | 'sport' | 'trajet' | 'libre';

export interface DayLayers {
  date: string;
  sommeilH: number;
  islamH: number;
  nutritionH: number;
  travailH: number;
  sportH: number;
  trajetH: number;
  libreH: number;
}

export interface DaySlot {
  startMin: number;
  durationMin: number;
  layer: LayerKey;
}

export interface AllData {
  sessions: WorkoutSessionLatest[];
  sleepByDate: Record<string, SleepEntryLatest>;
  mealsByDate: Record<string, MealEntryLatest[]>;
  prayersByDate: Record<string, PrayerLogLatest>;
  scheduleByDate: Record<string, DayScheduleLatest>;
  taskMap: Record<string, ScheduleTaskLatest>;
}

// ─── Layer definitions ────────────────────────────────────────────────────────
