import { describe, it, expect } from 'vitest';
import type { ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';
import { parseCommand, parseDuration, normalize, matchTask } from '@/modules/voice/commands';

const task = (id: string, title: string, o: Partial<ScheduleTaskLatest> = {}): ScheduleTaskLatest => ({
  v: 5, id, date: '2026-12-21', scheduledDate: '2026-12-21', title, durationMin: 30, priority: 2,
  domain: 'general', tags: [], dependsOn: [], status: 'active', timeCategory: null, rrule: null, ...o,
});

describe('Analyse des commandes vocales', () => {
  it('normalise accents et ponctuation', () => {
    expect(normalize('  Coche « Séance » !')).toBe('coche seance');
  });
  it('durées', () => {
    expect(parseDuration('lire 30 minutes')).toEqual({ minutes: 30, rest: 'lire' });
    expect(parseDuration('une heure et demie de sport')?.minutes).toBe(90);
    expect(parseDuration('2 h courses')?.minutes).toBe(120);
    expect(parseDuration('vingt min')?.minutes).toBe(20);
    expect(parseDuration('courses')).toBeNull();
  });
  it('cocher', () => {
    expect(parseCommand('Coche la tâche courses')).toEqual({ kind: 'complete', query: 'courses' });
    expect(parseCommand("J'ai fini mon rapport")).toEqual({ kind: 'complete', query: 'rapport' });
  });
  it('reporter, 15 min par défaut', () => {
    expect(parseCommand('Reporte courses de 30 minutes')).toEqual({ kind: 'postpone', query: 'courses', minutes: 30 });
    expect(parseCommand('décale le rapport')).toEqual({ kind: 'postpone', query: 'rapport', minutes: 15 });
  });
  it('ajouter avec durée et catégorie', () => {
    expect(parseCommand('Ajoute rapport annuel 1 heure production')).toEqual({ kind: 'add', title: 'rapport annuel', durationMin: 60, category: 'production' });
    expect(parseCommand('ajoute une tâche ménage friction')).toEqual({ kind: 'add', title: 'menage', durationMin: 30, category: 'friction' });
  });
  it('naviguer', () => {
    expect(parseCommand('Ouvre le sommeil')).toEqual({ kind: 'navigate', route: 'Sleep', label: 'Sommeil' });
    expect(parseCommand('va sur économie')).toMatchObject({ route: 'Econometrie' });
  });
  it('pas de note de journal (l’humeur obligatoire serait inventée)', () => {
    expect(parseCommand('Note bonne séance').kind).toBe('unknown');
  });
  it('inconnu : rien d’exécuté', () => {
    expect(parseCommand('quel temps fait-il').kind).toBe('unknown');
    expect(parseCommand('ouvre la fenêtre').kind).toBe('unknown');
    expect(parseCommand('coche').kind).toBe('unknown');
    expect(parseCommand('').kind).toBe('unknown');
  });
});

describe('Correspondance de tâche', () => {
  const tasks = [task('a', 'Courses Migros'), task('b', 'Courses'), task('c', 'Rapport', { status: 'done' })];
  it('tous les mots présents, titre le plus court', () => {
    expect(matchTask(tasks, 'courses')?.id).toBe('b');
    expect(matchTask(tasks, 'migros')?.id).toBe('a');
  });
  it('aucune, terminée, ou ambiguë : null', () => {
    expect(matchTask(tasks, 'rapport')).toBeNull();
    expect(matchTask(tasks, 'banque')).toBeNull();
    expect(matchTask([task('x', 'Sport'), task('y', 'sport')], 'sport')).toBeNull();
  });
});
