import type { ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';

/**
 * Blocs sanctuarisés (J3) : sport, prières (domaine islam) et Deep Work.
 * Placés à heure fixe, ils passent avant toute autre ancre et le scheduler ne
 * les déplace jamais. Deep Work : étiquette « deep work » (casse, tiret ou
 * espace indifférents), ex. `Deep Work`, `deep-work`, `deepwork`.
 */
const SANCTUARY_DOMAINS = new Set(['sport', 'islam']);

export function isDeepWorkTag(tag: string): boolean {
  return tag.toLowerCase().replace(/[\s_-]+/g, '') === 'deepwork';
}

/** Bloc Deep Work (J7) : étiquette « deep work ». */
export function isDeepWork(task: Pick<ScheduleTaskLatest, 'tags'>): boolean {
  return task.tags.some(isDeepWorkTag);
}

export function isSanctuarized(task: Pick<ScheduleTaskLatest, 'domain' | 'tags'>): boolean {
  return SANCTUARY_DOMAINS.has(task.domain) || task.tags.some(isDeepWorkTag);
}
