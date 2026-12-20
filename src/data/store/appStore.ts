import { create } from 'zustand';
import { safeStorage } from '../../utils/safeStorage';

type Theme = 'dark' | 'light' | 'black';

const THEME_KEY          = 'awan.theme';
const JIT_KEY            = 'awan.jit-factor';
const NETWORK_BANNER_KEY = 'awan.network-banner';
const NBACK_KEY          = 'awan.nback-enabled';
const DEEPWORK_MIN_KEY   = 'awan.deepwork-min';
const VOICE_ONLINE_KEY   = 'awan.voice-online';

/** Reconnaissance vocale en ligne (service Google) : désactivée par défaut. */
function savedVoiceOnline(): boolean {
  try { return safeStorage.get(VOICE_ONLINE_KEY) === 'true'; }
  catch { return false; }
}

/** Durée minimale d'un bloc Deep Work (J7), en minutes. */
export const DEEP_WORK_MIN_DEFAULT = 90;
export const DEEP_WORK_MIN_OPTIONS = [60, 90, 120] as const;

function savedNBack(): boolean {
  try { return safeStorage.get(NBACK_KEY) === 'true'; }
  catch { return false; }
}

function savedDeepWorkMin(): number {
  try {
    const v = parseInt(safeStorage.get(DEEPWORK_MIN_KEY) ?? '', 10);
    return (DEEP_WORK_MIN_OPTIONS as readonly number[]).includes(v) ? v : DEEP_WORK_MIN_DEFAULT;
  } catch { return DEEP_WORK_MIN_DEFAULT; }
}

function savedTheme(): Theme {
  try {
    const t = safeStorage.get(THEME_KEY);
    return t === 'dark' || t === 'light' || t === 'black' ? t : 'black';
  } catch { return 'black'; }
}

function savedNetworkBanner(): boolean {
  try { return safeStorage.get(NETWORK_BANNER_KEY) === 'true'; }
  catch { return false; }
}

function savedJitFactor(): number {
  try {
    const v = parseFloat(safeStorage.get(JIT_KEY) ?? '1.2');
    return isNaN(v) ? 1.2 : v;
  } catch { return 1.2; }
}

interface AppState {
  isUnlocked: boolean;
  ready: boolean;
  theme: Theme;
  jitFactor: number;
  isOfflineForced: boolean;
  showNetworkBanner: boolean;
  /** N-Back (J7) : désactivé par défaut. */
  nBackEnabled: boolean;
  deepWorkMinMin: number;
  voiceOnline: boolean;
  dataVersion: number;
  unlock: () => void;
  lock: () => void;
  setReady: () => void;
  applyHydratedSettings: () => void;
  toggleTheme: () => void;
  setTheme: (mode: Theme) => void;
  setJitFactor: (v: number) => void;
  toggleOffline: () => void;
  toggleNetworkBanner: () => void;
  toggleNBack: () => void;
  setDeepWorkMin: (min: number) => void;
  toggleVoiceOnline: () => void;
  bumpDataVersion: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  isUnlocked: false,
  // ready démarre false : on attend l'hydratation durable (safeStorage memCache ← IStorage)
  // avant le premier rendu, sinon theme/jit s'affichent avec le défaut puis sautent.
  ready: false,
  theme: savedTheme(),
  jitFactor: savedJitFactor(),
  isOfflineForced: false,
  showNetworkBanner: savedNetworkBanner(),
  nBackEnabled: savedNBack(),
  deepWorkMinMin: savedDeepWorkMin(),
  voiceOnline: savedVoiceOnline(),
  dataVersion: 0,
  unlock: () => set({ isUnlocked: true }),
  lock:   () => set({ isUnlocked: false }),
  setReady: () => set({ ready: true }),
  // Appelé une fois après hydrateSafeStorage() : relit les prefs désormais durables
  // depuis le memCache hydraté et débloque le rendu. Toujours passer ready=true (même si défauts).
  applyHydratedSettings: () => set({
    theme: savedTheme(),
    jitFactor: savedJitFactor(),
    showNetworkBanner: savedNetworkBanner(),
    nBackEnabled: savedNBack(),
    deepWorkMinMin: savedDeepWorkMin(),
    voiceOnline: savedVoiceOnline(),
    ready: true,
  }),
  bumpDataVersion: () => set((s) => ({ dataVersion: s.dataVersion + 1 })),
  toggleTheme: () => set((s) => {
    const cycle: Theme[] = ['light', 'dark', 'black'];
    const next: Theme = cycle[(cycle.indexOf(s.theme) + 1) % cycle.length] as Theme;
    try { safeStorage.set(THEME_KEY, next); } catch { /* ok */ }
    return { theme: next };
  }),
  setTheme: (mode) => {
    try { safeStorage.set(THEME_KEY, mode); } catch { /* ok */ }
    set({ theme: mode });
  },
  setJitFactor: (v) => {
    try { safeStorage.set(JIT_KEY, String(v)); } catch { /* ok */ }
    set({ jitFactor: v });
  },
  toggleOffline: () => set((s) => ({ isOfflineForced: !s.isOfflineForced })),
  toggleNBack: () => set((s) => {
    const next = !s.nBackEnabled;
    try { safeStorage.set(NBACK_KEY, String(next)); } catch { /* ok */ }
    return { nBackEnabled: next };
  }),
  toggleVoiceOnline: () => set((s) => {
    const next = !s.voiceOnline;
    try { safeStorage.set(VOICE_ONLINE_KEY, String(next)); } catch { /* ok */ }
    return { voiceOnline: next };
  }),
  setDeepWorkMin: (min) => {
    try { safeStorage.set(DEEPWORK_MIN_KEY, String(min)); } catch { /* ok */ }
    set({ deepWorkMinMin: min });
  },
  toggleNetworkBanner: () => set((s) => {
    const next = !s.showNetworkBanner;
    try { safeStorage.set(NETWORK_BANNER_KEY, String(next)); } catch { /* ok */ }
    return { showNetworkBanner: next };
  }),
}));
