import { describe, it, expect } from 'vitest';
import { isValidRRule, occursOn, occurrencesBetween, occurrenceTimeOn } from '@/utils/rrule';
import { migrateScheduleTask, type ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';
import { tasksForDate, isTaskOnDate } from '@/modules/planning/occurrences';
import { buildSchedule } from '@/modules/planning/engine/greedy';
import { taskToItem } from '@/modules/tasks/inventory';

// 2026-12-21 est un lundi.
const MON = '2026-12-21';

function task(over: Partial<ScheduleTaskLatest> = {}): ScheduleTaskLatest {
  return {
    v: 5, id: 't1', date: MON, scheduledDate: MON, title: 'Tâche', durationMin: 30,
    priority: 2, domain: 'general', tags: [], dependsOn: [], status: 'active',
    timeCategory: null, rrule: null, ...over,
  };
}

describe('RRULE — validation', () => {
  it('accepte une règle RFC 5545 d\'une ligne', () => {
    expect(isValidRRule('FREQ=DAILY;BYHOUR=8;BYMINUTE=15')).toBe(true);
    expect(isValidRRule('FREQ=WEEKLY;BYDAY=MO,WE,FR')).toBe(true);
  });
  it('refuse vide, sans fréquence, propriété inconnue, DTSTART ou multi-ligne', () => {
    expect(isValidRRule('')).toBe(false);
    expect(isValidRRule('BYDAY=MO')).toBe(false);
    expect(isValidRRule('FREQ=DAILY;FOO=1')).toBe(false);
    expect(isValidRRule('DTSTART:20261221T000000Z\nRRULE:FREQ=DAILY')).toBe(false);
    expect(isValidRRule('RRULE:FREQ=DAILY')).toBe(false);
  });
});

describe('RRULE — occurrences', () => {
  it('DAILY : chaque jour dès le début de série, jamais avant', () => {
    expect(occurrencesBetween('FREQ=DAILY', MON, '2026-12-20', '2026-12-24'))
      .toEqual(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24']);
    expect(occursOn('FREQ=DAILY', MON, '2026-12-20')).toBe(false);
  });

  it('DAILY;INTERVAL=2 : un jour sur deux', () => {
    expect(occurrencesBetween('FREQ=DAILY;INTERVAL=2', MON, MON, '2026-12-26'))
      .toEqual(['2026-12-21', '2026-12-23', '2026-12-25']);
  });

  it('WEEKLY sans BYDAY : même jour de semaine que le début', () => {
    expect(occurrencesBetween('FREQ=WEEKLY', MON, MON, '2027-01-04'))
      .toEqual(['2026-12-21', '2026-12-28', '2027-01-04']);
  });

  it('WEEKLY;BYDAY=MO,WE,FR : uniquement ces jours', () => {
    expect(occurrencesBetween('FREQ=WEEKLY;BYDAY=MO,WE,FR', MON, MON, '2026-12-27'))
      .toEqual(['2026-12-21', '2026-12-23', '2026-12-25']);
    expect(occursOn('FREQ=WEEKLY;BYDAY=MO,WE,FR', MON, '2026-12-22')).toBe(false);
  });

  it('COUNT et UNTIL bornent la série', () => {
    expect(occurrencesBetween('FREQ=DAILY;COUNT=2', MON, MON, '2026-12-31')).toEqual([MON, '2026-12-22']);
    expect(occursOn('FREQ=DAILY;UNTIL=20261222T235959Z', MON, '2026-12-23')).toBe(false);
  });

  it('changement d\'heure (29.03.2026) : aucun jour sauté ni doublé', () => {
    expect(occurrencesBetween('FREQ=DAILY', '2026-03-27', '2026-03-27', '2026-03-31'))
      .toEqual(['2026-03-27', '2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31']);
  });

  it('heure de l\'occurrence : celle de BYHOUR/BYMINUTE, sinon null', () => {
    expect(occurrenceTimeOn('FREQ=DAILY;BYHOUR=8;BYMINUTE=15', MON, '2026-12-22')).toBe('08:15');
    expect(occurrenceTimeOn('FREQ=DAILY', MON, '2026-12-22')).toBeNull();
  });

  it('règle invalide : aucune occurrence, pas d\'exception', () => {
    expect(occursOn('FREQ=NIMPORTE', MON, MON)).toBe(false);
    expect(occurrencesBetween('n\'importe quoi', MON, MON, '2026-12-31')).toEqual([]);
  });
});

describe('ScheduleTask V5', () => {
  it('migration V4 → V5 : rrule = null, reste inchangé', () => {
    const { rrule: _r, ...v4 } = task();
    const out = migrateScheduleTask({ ...v4, v: 4 });
    expect(out.v).toBe(5);
    expect(out.rrule).toBeNull();
    expect(out.title).toBe('Tâche');
  });

  it('V5 avec RRULE invalide : rejetée par le schéma', () => {
    expect(() => migrateScheduleTask(task({ rrule: 'FREQ=NIMPORTE' }))).toThrow();
  });

  it('inventaire : une tâche à RRULE est récurrente, une ponctuelle non', () => {
    expect(taskToItem(task({ rrule: 'FREQ=DAILY' })).recurring).toBe(true);
    expect(taskToItem(task()).recurring).toBe(false);
  });
});

describe('Planning — tâches récurrentes', () => {
  it('une tâche ponctuelle n\'apparaît que le jour planifié', () => {
    expect(isTaskOnDate(task(), MON)).toBe(true);
    expect(isTaskOnDate(task(), '2026-12-22')).toBe(false);
  });

  it('une tâche WEEKLY;BYDAY=MO apparaît chaque lundi, pas le mardi', () => {
    const t = task({ rrule: 'FREQ=WEEKLY;BYDAY=MO' });
    expect(tasksForDate([t], '2026-12-28')).toHaveLength(1);
    expect(tasksForDate([t], '2026-12-29')).toHaveLength(0);
  });

  it('une tâche terminée ou annulée ne génère plus d\'occurrence', () => {
    expect(tasksForDate([task({ rrule: 'FREQ=DAILY', status: 'done' })], '2026-12-22')).toHaveLength(0);
    expect(tasksForDate([task({ rrule: 'FREQ=DAILY', status: 'cancelled' })], '2026-12-22')).toHaveLength(0);
  });

  it('buildSchedule place l\'occurrence à l\'heure de la règle (ancre priorité 1)', () => {
    const t = task({ priority: 1, rrule: 'FREQ=DAILY;BYHOUR=8;BYMINUTE=15' });
    const s = buildSchedule('2026-12-23', [t]);
    expect(s.slots).toEqual([{ taskId: 't1', startMin: 8 * 60 + 15, endMin: 8 * 60 + 45 }]);
  });

  it('l\'heure propre de la tâche prime sur BYHOUR', () => {
    const [out] = tasksForDate([task({ rrule: 'FREQ=DAILY;BYHOUR=8', timeHHMM: '10:00' })], '2026-12-22');
    expect(out!.timeHHMM).toBe('10:00');
  });

  it('buildSchedule ignore une tâche récurrente hors de ses jours', () => {
    const t = task({ rrule: 'FREQ=WEEKLY;BYDAY=SA' });
    expect(buildSchedule('2026-12-22', [t]).slots).toEqual([]);
  });
});
