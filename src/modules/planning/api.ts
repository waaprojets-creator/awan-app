import { ds } from '@/utils/date';
import type { IStorage } from '@/data/storage';
import { eventBus } from '@/data/events/bus';
import type { ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';
import { migrateDaySchedule, type DayScheduleLatest } from '@/data/schemas/planning/daySchedule';
import { migrateScheduleTask } from '@/data/schemas/planning/scheduleTask';
import { buildSchedule, type SchedulerConfig } from './engine/greedy';
import { dateId } from '@/utils/id';

const TASKS_PREFIX = 'planning.task';
const SCHEDULE_PREFIX = 'planning.schedule';

function scheduleKey(date: string): string {
  return `${SCHEDULE_PREFIX}.${date}`;
}

function taskKey(task: ScheduleTaskLatest): string {
  return `${TASKS_PREFIX}.${task.id}`;
}

export class Planner {
  constructor(
    private readonly storage: IStorage,
    private readonly config: Partial<SchedulerConfig> = {},
  ) {}

  async saveTask(task: ScheduleTaskLatest, now: number = Date.now()): Promise<void> {
    // Latence à l'effort (J8) : instant de complétion, effacé si la tâche est rouverte.
    const stamped: ScheduleTaskLatest = task.status === 'done'
      ? { ...task, completedAt: task.completedAt ?? now }
      : task.completedAt != null ? { ...task, completedAt: null } : task;
    await this.storage.set(taskKey(stamped), stamped);
    eventBus.emit('task.modified', { taskId: task.id });
  }

  async deleteTask(id: string): Promise<void> {
    await this.storage.delete(`${TASKS_PREFIX}.${id}`);
    eventBus.emit('task.modified', { taskId: id });
  }

  /** Toutes les tâches (tous statuts) — inventaire du gestionnaire de tâches. */
  async getAllTasks(): Promise<ScheduleTaskLatest[]> {
    // Une requête groupée au lieu d'un get() par tâche (aller-retour SQLite chacun).
    return this.storage.getAll(`${TASKS_PREFIX}.`, migrateScheduleTask);
  }

  async getTasksByDate(date: string): Promise<ScheduleTaskLatest[]> {
    const keys = await this.storage.list(`${TASKS_PREFIX}.${date}`);
    const tasks: ScheduleTaskLatest[] = [];
    for (const k of keys) {
      const t = await this.storage.get(k, migrateScheduleTask);
      if (t) tasks.push(t);
    }
    return tasks;
  }

  async getTask(id: string): Promise<ScheduleTaskLatest | null> {
    return this.storage.get(`${TASKS_PREFIX}.${id}`, migrateScheduleTask);
  }

  async getActiveTasks(): Promise<ScheduleTaskLatest[]> {
    const keys = await this.storage.listFiltered(TASKS_PREFIX, { status: 'active' });
    const tasks: ScheduleTaskLatest[] = [];
    for (const k of keys) {
      const t = await this.storage.get(k, migrateScheduleTask);
      if (t) tasks.push(t);
    }
    return tasks;
  }

  async optimize(date: string): Promise<DayScheduleLatest> {
    const tasks = await this.getActiveTasks();
    const schedule = buildSchedule(date, tasks, this.config);
    await this.storage.set(scheduleKey(date), schedule);
    eventBus.emit('planning.optimized', { date });
    return schedule;
  }

  async getSchedule(date: string): Promise<DayScheduleLatest | null> {
    return this.storage.get(scheduleKey(date), migrateDaySchedule);
  }

  async preview(date: string, tasks: ScheduleTaskLatest[]): Promise<DayScheduleLatest> {
    return buildSchedule(date, tasks, this.config);
  }

  async createTask(params: {
    title: string;
    domain: string;
    durationMin: number;
    priority?: 1 | 2 | 3;
    scheduledDate?: string;
    timeHHMM?: string;
    tags?: string[];
    dependsOn?: string[];
    /** RRULE RFC 5545 (une ligne, sans DTSTART) ; la série démarre à scheduledDate. */
    rrule?: string | null;
  }): Promise<ScheduleTaskLatest> {
    const today = ds();
    const task: ScheduleTaskLatest = {
      v: 5,
      id: dateId(today),
      date: today,
      scheduledDate: params.scheduledDate,
      title: params.title,
      domain: params.domain,
      durationMin: params.durationMin,
      priority: params.priority ?? 3,
      tags: params.tags ?? [],
      timeHHMM: params.timeHHMM,
      dependsOn: params.dependsOn ?? [],
      status: params.scheduledDate ? 'active' : null,
      timeCategory: null,
      rrule: params.rrule ?? null,
      createdAt: Date.now(),
    };
    await this.saveTask(task);
    return task;
  }
}
