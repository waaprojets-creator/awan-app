import { z } from 'zod';
import type { IStorage, ParseFn } from '@/data/storage';
import { migrators, type MigratorKey } from '@/data/migrations/registry';
import { eventBus } from '@/data/events/bus';
import {
  AssessmentLatest,
  migrateAssessment,
} from '@/data/schemas/coach/assessment';
import type { Domain, RuleLatest } from '@/data/schemas/coach/rule';
import { migrateCoachDirty, type CoachDirtyLatest } from '@/data/schemas/coach/dirty';
import { migrateDaySchedule } from '@/data/schemas/planning/daySchedule';
import { migrateScheduleTask } from '@/data/schemas/planning/scheduleTask';

import { runEngine } from './engine';
import { diagnoseSystem, type SystemDiagnosis } from './systemDiagnosis';
import { toDateString } from '@/utils/date';
import { loadDefaultRules } from './rulesLoader';
import { loadDefaultForecastGenerators, type ForecastGenerator } from './forecasts';
import type { CoachContext, SourceCache, SourceResolver } from './types';

export interface CoachOptions {
  storage: IStorage;
  rules?: RuleLatest[];
  resolveSource?: SourceResolver;
  forecastGenerators?: ForecastGenerator[];
}

const ALL_DOMAINS: Domain[] = ['sport', 'nutrition', 'anthropo', 'sleep', 'cross'];

/**
 * Default source resolver: uses the migrators registry when a key is known,
 * otherwise treats records as opaque records (z.record passthrough). The
 * latter lets rules read freshly-introduced sources before their schemas
 * are formalized — analyzer never trusts unknown fields, only reads numbers.
 */
function defaultResolver(): SourceResolver {
  const passthrough: ParseFn<unknown> = (raw) =>
    z.record(z.unknown()).parse(raw);
  return (source: string): ParseFn<unknown> => {
    if (source in migrators) {
      const key = source as MigratorKey;
      return migrators[key] as ParseFn<unknown>;
    }
    return passthrough;
  };
}

function assessmentKey(date: string, domain: Domain): string {
  return `coach.assessment.${date}.${domain}`;
}

function dirtyKey(date: string): string {
  return `coach.dirty.${date}`;
}

export class Coach {
  private readonly storage: IStorage;
  private readonly rules: RuleLatest[];
  private readonly resolveSource: SourceResolver;
  private readonly forecastGenerators: ForecastGenerator[];
  private unsubscribers: Array<() => void> = [];

  constructor(opts: CoachOptions) {
    this.storage = opts.storage;
    this.rules = opts.rules ?? loadDefaultRules();
    this.resolveSource = opts.resolveSource ?? defaultResolver();
    this.forecastGenerators = opts.forecastGenerators ?? loadDefaultForecastGenerators();
  }

  /** Run engine for one domain on a given date and persist the assessment. */
  async run(
    domain: Domain,
    date: string,
    sourceCache = new Map() as SourceCache,
  ): Promise<AssessmentLatest> {
    const ctx: CoachContext = {
      storage: this.storage,
      resolveSource: this.resolveSource,
      date,
      sourceCache,
    };
    const assessment = await runEngine(domain, this.rules, ctx, this.forecastGenerators);
    await this.storage.set(assessmentKey(date, domain), assessment);
    eventBus.emit('coach.assessment.ready', { domain, date });
    return assessment;
  }

  async runAll(date: string): Promise<AssessmentLatest[]> {
    const sourceCache = new Map() as SourceCache;
    const out: AssessmentLatest[] = [];
    for (const d of ALL_DOMAINS) {
      out.push(await this.run(d, date, sourceCache));
    }
    return out;
  }

  /** Diagnostic synthétique du système pour `date` (J4) : lecture seule, rien n'est persisté. */
  async systemDiagnosis(date: string): Promise<SystemDiagnosis> {
    return diagnoseSystem(this.rules, {
      storage: this.storage, resolveSource: this.resolveSource, date, sourceCache: new Map(),
    });
  }

  async getAssessment(date: string, domain: Domain): Promise<AssessmentLatest | null> {
    return this.storage.get(assessmentKey(date, domain), migrateAssessment);
  }

