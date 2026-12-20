import { getStorage } from '@/data/storage/storageService';
import { Planner } from '@/modules/planning/api';
import { plannedOn } from '@/modules/planning/occurrences';
import { matchTask, type VoiceIntent } from '@/modules/voice/commands';
import { TaskActionService } from '@/services/taskActionService';
import { dateId } from '@/utils/storage';

export interface VoiceOutcome {
  ok: boolean;
  /** Message affiché à l'utilisateur. */
  message: string;
  /** Écran à ouvrir, le cas échéant. */
  route?: string;
}

/** Exécute une intention vocale sur les données locales du jour `date`. */
export const VoiceCommandService = {
  async execute(intent: VoiceIntent, date: string, now: number = Date.now()): Promise<VoiceOutcome> {
    switch (intent.kind) {
      case 'navigate':
        return { ok: true, message: `Ouverture : ${intent.label}`, route: intent.route };

      case 'add': {
        const planner = new Planner(await getStorage());
        await planner.saveTask({
          v: 5, id: dateId(date), date, scheduledDate: date, title: intent.title,
          durationMin: intent.durationMin, priority: 3, domain: 'general', tags: [], dependsOn: [],
          status: 'active', timeCategory: intent.category, rrule: null, createdAt: now,
        }, now);
        return { ok: true, message: `Ajouté : ${intent.title} (${intent.durationMin} min)` };
      }

      case 'complete':
      case 'postpone': {
        const planner = new Planner(await getStorage());
        const today = plannedOn(await planner.getAllTasks(), date);
        const t = matchTask(today, intent.query);
        if (!t) return { ok: false, message: `Aucune tâche du jour ne correspond à « ${intent.query} »` };
        if (intent.kind === 'complete') {
          const done = await TaskActionService.complete(t.id, date);
          return done ? { ok: true, message: `Fait : ${t.title}` } : { ok: false, message: `Impossible de cocher : ${t.title}` };
        }
        const moved = await TaskActionService.postpone(t.id, date, intent.minutes);
        return moved
          ? { ok: true, message: `Reporté de ${intent.minutes} min : ${t.title}` }
          : { ok: false, message: `Report impossible (tâche récurrente, sans horaire ou après minuit) : ${t.title}` };
      }

      case 'unknown':
        return { ok: false, message: `Commande non reconnue : « ${intent.text} »` };
    }
  },
};
