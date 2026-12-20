import { ds } from '../../utils/storage';
import type { MealType } from '../../data/schemas/nutrition/mealEntry';
import { type AwanTheme } from '../../hooks/useTheme';

export const MEAL_TYPES: ReadonlyArray<{ key: MealType; label: string }> = [
 { key: 'suhoor', label: 'SUHOOR' },
 { key: 'dejeuner', label: 'DÉJEUNER' },
 { key: 'diner', label: 'DÎNER' },
 { key: 'collation', label: 'COLLATION' },
];

const MONTHS_FR: ReadonlyArray<string> = [
 'JAN', 'FÉV', 'MAR', 'AVR', 'MAI', 'JUIN',
 'JUIL', 'AOÛT', 'SEPT', 'OCT', 'NOV', 'DÉC',
];

function shiftDate(date: string, deltaDays: number): string {
 const d = new Date(`${date}T00:00:00`);
 d.setDate(d.getDate() + deltaDays);
 return ds(d);
}

function formatDayLabel(date: string): string {
 const today = ds(new Date());
 const yesterday = shiftDate(today, -1);
 if (date === today) return "AUJOURD'HUI";
 if (date === yesterday) return 'HIER';
 const d = new Date(`${date}T00:00:00`);
 const month = MONTHS_FR[d.getMonth()] ?? '';
 return `${d.getDate()} ${month}`;
}
void formatDayLabel;

export function calcMacros(
 food: { kcal: number; p: number; c: number; f: number; fiberG?: number },
 grams: number,
): { kcal: number; p: number; c: number; f: number; fiberG?: number } {
 const ratio = grams / 100;
 return {
 kcal: Math.round(food.kcal * ratio),
 p: Math.round(food.p * ratio * 10) / 10,
 c: Math.round(food.c * ratio * 10) / 10,
 f: Math.round(food.f * ratio * 10) / 10,
 ...(food.fiberG !== undefined ? { fiberG: Math.round(food.fiberG * ratio * 10) / 10 } : {}),
 };
}

// ─── Progress Bar ─────────────────────────────────────────────────────────────

export function statusColor(actual: number, target: number, t: Pick<AwanTheme, 'statusOk' | 'statusWarn' | 'danger'>): string {
 if (target <= 0) return t.statusWarn;
 const ratio = actual / target;
 const delta = Math.abs(ratio - 1);
 if (delta <= 0.1) return t.statusOk;
 if (delta <= 0.2) return t.statusWarn;
 return t.danger;
}
