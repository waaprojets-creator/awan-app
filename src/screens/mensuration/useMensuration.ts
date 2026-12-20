import { useState, useEffect, useMemo } from 'react';
import { Alert } from 'react-native';
import { useTheme } from '../../hooks/useTheme';
import { useAppState } from '../../context/AppStateContext';
import { useDaily } from '../../context/DailyContext';
import { ds, uid } from '../../utils/storage';
import type { CircumferenceKey, SkinfoldKey, TrialTuple } from '../../data/schemas/anthropo/measurement';
import { BiometricsService } from '../../services/biometricsService';
import { AnthropoGoalsService } from '../../services/anthropoGoalsService';
import type { AnthropoGoalsLatest } from '../../data/schemas/anthropo/anthropoGoals';
import { useWeightStore } from '../../hooks/useWeightStore';
import { useMeasurementStore } from '../../hooks/useMeasurementStore';
import { useAnthropoProfileStore } from '../../hooks/useAnthropoProfileStore';
import { computeAge } from '../../data/schemas/anthropo/userProfile';
import { Planner } from '../../modules/planning/api';
import { getStorage } from '../../data/storage/storageService';
import { median } from './helpers';
import { JP7_SITES, DW4_SITES, ALL13_SITES } from './constants';

export function useMensuration() {
  const theme = useTheme();
  const { navigate } = useAppState() as any;
  const { addEntry } = useDaily();

  const measureStore = useMeasurementStore();
  const weightStore = useWeightStore();
  const anthropoStore = useAnthropoProfileStore();
  const [weightInput, setWeightInput] = useState('');

  const [selectedPart, setSelectedPart] = useState<string | null>(null);
  const [inputValue, setInputValue] = useState('');
  const [showProfileEditor, setShowProfileEditor] = useState(false);

  // Derive sex/age from anthropo profile (fallback to safe defaults)
  const profileSex: 'male' | 'female' = anthropoStore.latest?.sex ?? 'male';
  const profileAge: number = anthropoStore.latest ? computeAge(anthropoStore.latest.birthDate) : 30;

  // A7: profile completeness check
  const profileIncomplete = !anthropoStore.loading && !anthropoStore.latest;

  // A6: create anthropo planning tasks in backlog (idempotent via title dedup skipped — user manages)
  useEffect(() => {
    getStorage().then(async storage => {
      const planner = new Planner(storage);
      const existing = await planner.getActiveTasks();
      if (!existing.some(t => t.title === 'Mesures bimensuelles')) {
        void planner.createTask({ title: 'Mesures bimensuelles', domain: 'anthropo', durationMin: 15, priority: 1 });
      }
      if (!existing.some(t => t.title === 'Bilan trimestriel complet')) {
        void planner.createTask({ title: 'Bilan trimestriel complet', domain: 'anthropo', durationMin: 45, priority: 2 });
      }
    });
  }, []);

  // Date navigation
  const todayStr = ds(new Date());
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const shiftDate = (delta: number) => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + delta);
    const next = ds(d);
    if (next <= todayStr) setSelectedDate(next);
  };

  const [inputText, setInputText] = useState('');

  const blankEntry = {
    date: selectedDate,
    body_fat_pct: 0,
    circumferences: {} as Partial<Record<CircumferenceKey, TrialTuple>>,
    skinfolds: {} as Partial<Record<SkinfoldKey, TrialTuple>>,
  };

  const [currentEntry, setCurrentEntry] = useState(blankEntry);

  // S2.1 — Filtre fenêtre temporelle pour le graphique
  const [weightFilter, setWeightFilter] = useState<30 | 90 | 365>(30);

  // S2.3 — Objectifs configurables (silo anthropo.goals)
  const [targetWeightKg, setTargetWeightKg] = useState<string>('');
  const [targetBodyFatPct, setTargetBodyFatPct] = useState<string>('');

  useEffect(() => {
    let active = true;
    AnthropoGoalsService.get().then(goals => {
      if (!active || !goals) return;
      if (typeof goals.targetWeightKg === 'number') setTargetWeightKg(String(goals.targetWeightKg));
      if (typeof goals.targetBodyFatPct === 'number') setTargetBodyFatPct(String(goals.targetBodyFatPct));
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const handle = setTimeout(() => {
      const payload: AnthropoGoalsLatest = { v: 1 };
      const w = parseFloat(targetWeightKg.replace(',', '.'));
      const bf = parseFloat(targetBodyFatPct.replace(',', '.'));
      if (!isNaN(w) && w > 0) payload.targetWeightKg = w;
      if (!isNaN(bf) && bf > 0) payload.targetBodyFatPct = bf;
      void AnthropoGoalsService.save(payload);
    }, 800);
    return () => clearTimeout(handle);
  }, [targetWeightKg, targetBodyFatPct]);

  // Helper : poids le plus récent ≤ date (depuis weightStore)
  const getWeightKg = useMemo(() => (date: string): number => {
    const sorted = weightStore.entries.filter(e => e.date <= date && e.weight != null).sort((a, b) => b.date.localeCompare(a.date));
    return sorted[0]?.weight ?? 0;
  }, [weightStore.entries]);

  // S2.1 — Données du graphique filtrées par fenêtre temporelle
  const weightSeries = useMemo(() => {
    const cutoff = Date.now() - weightFilter * 24 * 60 * 60 * 1000;
    return weightStore.entries
      .filter(e => new Date(e.date).getTime() >= cutoff)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [weightStore.entries, weightFilter]);

  // S2.2 — Tendance hebdomadaire (delta sur ~7 jours)
  const weeklyTrend = useMemo(() => {
    const series = weightStore.entries.slice().sort((a, b) => a.date.localeCompare(b.date));
    if (series.length < 1) return null;
    const last = series[series.length - 1];
    if (!last) return null;
    const lastTs = new Date(last.date).getTime();
    const sevenDaysAgo = lastTs - 7 * 24 * 60 * 60 * 1000;
    let baseline = series[0];
    for (const e of series) {
      if (new Date(e.date).getTime() <= sevenDaysAgo) baseline = e;
    }
    if (!baseline || baseline.date === last.date) return null;
    if (last.weight == null || baseline.weight == null) return null;
    return { delta: last.weight - baseline.weight, current: last.weight };
  }, [weightStore.entries]);

  // S2.3 — Progression vers le poids cible
  const goalProgress = useMemo(() => {
    const target = parseFloat(targetWeightKg.replace(',', '.'));
    const current = getWeightKg(selectedDate) || weeklyTrend?.current || 0;
    if (!current || isNaN(target) || target <= 0) return null;
    const diff = Math.abs(current - target);
    const ratio = diff / target;
    let status: 'ok' | 'warn' | 'error' = 'error';
    if (ratio <= 0.02) status = 'ok';
    else if (ratio <= 0.10) status = 'warn';
    const pct = Math.min(100, Math.max(0, (1 - ratio) * 100));
    return { target, current, status, pct, diff };
  }, [targetWeightKg, getWeightKg, selectedDate, weeklyTrend]);

  // Indices corporels (FFMI, WHR, WHtR, Navy BF%, IMC, FFMI normalisé, BF% fourchette)
  const indices = useMemo(() => {
    const sorted = measureStore.history.slice().sort((a, b) => b.date.localeCompare(a.date));
    const last = sorted[0];
    if (!last) return null;
    const heightCm: number = anthropoStore.latest?.heightCm ?? 0;
    if (!heightCm) return null;
    const ageYears: number = profileAge;
    const sex: 'male' | 'female' = profileSex;
    const hm = heightCm / 100;
    const waist: number | undefined = last.circumferences?.waist ? median(last.circumferences.waist) : undefined;
    const hip: number | undefined = last.circumferences?.hips ? median(last.circumferences.hips) : undefined;
    const neck: number | undefined = last.circumferences?.neck ? median(last.circumferences.neck) : undefined;
    const weight: number = getWeightKg(last.date);
    const bfPct: number = last.body_fat_pct ?? 0;
    const lbm = (weight > 0 && bfPct > 0) ? weight * (1 - bfPct / 100) : null;
    const ffmi = lbm ? parseFloat((lbm / (hm * hm)).toFixed(1)) : null;
    const whr = (waist && hip) ? parseFloat((waist / hip).toFixed(2)) : null;
    const whtr = waist ? parseFloat((waist / heightCm).toFixed(2)) : null;
    const navyBF = (neck && waist && !isNaN(BiometricsService.navyBFPct({ heightCm, waistCm: waist, neckCm: neck, sex })))
      ? BiometricsService.navyBFPct({ heightCm, waistCm: waist, neckCm: neck, sex })
      : null;
    // A4: IMC + FFMI normalisé
    const imcVal = weight > 0 ? BiometricsService.imc(weight, heightCm) : null;
    const ffmiNorm = (lbm !== null && bfPct > 0) ? BiometricsService.ffmiNormalized(weight, heightCm, bfPct, sex) : null;
    // A3: BF% fourchette multi-méthodes
    const bfMethods: { method: string; value: number }[] = [];
    if (navyBF !== null) bfMethods.push({ method: 'Navy', value: navyBF });
    const sk = last.skinfolds ?? {};
    // 13-plis (highest priority if all sites present)
    const s13Total = ALL13_SITES.every(k => sk[k as SkinfoldKey] != null)
      ? ALL13_SITES.reduce((sum, k) => sum + median(sk[k as SkinfoldKey]!), 0) : 0;
    if (s13Total > 0) {
      bfMethods.push({ method: '13 Plis', value: BiometricsService.skinfolds13(s13Total, ageYears, sex) });
    }
    if (JP7_SITES.every(k => sk[k as SkinfoldKey] != null)) {
      const jp7 = BiometricsService.jacksonPollock7(median(sk['pectoral']!), median(sk['axillaire']!), median(sk['triceps']!), median(sk['subscapular']!), median(sk['abdominal']!), median(sk['suprailiac']!), median(sk['thigh_anterior']!), ageYears, sex);
      bfMethods.push({ method: 'JP7', value: jp7 });
    }
    if (DW4_SITES.every(k => sk[k as SkinfoldKey] != null)) {
      const dw = BiometricsService.durninWomersley4(median(sk['biceps']!), median(sk['triceps']!), median(sk['subscapular']!), median(sk['suprailiac']!), ageYears, sex);
      bfMethods.push({ method: 'DW4', value: dw });
    }
    if (bfPct > 0 && bfMethods.length === 0) bfMethods.push({ method: 'Auto', value: bfPct });
    const bfRange = bfMethods.length > 1 ? BiometricsService.bfPctRange(bfMethods) : null;
    // Skinfold matrix values for display
    const bf13 = s13Total > 0 ? BiometricsService.skinfolds13(s13Total, ageYears, sex) : null;
    const bfJP7 = JP7_SITES.every(k => sk[k as SkinfoldKey] != null)
      ? BiometricsService.jacksonPollock7(median(sk['pectoral']!), median(sk['axillaire']!), median(sk['triceps']!), median(sk['subscapular']!), median(sk['abdominal']!), median(sk['suprailiac']!), median(sk['thigh_anterior']!), ageYears, sex) : null;
    const bfDW4 = DW4_SITES.every(k => sk[k as SkinfoldKey] != null)
      ? BiometricsService.durninWomersley4(median(sk['biceps']!), median(sk['triceps']!), median(sk['subscapular']!), median(sk['suprailiac']!), ageYears, sex) : null;
    const ecartMax = (() => {
      const vals = [bf13, bfJP7, bfDW4].filter((v): v is number => v !== null);
      if (vals.length < 2) return null;
      return parseFloat((Math.max(...vals) - Math.min(...vals)).toFixed(1));
    })();
    return { ffmi, whr, whtr, navyBF, lbm, imcVal, ffmiNorm, bfRange, s13Total, bf13, bfJP7, bfDW4, ecartMax };
  }, [measureStore.history, anthropoStore.latest, profileAge, profileSex]);

  // Dernière pesée connue (quand pas d'entrée WeightEntry pour la date sélectionnée)
  const lastKnownWeight = useMemo(() => {
    const todayWeight = weightStore.entries.find(e => e.date === selectedDate && e.weight != null);
    if (todayWeight) return null;
    const sorted = weightStore.entries
      .filter(e => e.date < selectedDate && e.weight != null)
      .sort((a, b) => b.date.localeCompare(a.date));
    if (!sorted.length || !sorted[0]) return null;
    const last = sorted[0];
    const diffMs = new Date(selectedDate).getTime() - new Date(last.date).getTime();
    const diffDays = Math.round(diffMs / (24 * 60 * 60 * 1000));
    return { weight: last.weight!, daysAgo: diffDays };
  }, [weightStore.entries, selectedDate]);

  // S2.4 — Suppression mesure
  const handleDeleteMeasurement = (date: string) => {
    Alert.alert('Suppression', `Supprimer la mesure du ${date} ?`, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: () => { void measureStore.remove(date); } },
    ]);
  };

  // Load entry for selected date
  useEffect(() => {
    if (!measureStore.loading) {
      const entry = measureStore.getByDate(selectedDate);
      if (entry) {
        setCurrentEntry({
          ...blankEntry,
          date: entry.date,
          body_fat_pct: entry.body_fat_pct ?? 0,
          circumferences: (entry.circumferences ?? {}) as Partial<Record<CircumferenceKey, TrialTuple>>,
          skinfolds: (entry.skinfolds ?? {}) as Partial<Record<SkinfoldKey, TrialTuple>>,
        });
      } else {
        setCurrentEntry({ ...blankEntry, date: selectedDate });
      }
    }
  }, [measureStore.loading, selectedDate]);

  const persistEntry = (entry: typeof blankEntry) => {
    const ap = anthropoStore.latest;
    const profileHeight = ap?.heightCm;
    const waist = entry.circumferences?.waist ? median(entry.circumferences.waist) : undefined;
    const hip = entry.circumferences?.hips ? median(entry.circumferences.hips) : undefined;
    const whtr = waist && profileHeight ? waist / profileHeight : undefined;
    const whr = waist && hip ? waist / hip : undefined;
    const wKg = getWeightKg(selectedDate);
    const measureProfile = ap ? {
      age: profileAge,
      sex: profileSex,
      heightCm: ap.heightCm,
      ...(wKg > 0 ? { weightKg: wKg } : {}),
    } : undefined;
    void measureStore.save({
      v: 3 as const,
      savedAt: Date.now(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      ...entry,
      date: selectedDate,
      ...(whtr !== undefined ? { whtr } : {}),
      ...(whr !== undefined ? { whr } : {}),
    }, measureProfile);
  };

  const handleAddEntry = () => {
    if (!inputText.trim()) return;
    addEntry(todayStr, {
      id: uid(),
      timestamp: Date.now(),
      module: 'mesure',
      rawText: inputText,
      tokens: [{ label: 'BIO', value: 'CAPTURE', icon: 'dna' }]
    });
    setInputText('');
  };

  const handlePartPress = (partId: string) => {
    if (selectedPart === partId) { setSelectedPart(null); return; }
    setSelectedPart(partId);
    const triple = currentEntry.circumferences?.[partId as CircumferenceKey];
    setInputValue(triple ? String(triple[0]) : '');
  };

  const saveMeasurement = () => {
    if (!selectedPart) return;
    const val = parseFloat(inputValue.replace(',', '.'));
    if (isNaN(val) || val <= 0) { setSelectedPart(null); return; }
    const newEntry = { ...currentEntry };
    newEntry.circumferences = { ...newEntry.circumferences, [selectedPart as CircumferenceKey]: [val, val, val] as TrialTuple };
    setCurrentEntry(newEntry);
    persistEntry(newEntry);
    setSelectedPart(null);
    setInputValue('');
  };

  const updateWeight = (val: string) => {
    const w = parseFloat(val.replace(',', '.'));
    if (isNaN(w) || w <= 0) return;
    const existing = weightStore.entries.find(e => e.date === selectedDate);
    if (existing) {
      void weightStore.update({ ...existing, weight: w });
    } else {
      void weightStore.add({ v: 3 as const, date: selectedDate, savedAt: Date.now(), weight: w, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    }
  };

  const updateBpm = (val: string) => {
    const b = parseInt(val);
    if (isNaN(b) || b <= 0) return;
    const existing = weightStore.entries.find(e => e.date === selectedDate);
    if (existing) {
      void weightStore.update({ ...existing, bpm_rest: b });
    } else {
      void weightStore.add({
        v: 3 as const,
        date: selectedDate,
        savedAt: Date.now(),
        bpm_rest: b,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
    }
  };

  const updateSkinfold = (site: string, val: string) => {
    const v = parseFloat(val.replace(',', '.'));
    const newEntry = { ...currentEntry };
    if (!isNaN(v) && v > 0) {
      newEntry.skinfolds = { ...newEntry.skinfolds, [site as SkinfoldKey]: [v, v, v] as TrialTuple };
    }
    const sk = newEntry.skinfolds ?? {};
    const a = profileAge;
    const sex = profileSex;

    // Each formula computed independently from its own sites only — no cascade, no coefficient correction
    const s13Total = ALL13_SITES.every(k => sk[k as SkinfoldKey] != null)
      ? ALL13_SITES.reduce((sum, k) => sum + median(sk[k as SkinfoldKey]!), 0) : 0;
    const bf13 = s13Total > 0 ? BiometricsService.skinfolds13(s13Total, a, sex) : null;
    const bfJP7 = JP7_SITES.every(k => sk[k as SkinfoldKey] != null)
      ? BiometricsService.jacksonPollock7(median(sk['pectoral']!), median(sk['axillaire']!), median(sk['triceps']!), median(sk['subscapular']!), median(sk['abdominal']!), median(sk['suprailiac']!), median(sk['thigh_anterior']!), a, sex) : null;
    const bfDW4 = DW4_SITES.every(k => sk[k as SkinfoldKey] != null)
      ? BiometricsService.durninWomersley4(median(sk['biceps']!), median(sk['triceps']!), median(sk['subscapular']!), median(sk['suprailiac']!), a, sex) : null;
    // body_fat_pct stores best available: 13-plis > JP7 > DW4 (no fallback beyond)
    const bf = bf13 ?? bfJP7 ?? bfDW4;
    newEntry.body_fat_pct = bf !== null ? parseFloat(bf.toFixed(2)) : 0;
    setCurrentEntry(newEntry);
    persistEntry(newEntry);
  };

  const currentWeightEntry = weightStore.entries.find(e => e.date === selectedDate);
  const currentBpmRest = currentWeightEntry?.bpm_rest ?? 0;

  return { theme, navigate, addEntry, measureStore, weightStore, anthropoStore, weightInput, setWeightInput, selectedPart, setSelectedPart, inputValue, setInputValue, showProfileEditor, setShowProfileEditor, profileSex, profileAge, profileIncomplete, todayStr, selectedDate, setSelectedDate, shiftDate, inputText, setInputText, blankEntry, currentEntry, setCurrentEntry, weightFilter, setWeightFilter, targetWeightKg, setTargetWeightKg, targetBodyFatPct, setTargetBodyFatPct, getWeightKg, weightSeries, weeklyTrend, goalProgress, indices, lastKnownWeight, handleDeleteMeasurement, persistEntry, handleAddEntry, handlePartPress, saveMeasurement, updateWeight, updateBpm, updateSkinfold, currentWeightEntry, currentBpmRest };
}

export type MensurationState = ReturnType<typeof useMensuration>;