  /**
   * Marque des domaines « à recalculer » pour `date` (dirty flag, J1).
   * `cross` est toujours marqué : ses règles croisent tous les domaines.
   */
  async markDirty(date: string, domains: Domain[]): Promise<void> {
    const current = await this.storage.get(dirtyKey(date), migrateCoachDirty);
    const set = new Set<Domain>([...(current?.domains ?? []), ...domains, 'cross']);
    const next: CoachDirtyLatest = { v: 1, date, domains: ALL_DOMAINS.filter((d) => set.has(d)) };
    await this.storage.set(dirtyKey(date), next);
  }

  /**
   * Domaines à recalculer pour `date` : marqués, ou sans évaluation stockée
   * (premier passage du jour). Ordre stable : celui de ALL_DOMAINS.
   */
  async dirtyDomains(date: string): Promise<Domain[]> {
    const flagged = new Set((await this.storage.get(dirtyKey(date), migrateCoachDirty))?.domains ?? []);
    const out: Domain[] = [];
    for (const d of ALL_DOMAINS) {
      if (flagged.has(d) || (await this.getAssessment(date, d)) === null) out.push(d);
    }
    return out;
  }

  /**
   * Recalcule uniquement les domaines à recalculer, puis lève le drapeau.
   * Appelé à l'ouverture de l'écran Coach : aucune règle ne tourne ailleurs.
   */
  async runDirty(date: string): Promise<Domain[]> {
    const domains = await this.dirtyDomains(date);
    if (domains.length === 0) return [];
    const sourceCache = new Map() as SourceCache;
    for (const d of domains) await this.run(d, date, sourceCache);
    await this.storage.delete(dirtyKey(date));
    return domains;
  }

  /**
   * Séance de sport ce jour ? Séance enregistrée, ou tâche du domaine sport
   * placée par le scheduler dans le planning du jour.
   */
  async hasSportOn(date: string): Promise<boolean> {
    if ((await this.storage.list(`sport.session.${date}`)).length > 0) return true;
    const schedule = await this.storage.get(`planning.schedule.${date}`, migrateDaySchedule);
    if (!schedule || schedule.slots.length === 0) return false;
    const placed = new Set(schedule.slots.map((sl) => sl.taskId));
    const tasks = await this.storage.getAll('planning.task.', migrateScheduleTask);
    return tasks.some((t) => t.domain === 'sport' && placed.has(t.id));
  }

  /**
   * Réaction croisée (J3) : un planning optimisé avec une séance ce jour marque
   * le domaine sport à recalculer. Conformément aux dirty flags (J1), le moteur
   * tourne à l'ouverture du Coach, pas ici. Renvoie true si le domaine a été marqué.
   */
  async onPlanningOptimized(date: string): Promise<boolean> {
    if (!(await this.hasSportOn(date))) return false;
    await this.markDirty(date, ['sport']);
    console.info(`[Coach] planning.optimized ${date} → séance du jour, sport marqué à recalculer`);
    return true;
  }

  /**
   * Wires EventBus → dirty flags. Returns an unsubscribe function.
   * Les saisies ne lancent plus le moteur : elles marquent leur domaine, et
   * le calcul est différé à l'ouverture de l'écran Coach (runDirty).
   * - workout.completed / meal.logged / measurement.recorded → marque le domaine
   * - day.ended → marque tous les domaines du jour
   */
  subscribe(): () => void {
    const mark = (date: string, domains: Domain[]) => {
      this.markDirty(date, domains).catch((err) => console.error('[Coach] markDirty failed:', err));
    };
    const offs = [
      eventBus.on('workout.completed', ({ date }) => mark(date, ['sport'])),
      eventBus.on('meal.logged',       ({ date }) => mark(date, ['nutrition'])),
      eventBus.on('measurement.recorded', ({ date }) => mark(date, ['anthropo'])),
      eventBus.on('day.ended',         ({ date }) => mark(date, ALL_DOMAINS)),
      // Règles système (J4) : bilan hebdo recalculé ou prière cochée → cross à recalculer.
      eventBus.on('week.summarized',   () => mark(toDateString(new Date()), ['cross'])),
      eventBus.on('prayer.logged',     ({ date }) => mark(date, ['cross'])),
      eventBus.on('planning.optimized', ({ date }) => {
        this.onPlanningOptimized(date).catch((err) => console.error('[Coach] planning.optimized failed:', err));
      }),
    ];
    this.unsubscribers.push(...offs);
    return () => {
      for (const o of offs) o();
      this.unsubscribers = this.unsubscribers.filter((u) => !offs.includes(u));
    };
  }

  unsubscribeAll(): void {
    for (const off of this.unsubscribers) off();
    this.unsubscribers = [];
  }
}

export type { AssessmentLatest, RuleLatest };
