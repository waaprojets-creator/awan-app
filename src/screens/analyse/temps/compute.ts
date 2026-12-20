import { format, startOfWeek, endOfWeek, eachDayOfInterval, addDays, addWeeks, addMonths, startOfMonth, endOfMonth, getISOWeek, getYear, startOfYear, endOfYear, addYears } from 'date-fns';
import { fr } from 'date-fns/locale';
import { PRAYER_NAMES } from '@/data/schemas/islam/prayerLog';
import { ds } from '@/utils/storage';
import { type AwanTheme } from '@/hooks/useTheme';
import type { TimeView, LayerKey, DayLayers, DaySlot, AllData } from './types';

export function getLayers(t: Pick<AwanTheme, 'statusInfo' | 'statusSpirit' | 'statusOk' | 'text' | 'statusWarn' | 'mute' | 'border'>): { key: LayerKey; label: string; color: string }[] {
  return [
    { key: 'sommeil',   label: 'SOMMEIL',       color: t.statusInfo },
    { key: 'islam',     label: 'ISLAM',          color: t.statusSpirit },
    { key: 'nutrition', label: 'NUTRITION',      color: t.statusOk },
    { key: 'travail',   label: 'TRAVAIL',        color: t.text },
    { key: 'sport',     label: 'SPORT',          color: t.statusWarn },
    { key: 'trajet',    label: 'TRAJETS (V5)',   color: t.mute },
    { key: 'libre',     label: 'TEMPS LIBRE',    color: t.border },
  ];
}

// ─── Canonical times (minutes from midnight) ─────────────────────────────────
const PRAYER_TIMES: Record<string, number> = {
  fajr: 300, dhuhr: 750, asr: 930, maghrib: 1110, isha: 1230,
};
const MEAL_TIMES: Record<string, number> = {
  suhoor: 300, dejeuner: 750, diner: 1140, collation: 960,
};

// ─── Helpers ─────────────────────────────────────────────────────────────────
function hhmmToMin(hhmm: string): number {
  const parts = hhmm.split(':').map(Number);
  return (parts[0] ?? 0) * 60 + (parts[1] ?? 0);
}

export function computeDayLayers(date: string, data: AllData): DayLayers {
  const sleep = data.sleepByDate[date];
  const sommeilH = sleep?.durationH ?? 0;

  const prayers = data.prayersByDate[date];
  const donePrayers = prayers
    ? PRAYER_NAMES.filter(p => prayers.prayers[p]).length
    : 0;
  const islamH = donePrayers * 0.25;

  const meals = data.mealsByDate[date] ?? [];
  const nutritionH = meals.length * 0.5;

  const schedule = data.scheduleByDate[date];
  let travailH = 0;
  if (schedule) {
    schedule.slots.forEach(slot => {
      const task = data.taskMap[slot.taskId];
      if (task?.timeCategory === 'production') {
        travailH += (slot.endMin - slot.startMin) / 60;
      }
    });
    travailH = parseFloat(travailH.toFixed(2));
  }

  const daySessions = data.sessions.filter(s => s.date === date);
  const sportH = daySessions.reduce((sum, s) => sum + s.duration / 3600, 0);

  const trajetH = 0; // V5 — GPS tracker

  const total = sommeilH + islamH + nutritionH + travailH + sportH + trajetH;
  const libreH = Math.max(0, 24 - total);

  return { date, sommeilH, islamH, nutritionH, travailH, sportH, trajetH, libreH };
}

export function computeDaySlots(date: string, data: AllData): DaySlot[] {
  const slots: DaySlot[] = [];

  // Sleep
  const sleep = data.sleepByDate[date];
  if (sleep && sleep.durationH > 0) {
    const durationMin = Math.round(sleep.durationH * 60);
    const wakeMin = sleep.wakeTime ? hhmmToMin(sleep.wakeTime) : 420;
    let bedMin = wakeMin - durationMin;
    if (bedMin < 0) bedMin += 1440;
    slots.push({ startMin: bedMin, durationMin, layer: 'sommeil' });
  }

  // Prayers
  const prayers = data.prayersByDate[date];
  if (prayers) {
    PRAYER_NAMES.forEach(p => {
      if (prayers.prayers[p]) {
        slots.push({
          startMin: PRAYER_TIMES[p] ?? 0,
          durationMin: 15,
          layer: 'islam',
        });
      }
    });
  }

  // Meals
  const meals = data.mealsByDate[date] ?? [];
  meals.forEach(meal => {
    let startMin: number;
    if (meal.timeHHMM) {
      startMin = hhmmToMin(meal.timeHHMM);
    } else {
      const mealType = meal.meal ?? (meal.mealLabel as string | undefined) ?? '';
      startMin = MEAL_TIMES[mealType] ?? MEAL_TIMES['dejeuner'] ?? 750;
    }
    slots.push({ startMin, durationMin: 30, layer: 'nutrition' });
  });

  // Workouts
  data.sessions
    .filter(s => s.date === date)
    .forEach(s => {
      const d = new Date(s.startTime);
      const startMin = d.getHours() * 60 + d.getMinutes();
      const durationMin = Math.round(s.duration / 60);
      slots.push({ startMin, durationMin, layer: 'sport' });
    });

  // Work slots from planning.schedule (real booked slots)
  const schedule = data.scheduleByDate[date];
  if (schedule) {
    schedule.slots.forEach(slot => {
      const task = data.taskMap[slot.taskId];
      if (!task) return;
      const layer: LayerKey =
        task.timeCategory === 'production' ? 'travail' :
        task.timeCategory === 'friction'   ? 'trajet'  :
        task.timeCategory === 'somatique'  ? 'sport'   : 'libre';
      slots.push({ startMin: slot.startMin, durationMin: slot.endMin - slot.startMin, layer });
    });
  }

  return slots;
}

// ─── Period computation ───────────────────────────────────────────────────────
export function computePeriod(view: TimeView, offset: number): { label: string; days: string[] } {
  const today = new Date();

  if (view === 'jour') {
    const d = addDays(today, offset);
    const label = format(d, 'EEE d MMM', { locale: fr }).toUpperCase();
    return { label, days: [ds(d)] };
  }

  if (view === 'semaine') {
    const base = addWeeks(today, offset);
    const start = startOfWeek(base, { weekStartsOn: 1 });
    const end = endOfWeek(base, { weekStartsOn: 1 });
    const weekNum = getISOWeek(start);
    const startLabel = format(start, 'd', { locale: fr });
    const endLabel = format(end, 'd MMM', { locale: fr }).toUpperCase();
    const label = `SEM ${weekNum} · ${startLabel}–${endLabel}`;
    const days = eachDayOfInterval({ start, end }).map(d => ds(d));
    return { label, days };
  }

  if (view === 'mois') {
    const base = addMonths(today, offset);
    const start = startOfMonth(base);
    const end = endOfMonth(base);
    const label = format(base, 'MMMM yyyy', { locale: fr }).toUpperCase();
    const days = eachDayOfInterval({ start, end }).map(d => ds(d));
    return { label, days };
  }

  // annee
  const base = addYears(today, offset);
  const start = startOfYear(base);
  const end = endOfYear(base);
  const label = String(getYear(base));
  const days = eachDayOfInterval({ start, end }).map(d => ds(d));
  return { label, days };
}
