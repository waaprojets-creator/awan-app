import { NutritionProfileService } from '../../services/nutritionProfileService';

// ─── Nutrition Profile (TDEE) ─────────────────────────────────────────────────

export type Activity = 'sedentary' | 'light' | 'moderate' | 'active' | 'veryActive';
export type Goal = 'lose' | 'maintain' | 'gain';

export interface NutritionProfile {
 weightKg: number;
 heightCm: number;
 age: number;
 activity: Activity;
 goal: Goal;
 targetKcal: number;
 targetP: number;
 targetC: number;
 targetF: number;
}

const ACTIVITY_FACTORS: Record<Activity, number> = {
 sedentary: 1.2,
 light: 1.375,
 moderate: 1.55,
 active: 1.725,
 veryActive: 1.9,
};

export function computeProfile(
 weightKg: number,
 heightCm: number,
 age: number,
 activity: Activity,
 goal: Goal,
 sex: 'male' | 'female' = 'male',
): NutritionProfile {
 // Mifflin-St Jeor: +5 for male, −161 for female
 const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
 const tdee = bmr * ACTIVITY_FACTORS[activity];
 const goalDelta = goal === 'gain' ? 300 : goal === 'lose' ? -300 : 0;
 const targetKcal = Math.round(tdee + goalDelta);
 const targetP = Math.round(weightKg * 1.8);
 const targetC = Math.round((targetKcal * 0.45) / 4);
 const targetF = Math.round((targetKcal * 0.25) / 9);
 return { weightKg, heightCm, age, activity, goal, targetKcal, targetP, targetC, targetF };
}

export function loadProfile(): NutritionProfile | null {
 return NutritionProfileService.getCached();
}

export function saveProfile(p: NutritionProfile): void {
 void NutritionProfileService.save({ v: 1, ...p });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
