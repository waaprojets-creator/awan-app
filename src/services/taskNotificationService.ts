import { getStorage } from '@/data/storage/storageService';
import { eventBus } from '@/data/events/bus';
import { Planner } from '@/modules/planning/api';
import { ds } from '@/utils/date';
import { TaskActionService } from './taskActionService';
import { TaskDoneService } from './taskDoneService';
import { IS_NATIVE } from '../platform/platform';

export const TASK_CATEGORY = 'awan.task';
export const ACTION_DONE = 'done';
export const ACTION_POSTPONE = 'postpone';
export const POSTPONE_MIN = 15;

export interface TaskNotificationData { kind: typeof TASK_CATEGORY; taskId: string; date: string }

/** Sous-ensemble d'expo-notifications utilisé : injectable pour les tests. */
export interface NotificationsPort {
  setNotificationCategoryAsync(id: string, actions: Array<{ identifier: string; buttonTitle: string; options: { opensAppToForeground: boolean } }>): Promise<unknown>;
  getAllScheduledNotificationsAsync(): Promise<Array<{ identifier: string; content: { data?: Record<string, unknown> | null } }>>;
  cancelScheduledNotificationAsync(id: string): Promise<void>;
  scheduleNotificationAsync(req: { content: { title: string; body: string; data: TaskNotificationData; categoryIdentifier: string }; trigger: { date: Date } }): Promise<string>;
  dismissNotificationAsync(id: string): Promise<void>;
  addNotificationResponseReceivedListener(cb: (r: TaskNotificationResponse) => void): { remove: () => void };
}

export interface TaskNotificationResponse {
  actionIdentifier: string;
  notification: { request: { identifier: string; content: { data?: Record<string, unknown> | null } } };
}

let port: NotificationsPort | null = null;
async function getPort(): Promise<NotificationsPort> {
  if (!port) port = (await import('expo-notifications')) as unknown as NotificationsPort;
  return port;
}
/** Tests : remplace expo-notifications. */
export function _setNotificationsPortForTest(p: NotificationsPort | null): void { port = p; }

function isTaskData(d: unknown): d is TaskNotificationData {
  const o = d as Partial<TaskNotificationData> | null;
  return !!o && o.kind === TASK_CATEGORY && typeof o.taskId === 'string' && typeof o.date === 'string';
}

/**
 * Rappels de tâches planifiées avec actions « Fait » et « Reporter +15 min »
 * qui n'ouvrent pas l'app (J3). Limite d'expo-notifications 0.29 vérifiée dans
 * son code natif : si le processus de l'app est arrêté, la réponse est mise en
 * file et traitée au lancement suivant, pas immédiatement.
 */
export const TaskNotificationService = {
  async ensureCategory(): Promise<void> {
    await (await getPort()).setNotificationCategoryAsync(TASK_CATEGORY, [
      { identifier: ACTION_DONE, buttonTitle: 'Fait', options: { opensAppToForeground: false } },
      { identifier: ACTION_POSTPONE, buttonTitle: `Reporter +${POSTPONE_MIN} min`, options: { opensAppToForeground: false } },
    ]);
  },

  /** Replanifie les rappels du jour `date` d'après son planning (créneaux futurs, non faits). */
  async rescheduleForDate(date: string, now: Date = new Date()): Promise<number> {
    const n = await getPort();
    for (const s of await n.getAllScheduledNotificationsAsync()) {
      const d = s.content.data;
      if (isTaskData(d) && d.date === date) await n.cancelScheduledNotificationAsync(s.identifier);
    }
    const planner = new Planner(await getStorage());
    const schedule = await planner.getSchedule(date);
    if (!schedule) return 0;
    const tasks = new Map((await planner.getAllTasks()).map(t => [t.id, t]));
    const done = await TaskDoneService.getByDate(date);
    const [y, m, d] = date.split('-').map(Number);
    let count = 0;
    for (const slot of schedule.slots) {
      const t = tasks.get(slot.taskId);
      if (!t || (t.rrule ? done.has(t.id) : t.status !== 'active')) continue;
      const at = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, Math.floor(slot.startMin / 60), slot.startMin % 60);
      if (at <= now) continue;
      await n.scheduleNotificationAsync({
        content: {
          title: 'AWAN · PLANNING',
          body: `${t.title} · ${t.durationMin} min`,
          data: { kind: TASK_CATEGORY, taskId: t.id, date },
          categoryIdentifier: TASK_CATEGORY,
        },
        trigger: { date: at },
      });
      count++;
    }
    return count;
  },

  /** Traite une action de notification ; renvoie l'action appliquée ou null. */
  async handleResponse(r: TaskNotificationResponse): Promise<'done' | 'postpone' | null> {
    const data = r.notification.request.content.data;
    if (!isTaskData(data)) return null;
    let applied: 'done' | 'postpone' | null = null;
    if (r.actionIdentifier === ACTION_DONE && await TaskActionService.complete(data.taskId, data.date)) applied = 'done';
    if (r.actionIdentifier === ACTION_POSTPONE && await TaskActionService.postpone(data.taskId, data.date, POSTPONE_MIN)) applied = 'postpone';
    if (applied) await (await getPort()).dismissNotificationAsync(r.notification.request.identifier);
    return applied;
  },

  /**
   * Branche le service au démarrage de l'app : catégorie d'actions, écoute des
   * réponses (les réponses reçues app fermée sont livrées ici au lancement
   * suivant), replanification sur planning.optimized et rappels du jour.
   */
  register(): () => void {
    // Pas de notifications planifiées hors téléphone (expo-notifications sans support web).
    if (!IS_NATIVE) return () => undefined;
    let removeListener: (() => void) | null = null;
    let disposed = false;
    const offOptimized = TaskNotificationService.subscribe();
    (async () => {
      const n = await getPort();
      await TaskNotificationService.ensureCategory();
      if (disposed) return;
      const sub = n.addNotificationResponseReceivedListener((r) => {
        TaskNotificationService.handleResponse(r)
          .catch((err) => console.error('[TaskNotification] action failed:', err));
      });
      removeListener = () => sub.remove();
      await TaskNotificationService.rescheduleForDate(ds(new Date()));
    })().catch((err) => console.error('[TaskNotification] register failed:', err));
    return () => { disposed = true; offOptimized(); removeListener?.(); };
  },

  /** Replanifie à chaque optimisation du planning du jour (report compris). */
  subscribe(): () => void {
    return eventBus.on('planning.optimized', ({ date }) => {
      if (date !== ds(new Date())) return;
      TaskNotificationService.rescheduleForDate(date)
        .catch((err) => console.error('[TaskNotification] reschedule failed:', err));
    });
  },
};
