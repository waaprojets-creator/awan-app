import type { ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';

/**
 * Commandes vocales AWAN (jalon vocal) : analyse locale, en français, du texte
 * reconnu par Android. Aucune IA : règles explicites, testées dans
 * tests/unit/voice-commands.test.ts.
 */
export type VoiceIntent =
  | { kind: 'complete'; query: string }
  | { kind: 'postpone'; query: string; minutes: number }
  | { kind: 'add'; title: string; durationMin: number; category: 'production' | 'friction' | 'slack' | null }
  | { kind: 'navigate'; route: string; label: string }
  | { kind: 'unknown'; text: string };

/** Minuscules, sans accents ni ponctuation, espaces simples. */
export function normalize(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

const NUMBER_WORDS: Record<string, number> = {
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
  quinze: 15, vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, quarantecinq: 45,
};

/** Durée dite (« 30 minutes », « une heure », « 2 h », « une heure et demie ») en minutes, sinon null. */
export function parseDuration(n: string): { minutes: number; rest: string } | null {
  const m = n.match(/\b(\d+|[a-z]+)\s*(minutes?|min|heures?|h)\b(\s+et\s+demie)?/);
  if (!m) return null;
  const raw = m[1]!;
  const v = /^\d+$/.test(raw) ? Number(raw) : NUMBER_WORDS[raw];
  if (v === undefined || v <= 0) return null;
  const isHour = m[2]!.startsWith('h');
  const minutes = isHour ? v * 60 + (m[3] ? 30 : 0) : v;
  const rest = (n.slice(0, m.index) + ' ' + n.slice((m.index ?? 0) + m[0].length)).replace(/\s+/g, ' ').trim();
  return { minutes, rest };
}

const ROUTES: Array<[RegExp, string, string]> = [
  [/\b(accueil|tableau de bord|dashboard)\b/, 'Dashboard', 'Accueil'],
  [/\b(planning|agenda|planifier)\b/, 'Planning', 'Planning'],
  [/\b(taches|tache)\b/, 'Tasks', 'Tâches'],
  [/\bcoach\b/, 'Coach', 'Coach'],
  [/\bsommeil\b/, 'Sleep', 'Sommeil'],
  [/\bjournal\b/, 'Journal', 'Journal'],
  [/\banalyse\b/, 'Analyse', 'Analyse'],
  [/\b(economie|econometrie|finances?)\b/, 'Econometrie', 'Économie'],
  [/\b(reglages|parametres)\b/, 'Reglages', 'Réglages'],
  [/\b(priere|prieres|islam)\b/, 'Islam', 'Islam'],
  [/\b(sport|seance|entrainement)\b/, 'Sport', 'Sport'],
  [/\bnutrition\b/, 'Nutrition', 'Nutrition'],
  [/\b(mensurations?|mesures)\b/, 'Mensuration', 'Mensurations'],
];

const CATEGORY: Array<[RegExp, 'production' | 'friction' | 'slack']> = [
  [/\bproduction\b/, 'production'],
  [/\bfriction\b/, 'friction'],
  [/\b(slack|loisir|temps libre)\b/, 'slack'],
];

const strip = (s: string, re: RegExp) => s.replace(re, ' ').replace(/\s+/g, ' ').trim();

/** Texte reconnu → intention. Premier mot-clé reconnu ; sinon « unknown ». */
export function parseCommand(spoken: string): VoiceIntent {
  const n = normalize(spoken);
  if (!n) return { kind: 'unknown', text: spoken };

  let m = n.match(/^(?:ouvre|ouvrir|affiche|afficher|va a|aller a|va sur)\s+(?:l |le |la |les |au |aux )?(.+)$/);
  if (m) {
    const hit = ROUTES.find(([re]) => re.test(m![1]!));
    if (hit) return { kind: 'navigate', route: hit[1], label: hit[2] };
  }

  m = n.match(/^(?:reporte|reporter|decale|decaler)\s+(.+)$/);
  if (m) {
    const d = parseDuration(m[1]!);
    const query = strip(d ? d.rest : m[1]!, /\b(de|d|la|le|tache)\b/g);
    if (query) return { kind: 'postpone', query, minutes: d?.minutes ?? 15 };
  }

  m = n.match(/^(?:coche|cocher|valide|valider|termine|terminer|j ai fini|j ai fait|fait)\s+(.+)$/);
  if (m) {
    const query = strip(m[1]!, /\b(la|le|les|l|tache|ma|mon)\b/g);
    if (query) return { kind: 'complete', query };
  }

  m = n.match(/^(?:ajoute|ajouter|planifie|planifier|cree|creer)\s+(.+)$/);
  if (m) {
    let rest = m[1]!;
    const d = parseDuration(rest);
    if (d) rest = d.rest;
    const cat = CATEGORY.find(([re]) => re.test(rest));
    if (cat) rest = strip(rest, cat[0]);
    const title = strip(rest, /^(?:une |un )?(?:tache )?/).replace(/\b(de|en)$/, '').trim();
    if (title) return { kind: 'add', title, durationMin: d?.minutes ?? 30, category: cat?.[1] ?? null };
  }

  return { kind: 'unknown', text: spoken };
}

/**
 * Tâche active dont le titre correspond le mieux à `query` : tous les mots de
 * la requête présents dans le titre ; le titre le plus court l'emporte. null si
 * aucune ou ambiguïté (plusieurs titres identiques après normalisation).
 */
export function matchTask(tasks: readonly ScheduleTaskLatest[], query: string): ScheduleTaskLatest | null {
  const words = normalize(query).split(' ').filter(Boolean);
  if (words.length === 0) return null;
  const hits = tasks
    .filter((t) => t.status === 'active')
    .filter((t) => { const title = normalize(t.title); return words.every((w) => title.includes(w)); })
    .sort((a, b) => a.title.length - b.title.length);
  if (hits.length === 0) return null;
  if (hits.length > 1 && normalize(hits[0]!.title) === normalize(hits[1]!.title)) return null;
  return hits[0]!;
}
