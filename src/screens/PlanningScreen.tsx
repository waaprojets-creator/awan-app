import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { View, Text, ScrollView, Modal, Alert, Vibration } from 'react-native';
import { usePlanner } from '../hooks/usePlanner';
import { useWorkoutStore } from '../hooks/useWorkoutStore';
import { useMeasurementStore } from '../hooks/useMeasurementStore';
import { useWeightStore } from '../hooks/useWeightStore';
import { ds as dsDate } from '../utils/storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeInDown, runOnJS } from 'react-native-reanimated';
import { CATS, MONTHS, DAYS_S } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import { FontSans, FontMono } from '../constants/typography';
import { L } from '../constants/labels';
import { ds, parseDate, uid, dateId } from '../utils/storage';
import { TimelineService } from '../modules/planning/timeline';
import { eventBus } from '../data/events/bus';
import type { EventMap } from '../data/events/types';
import { useTimeline } from '../hooks/useTimeline';
import { useAppState } from '../context/AppStateContext';
import { Plus, Download, ChevronLeft, ChevronRight, Zap, Layers, Trash } from 'lucide-react-native';
import { dominantEnergy } from '../modules/planning/engine/energyModel';
import { Card } from '../components/ui/Card';
import { Heading } from '../components/ui/Heading';
import { ScreenHeader } from '../components/ui/ScreenHeader';
import { Touch } from '../components/ui/Touch';
import { TimelineView } from '../components/planning/TimelineView';
import { Fs, Fw, Ls, Clr, Sp } from '../theme/tokens';
import { TextInput } from './planning/inputs';
import { DraggableEvent } from './planning/DraggableEvent';
import { STABS, minToTime } from './planning/constants';
import { MonthlyCellItem } from './planning/MonthlyCellItem';
import { EventModal } from './planning/EventModal';
import { ImportModal } from './planning/ImportModal';
import { TimelineBar } from './planning/TimelineBar';
import { SelDaySection } from './planning/SelDaySection';
import { sp } from './planning/styles';
import { useAppStore } from '../data/store/appStore';

export default function PlanningScreen() {
  const insets = useSafeAreaInsets();
  void insets;
  const { db, updateDb, navigate } = useAppState() as any;
  void navigate;
  const theme = useTheme();
  const scrollRef = useRef(null);

  const [subTab, setSubTab] = useState(1);
  const [prevTab, setPrevTab] = useState(1);
  const [calDate, setCalDate] = useState(new Date());
  const [wkDate, setWkDate] = useState(new Date());
  const [annDate, setAnnDate] = useState(new Date());
  const [selDate, setSelDate] = useState(new Date());
  const [showEvModal, setShowEvModal] = useState(false);
  const [showRtModal, setShowRtModal] = useState(false);
  void showRtModal;
  const [showImportModal, setShowImportModal] = useState(false);
  const [editEv, setEditEv] = useState<any>(null);
  const [dragConfirm, setDragConfirm] = useState<any>(null);
  const [creatingEv, setCreatingEv] = useState<any>(null);
  const creatingEvRef = useRef<any>(null);

  const planner = usePlanner();
  const workoutStore = useWorkoutStore();
  const measureStore = useMeasurementStore();
  const weightStore = useWeightStore();
  const [aiTitle, setAiTitle] = useState('');
  const [aiDuration, setAiDuration] = useState('30');
  const [aiPriority, setAiPriority] = useState<1 | 2 | 3>(3);
  const [aiTimeCategory, setAiTimeCategory] = useState<'production' | 'friction' | 'slack' | 'somatique' | null>(null);
  // J6 : coût horaire de délégation, saisi pour une tâche de friction.
  const [aiDelegationCost, setAiDelegationCost] = useState('');
  // J7 : bloc Deep Work (production, sanctuarisé, durée minimale réglable).
  const [aiDeepWork, setAiDeepWork] = useState(false);
  const deepWorkMinMin = useAppStore((st) => st.deepWorkMinMin);

  const [dayCounts, setDayCounts] = useState<Record<string, number>>({});
  const [todayCount, setTodayCount] = useState(0);
  const [busVersion, setBusVersion] = useState(0);
  const { items: selDayItems } = useTimeline(ds(selDate));

  const categories = useMemo(() => {
    const base: any = { ...CATS };
    if (db?.categories) {
      db.categories.forEach((c: any) => { base[c.key] = { l: c.label, c: c.color }; });
    }
    return base;
  }, [db?.categories]);

  // Abonnement event bus → recharger les counts quand une donnée est enregistrée dans un silo
  useEffect(() => {
    const EVENTS: ReadonlyArray<keyof EventMap> = [
      'workout.completed', 'meal.logged', 'measurement.recorded', 'day.ended',
      'planning.optimized', 'journal.logged', 'prayer.logged', 'quran.logged', 'habit.logged',
    ];
    const offs = EVENTS.map(ev => eventBus.on(ev, () => setBusVersion(v => v + 1)));
    return () => offs.forEach(off => off());
  }, []);

  // Counts du mois visible (dots grille mensuelle + dot hebdo)
  useEffect(() => {
    let cancelled = false;
    const yr = calDate.getFullYear(), mo = calDate.getMonth();
    const dim = new Date(yr, mo + 1, 0).getDate();
    const entries: Array<{ dstr: string; p: Promise<number> }> = [];
    for (let day = 1; day <= dim; day++) {
      const dstr = `${yr}-${String(mo + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      entries.push({ dstr, p: TimelineService.getByDate(dstr).then(items => items.length) });
    }
    Promise.all(entries.map(async ({ dstr, p }) => ({ dstr, count: await p }))).then(results => {
      if (cancelled) return;
      setDayCounts(prev => {
        const next = { ...prev };
        results.forEach(({ dstr, count }) => { next[dstr] = count; });
        return next;
      });
    });
    return () => { cancelled = true; };
  }, [calDate, busVersion]);

  // Counts de l'année (dots grille annuelle) — chargés mois par mois
  useEffect(() => {
    let cancelled = false;
    const yr = annDate.getFullYear();
    const loadYear = async () => {
      for (let mo = 0; mo < 12 && !cancelled; mo++) {
        const dim = new Date(yr, mo + 1, 0).getDate();
        const entries: Array<{ dstr: string; p: Promise<number> }> = [];
        for (let day = 1; day <= dim; day++) {
          const dstr = `${yr}-${String(mo + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          entries.push({ dstr, p: TimelineService.getByDate(dstr).then(items => items.length) });
        }
        const results = await Promise.all(entries.map(async ({ dstr, p }) => ({ dstr, count: await p })));
        if (!cancelled) {
          setDayCounts(prev => {
            const next = { ...prev };
            results.forEach(({ dstr, count }) => { next[dstr] = count; });
            return next;
          });
        }
      }
    };
    loadYear();
    return () => { cancelled = true; };
  }, [annDate, busVersion]);

  // Compte du jour actuel (carte stat en bas)
  useEffect(() => {
    let cancelled = false;
    TimelineService.getByDate(ds(new Date())).then(items => { if (!cancelled) setTodayCount(items.length); });
    return () => { cancelled = true; };
  }, [busVersion]);

  // Création d'événement par appui long + glissement vertical sur la grille quotidienne.
  // (remplace les anciens pointer events web par un geste react-native-gesture-handler)
  const HOUR_PX = 80;
  const beginCreate = (y: number) => {
    let totalMins = (y / HOUR_PX) * 60;
    totalMins = Math.floor(totalMins / 15) * 15;
    let hh = Math.floor(totalMins / 60);
    let mm = Math.floor(totalMins % 60);
    if (hh > 23) { hh = 23; mm = 45; }
    const ev = { startY: y, startMins: hh * 60 + mm, duration: 15, title: 'Occupé', category: 'perso' };
    creatingEvRef.current = ev;
    setCreatingEv(ev);
  };
  const growCreate = (translationY: number) => {
    const cur = creatingEvRef.current;
    if (!cur || translationY <= 0) return;
    const blocks = Math.round(((translationY / HOUR_PX) * 60) / 15);
    const next = { ...cur, duration: Math.max(15, 15 + blocks * 15) };
    creatingEvRef.current = next;
    setCreatingEv(next);
  };
  const endCreate = () => {
    const cur = creatingEvRef.current;
    if (!cur) return;
    const newEv = {
      id: `ev_${Date.now()}`,
      date: ds(selDate),
      time: `${String(Math.floor(cur.startMins / 60)).padStart(2, '0')}:${String(cur.startMins % 60).padStart(2, '0')}`,
      duration: cur.duration.toString(),
      title: cur.title,
      category: cur.category,
    };
    updateDb({ ...db, events: [...(db.events || []), newEv] });
    creatingEvRef.current = null;
    setCreatingEv(null);
  };

  const handleEventDragEnd = (ev: any, info: any, hourHeight: number) => {
    let [hh, mm] = (ev.time || '00:00').split(':').map(Number);
    const top = (hh + mm / 60) * hourHeight;
    const newTop = Math.max(0, top + info.offset.y);
    let totalMins = (newTop / hourHeight) * 60;
    totalMins = Math.round(totalMins / 15) * 15;
    let newH = Math.floor(totalMins / 60);
    let newM = Math.floor(totalMins % 60);
    if (newH > 23) { newH = 23; newM = 45; }
    const newTime = `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`;
    if (newTime === ev.time) return;
    if (ev.isRt) setDragConfirm({ ev, newTime });
    else updateEventTime(ev, newTime);
  };

  const updateEventTime = (ev: any, newTime: string) => {
    const idx = (db.events || []).findIndex((e: any) => e.id === ev.id);
    if (idx >= 0) {
      const freshEvs = [...db.events];
      freshEvs[idx] = { ...freshEvs[idx], time: newTime };
      updateDb({ ...db, events: freshEvs });
    }
  };

  const confirmRoutineUpdate = (applyToAll: boolean) => {
    if (!dragConfirm) return;
    const { ev, newTime } = dragConfirm;
    const freshDb = { ...db, routines: [...(db.routines || [])], events: [...(db.events || [])] };
    if (applyToAll) {
      const idx = freshDb.routines.findIndex((r: any) => r.id === ev.originalRtId);
      if (idx >= 0) freshDb.routines[idx] = { ...freshDb.routines[idx], time: newTime };
    } else {
      const idx = freshDb.routines.findIndex((r: any) => r.id === ev.originalRtId);
      if (idx >= 0) freshDb.routines[idx] = { ...freshDb.routines[idx], excludedDates: [...(freshDb.routines[idx].excludedDates || []), ev.date] };
      freshDb.events.push({ ...ev, id: `ev_${Date.now()}`, time: newTime, category: 'routine', isRt: false });
    }
    updateDb(freshDb);
    setDragConfirm(null);
  };

  const monthlyCells = useMemo(() => {
    const yr = calDate.getFullYear(), mo = calDate.getMonth();
    const first = new Date(yr, mo, 1).getDay();
    const start = first === 0 ? 6 : first - 1;
    const dim = new Date(yr, mo + 1, 0).getDate();
    const dipm = new Date(yr, mo, 0).getDate();
    const cells = [];
    const todayStr = ds(new Date());
    for (let i = start - 1; i >= 0; i--) cells.push({ day: dipm - i, cur: false, dstr: null, evs: [] });
    for (let day = 1; day <= dim; day++) {
      const dstr = `${yr}-${String(mo+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
      cells.push({ day, cur: true, dstr, isToday: dstr === todayStr, evs: (dayCounts[dstr] ?? 0) > 0 ? [true] : [] });
    }
    while (cells.length % 7 !== 0) cells.push({ day: cells.length - (start + dim) + 1, cur: false, dstr: null, evs: [] });
    return cells;
  }, [calDate, dayCounts]);

  const selectDate = useCallback((dateStr: string) => {
    if (ds(selDate) === dateStr) { setPrevTab(subTab); setSubTab(3); }
    else setSelDate(parseDate(dateStr));
  }, [selDate, subTab]);

  function renderMonthly() {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ paddingBottom: Sp[25] }} showsVerticalScrollIndicator={false}>
        <View style={[sp.rowBetween, { paddingHorizontal: Sp[6], marginBottom: Sp[8] }]}>
          <Touch onPress={() => setCalDate(new Date(calDate.getFullYear(), calDate.getMonth()-1, 1))} style={[sp.navBtn, { borderColor: theme.border }]}>
            <ChevronLeft size={20} color={theme.mute} />
          </Touch>
          <View style={{ alignItems: 'center' }}>
            <Text style={{ fontSize: Fs.body, fontWeight: Fw.display, color: theme.title, textTransform: 'uppercase', letterSpacing: Ls.t4_2, fontFamily: FontMono }}>{MONTHS[calDate.getMonth()]}</Text>
            <Text style={[sp.sm, { color: theme.selected, textAlign: 'center' }]}>{calDate.getFullYear()}</Text>
          </View>
          <Touch onPress={() => setCalDate(new Date(calDate.getFullYear(), calDate.getMonth()+1, 1))} style={[sp.navBtn, { borderColor: theme.border }]}>
            <ChevronRight size={20} color={theme.mute} />
          </Touch>
        </View>
        <View style={{ flexDirection: 'row', paddingHorizontal: Sp[4], marginBottom: Sp[4] }}>
          {DAYS_S.map((d, i) => (
            <View key={i} style={{ flex: 1, alignItems: 'center' }}>
              <Text style={{ fontSize: Fs.xs, fontWeight: Fw.display, textTransform: 'uppercase', fontFamily: FontMono, letterSpacing: Ls.xs_02, color: i >= 5 ? theme.selected : theme.mute, opacity: i >= 5 ? 0.5 : 1 }}>{d}</Text>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: Sp[4], marginBottom: Sp[6] }}>
          {monthlyCells.map((cell, i) => (
            <MonthlyCellItem
              key={i}
              cell={cell}
              isSel={!!(cell.dstr && cell.dstr === ds(selDate))}
              onSelect={selectDate}
            />
          ))}
        </View>
        {/* Événements du jour sélectionné */}
        <View style={{ paddingHorizontal: Sp[4], paddingBottom: Sp[6] }}>
          <Text style={{ textTransform: 'uppercase', marginBottom: Sp[3], fontFamily: FontSans, fontSize: Fs.xxs, fontWeight: Fw.value, color: theme.mute, letterSpacing: Ls.t2_1 }}>
            {new Date(selDate).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}
          </Text>
          <SelDaySection items={selDayItems} onAdd={() => setShowEvModal(true)} onAddRt={() => setShowRtModal(true)} />
        </View>
      </ScrollView>
    );
  }

  function renderWeekly() {
    const d = new Date(wkDate), dow = d.getDay() === 0 ? 6 : d.getDay() - 1;
    const mon = new Date(d); mon.setDate(d.getDate() - dow);
    const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
    const lbl = mon.toLocaleDateString('fr-FR',{day:'numeric',month:'short'})+' — '+sun.toLocaleDateString('fr-FR',{day:'numeric',month:'short'});
    const cols = Array.from({ length: 7 }).map((_, i) => {
      const day = new Date(mon); day.setDate(mon.getDate() + i);
      const dstr = ds(day);
      return { day, dstr, evs: (db?.events || []).filter((e: any) => e.date === dstr) };
    });
    const hours = Array.from({ length: 24 }).map((_, h) => `${String(h).padStart(2, '0')}:00`);
    return (
      <View style={{ flex: 1 }}>
        <View style={[sp.rowBetween, { paddingHorizontal: Sp[6], marginBottom: Sp[8] }]}>
          <Touch onPress={() => setWkDate(new Date(wkDate.getTime() - 7*86400000))} style={[sp.navBtn, { borderColor: theme.border }]}><ChevronLeft size={20} color={theme.mute} /></Touch>
          <Text style={{ fontSize: Fs.md, fontWeight: Fw.display, color: theme.title, textTransform: 'uppercase', letterSpacing: Ls.t4, fontFamily: FontMono }}>{lbl.toUpperCase()}</Text>
          <Touch onPress={() => setWkDate(new Date(wkDate.getTime() + 7*86400000))} style={[sp.navBtn, { borderColor: theme.border }]}><ChevronRight size={20} color={theme.mute} /></Touch>
        </View>
        <View style={{ flexDirection: 'row', paddingLeft: Sp[12], paddingRight: Sp[4], marginBottom: Sp[6] }}>
          {cols.map((c, i) => {
            const isToday = c.dstr === ds(new Date());
            return (
              <Touch key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', height: 64, borderWidth: 1, borderColor: isToday ? Clr.gold30 : 'transparent', backgroundColor: isToday ? Clr.gold10 : 'transparent' }} onPress={() => selectDate(c.dstr)}>
                <Text style={{ fontSize: Fs.xs, fontWeight: Fw.display, color: theme.mute, marginBottom: Sp[2], textTransform: 'uppercase', letterSpacing: Ls.xs_02, fontFamily: FontMono }}>{DAYS_S[i]}</Text>
                <Text style={{ fontSize: Fs.t20, fontWeight: Fw.display, color: isToday ? theme.selected : theme.title }}>{c.day.getDate()}</Text>
                {(dayCounts[c.dstr] ?? 0) > 0 && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: isToday ? theme.selected : Clr.gold50, marginTop: Sp[0.75] }} />}
              </Touch>
            );
          })}
        </View>
        <ScrollView ref={scrollRef} contentContainerStyle={{ paddingBottom: Sp[25] }} style={{ flex: 1, backgroundColor: theme.bg }}>
          <View style={{ flexDirection: 'row' }}>
            <View style={{ width: 48, borderRightWidth: 1, borderRightColor: Clr.white5 }}>
              {hours.map((h, i) => <View key={i} style={{ height: 80, alignItems: 'center' }}><Text style={{ fontSize: Fs.sm, fontFamily: FontMono, color: theme.mute, fontWeight: Fw.display, marginTop: Sp[2], opacity: 0.4 }}>{h}</Text></View>)}
            </View>
            <View style={{ flex: 1, flexDirection: 'row', position: 'relative' }}>
              {cols.map((c, i) => (
                <View key={i} style={{ flex: 1, borderRightWidth: 1, borderRightColor: Clr.white5, position: 'relative' }}>
                  {hours.map((_, h) => <View key={h} style={{ height: 80, borderBottomWidth: 1, borderBottomColor: Clr.white5, opacity: 0.05 }} />)}
                  {c.evs.map((ev: any) => ev.time && <DraggableEvent key={ev.id} ev={ev} hourHeight={20} handleEventDragEnd={handleEventDragEnd} setEditEv={setEditEv} setShowEvModal={setShowEvModal} categories={categories} />)}
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      </View>
    );
  }

  function renderAnnual() {
    const yr = annDate.getFullYear();
    return (
      <ScrollView showsVerticalScrollIndicator={false} style={{ paddingHorizontal: Sp[6] }}>
        <View style={[sp.rowBetween, { marginBottom: Sp[8], paddingBottom: Sp[4], borderBottomWidth: 1, borderBottomColor: Clr.white5 }]}>
          <Touch onPress={() => setAnnDate(new Date(yr - 1, 0, 1))} style={[sp.navBtn, { borderColor: theme.border }]}><ChevronLeft size={18} color={theme.mute} /></Touch>
          <Text style={{ fontSize: Fs.t30, fontWeight: Fw.display, color: theme.title, letterSpacing: Ls.tn0_6 }}>{yr}</Text>
          <Touch onPress={() => setAnnDate(new Date(yr + 1, 0, 1))} style={[sp.navBtn, { borderColor: theme.border }]}><ChevronRight size={18} color={theme.mute} /></Touch>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Sp[4], marginBottom: Sp[24] }}>
          {Array.from({ length: 12 }).map((_, mo) => {
            const dim = new Date(yr, mo + 1, 0).getDate();
            const moStr = String(mo + 1).padStart(2, '0');
            const daysSet = new Set(
              Object.entries(dayCounts)
                .filter(([dstr, cnt]) => dstr.startsWith(`${yr}-${moStr}-`) && cnt > 0)
                .map(([dstr]) => parseInt(dstr.split('-')[2]!, 10))
            );
            const first = new Date(yr, mo, 1).getDay();
            const start = first === 0 ? 6 : first - 1;
            const cells = [];
            for (let i = 0; i < start; i++) cells.push(null);
            for (let day = 1; day <= dim; day++) cells.push({ day, has: daysSet.has(day) });
            return (
              <Card key={mo} variant="flat" style={{ width: '47%', padding: Sp[4], backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white5 }}>
                <Text style={{ fontSize: Fs.md, fontWeight: Fw.display, color: theme.selected, textTransform: 'uppercase', marginBottom: Sp[3], textAlign: 'center', letterSpacing: Ls.md_03, fontFamily: FontMono }}>{MONTHS[mo]}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                  {cells.map((c, i) => <View key={i} style={{ width: '14.28%', height: 16, alignItems: 'center', justifyContent: 'center' }}>{c && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.has ? theme.selected : Clr.white5 }} />}</View>)}
                </View>
              </Card>
            );
          })}
        </View>
      </ScrollView>
    );
  }

  function renderDaily() {
    const dstr = ds(selDate);
    const day = new Date(selDate);
    const lbl = day.toLocaleDateString('fr-FR',{weekday:'long', day:'numeric',month:'short'});
    const hours = Array.from({ length: 24 }).map((_, h) => `${String(h).padStart(2, '0')}:00`);
    const gridGesture = Gesture.Pan()
      .activateAfterLongPress(600)
      .onStart((e) => {
        runOnJS(Vibration.vibrate)(20);
        runOnJS(beginCreate)(e.y);
      })
      .onUpdate((e) => { runOnJS(growCreate)(e.translationY); })
      .onEnd(() => { runOnJS(endCreate)(); })
      .onFinalize(() => { runOnJS(endCreate)(); });
    return (
      <View style={{ flex: 1 }}>
        <View style={[sp.row, { paddingHorizontal: Sp[6], marginBottom: Sp[6] }]}>
          <Touch onPress={() => setSubTab(prevTab)} style={[sp.navBtn, { borderColor: theme.border }]}><ChevronLeft size={20} color={theme.mute} /></Touch>
          <View style={{ flex: 1, alignItems: 'center' }}><Text style={{ fontSize: Fs.t12, fontWeight: Fw.display, color: theme.title, textTransform: 'uppercase', letterSpacing: Ls.t4_8, fontFamily: FontMono }}>{lbl.toUpperCase()}</Text></View>
          <Touch onPress={() => setShowEvModal(true)} style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.selected }}><Plus size={18} color={theme.bg} strokeWidth={3} /></Touch>
        </View>
        <ScrollView ref={scrollRef} contentContainerStyle={{ paddingBottom: Sp[25] }} scrollEnabled={!creatingEv} style={{ flex: 1, backgroundColor: theme.bg }}>
          <View style={{ flexDirection: 'row' }}>
            <View style={{ width: 48, borderRightWidth: 1, borderRightColor: Clr.white5 }}>
              {hours.map((h, i) => <View key={i} style={{ height: 80, alignItems: 'center', paddingTop: Sp[2] }}><Text style={{ fontSize: Fs.md, fontFamily: FontMono, fontWeight: Fw.display, color: theme.mute, opacity: 0.4 }}>{h}</Text></View>)}
            </View>
            <GestureDetector gesture={gridGesture}>
              <View style={{ flex: 1, position: 'relative' }}>
                {hours.map((_, h) => <View key={h} style={{ height: 80, borderBottomWidth: 1, borderBottomColor: Clr.white5, opacity: 0.05 }} />)}
                {creatingEv && <View style={{ position: 'absolute', left: 4, right: 4, backgroundColor: Clr.gold20, borderLeftWidth: 4, borderLeftColor: theme.selected, padding: Sp[3], zIndex: 10, top: (creatingEv.startMins / 60) * 80, height: (creatingEv.duration / 60) * 80 }}><Text style={{ fontSize: Fs.md, fontWeight: Fw.display, color: theme.title, textTransform: 'uppercase', letterSpacing: Ls.sm_02 }}>{creatingEv.title}</Text></View>}
                {(db?.events || []).filter((e: any) => e.date === dstr).map((ev: any) => ev.time && <DraggableEvent key={ev.id} ev={ev} hourHeight={80} handleEventDragEnd={handleEventDragEnd} setEditEv={setEditEv} setShowEvModal={setShowEvModal} categories={categories} />)}
                {selDayItems.filter(item => item.startMin != null).map(item => <TimelineBar key={item.id} item={item} hourHeight={80} theme={theme} />)}
              </View>
            </GestureDetector>
          </View>
        </ScrollView>
      </View>
    );
  }

  function renderAiSchedule() {
    const today = ds(new Date());
    const taskMap = new Map(planner.tasks.map(t => [t.id, t]));

    const addAiTask = async () => {
      const parsed = parseInt(aiDuration, 10);
      if (!aiTitle.trim() || isNaN(parsed) || parsed < 5) return;
      const dur = aiDeepWork ? Math.max(parsed, deepWorkMinMin) : parsed;
      const today = dsDate(new Date());
      await planner.saveTask({
        v: 5,
        id: dateId(today),
        date: today,
        scheduledDate: today,
        title: aiTitle.trim(),
        durationMin: dur,
        priority: aiPriority,
        domain: 'general',
        tags: aiDeepWork ? ['deep work'] : [],
        dependsOn: [],
        status: 'active',
        timeCategory: aiDeepWork ? 'production' : aiTimeCategory,
        rrule: null,
        delegationCostPerHour: aiTimeCategory === 'friction' && Number(aiDelegationCost.replace(',', '.')) > 0
          ? Number(aiDelegationCost.replace(',', '.'))
          : null,
        createdAt: Date.now(),
      });
      setAiTitle('');
      setAiDuration('30');
      setAiTimeCategory(null);
      setAiDelegationCost('');
      setAiDeepWork(false);
    };

    return (
      <ScrollView contentContainerStyle={{ paddingBottom: Sp[30] }} style={{ flex: 1, backgroundColor: theme.bg }} showsVerticalScrollIndicator={false}>
        <View style={{ paddingHorizontal: Sp[6], paddingTop: Sp[2], gap: Sp[8] }}>
          {/* Add task form */}
          <View>
            <Heading level={4} mono subtitle="Injection de Tâche">NOUVELLE MISSION</Heading>
            <View style={{ gap: Sp[3] }}>
              <TextInput
                style={[sp.field, { backgroundColor: theme.bg, color: theme.title }]}
                placeholder="TITRE DE LA TÂCHE..."
                placeholderTextColor={theme.mute}
                value={aiTitle}
                onChangeText={setAiTitle}
              />
              <View style={[sp.row, { gap: Sp[3], alignItems: 'flex-start' }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[sp.label, { color: theme.mute, marginBottom: Sp[2] }]}>DURÉE (MIN)</Text>
                  <TextInput
                    style={[sp.field, { backgroundColor: theme.bg, color: theme.title, fontFamily: FontMono }]}
                    placeholder="30"
                    placeholderTextColor={theme.mute}
                    keyboardType="numeric"
                    value={aiDuration}
                    onChangeText={setAiDuration}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[sp.label, { color: theme.mute, marginBottom: Sp[2] }]}>PRIORITÉ</Text>
                  <View style={[sp.row, { gap: Sp[1] }]}>
                    {([1, 2, 3] as const).map(p => {
                      const active = aiPriority === p;
                      return (
                        <Touch key={p} onPress={() => setAiPriority(p)} style={{ flex: 1, height: 56, alignItems: 'center', justifyContent: 'center', borderWidth: 1, backgroundColor: active ? Clr.gold20 : Clr.white5, borderColor: active ? theme.selected : Clr.white5 }}>
                          <Text style={{ fontSize: Fs.t12, fontWeight: Fw.display, fontFamily: FontMono, color: active ? theme.selected : theme.mute }}>{p}</Text>
                        </Touch>
                      );
                    })}
                  </View>
                </View>
              </View>
              <View>
                <Text style={[sp.label, { color: theme.mute, marginBottom: Sp[2] }]}>CATÉGORIE TEMPS</Text>
                <View style={[sp.row, { gap: Sp[1] }]}>
                  {([null, 'production', 'friction', 'slack'] as const).map(cat => {
                    const active = aiTimeCategory === cat;
                    const label = cat === null ? 'AUCUNE' : cat.toUpperCase();
                    const color = cat === 'production' ? theme.statusOk
                      : cat === 'friction' ? theme.statusWarn
                      : cat === 'slack' ? theme.statusInfo
                      : theme.mute;
                    return (
                      <Touch key={String(cat)} onPress={() => setAiTimeCategory(cat)} style={{ flex: 1, height: 40, alignItems: 'center', justifyContent: 'center', borderWidth: 1, backgroundColor: active ? Clr.white10 : Clr.white5, borderColor: active ? color : theme.border }}>
                        <Text style={{ fontSize: Fs.xs, fontWeight: Fw.display, fontFamily: FontMono, color: active ? color : theme.mute }}>{label}</Text>
                      </Touch>
                    );
                  })}
                </View>
              </View>
              <Touch onPress={() => { const next = !aiDeepWork; setAiDeepWork(next); if (next) setAiTimeCategory('production'); }}
                style={{ height: 40, alignItems: 'center', justifyContent: 'center', borderWidth: 1, backgroundColor: aiDeepWork ? Clr.white10 : Clr.white5, borderColor: aiDeepWork ? theme.selected : theme.border }}>
                <Text style={{ fontSize: Fs.xs, fontWeight: Fw.display, fontFamily: FontMono, color: aiDeepWork ? theme.selected : theme.mute }}>
                  {aiDeepWork ? `DEEP WORK · BLOC PROTÉGÉ · ${deepWorkMinMin} MIN MINIMUM` : 'DEEP WORK'}
                </Text>
              </Touch>
              {aiTimeCategory === 'friction' && !aiDeepWork && (
                <View>
                  <Text style={[sp.label, { color: theme.mute, marginBottom: Sp[2] }]}>COÛT POUR DÉLÉGUER (PAR HEURE, FACULTATIF)</Text>
                  <TextInput
                    style={[sp.field, { backgroundColor: theme.bg, color: theme.title, fontFamily: FontMono }]}
                    placeholder="ex. 25"
                    placeholderTextColor={theme.mute}
                    keyboardType="decimal-pad"
                    value={aiDelegationCost}
                    onChangeText={setAiDelegationCost}
                  />
                </View>
              )}
              <Touch onPress={addAiTask} style={{ height: 56, backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white10, alignItems: 'center', justifyContent: 'center' }}>
                <View style={[sp.row, { gap: Sp[3] }]}>
                  <Plus size={18} color={theme.selected} />
                  <Text style={[sp.label, { color: theme.selected }]}>INJECTER TÂCHE</Text>
                </View>
              </Touch>
            </View>
          </View>

          {/* Task list */}
          {planner.tasks.length > 0 && (
            <View>
              <Heading level={4} mono subtitle={`${planner.tasks.length} missions`}>FILE D'ATTENTE</Heading>
              <View style={{ gap: Sp[2] }}>
                {planner.tasks.map(t => {
                  const domainColor = (categories[t.domain] ?? CATS[t.domain as keyof typeof CATS])?.c ?? theme.mute;
                  const titleWeight: any = t.priority <= 1 ? Fw.display : t.priority <= 2 ? Fw.value : t.priority <= 3 ? Fw.label : Fw.body;
                  const titleSize = t.priority <= 1 ? 13 : t.priority <= 3 ? 12 : 11;
                  return (
                    <View key={t.id} style={[sp.row, { borderWidth: 1, borderColor: theme.border, backgroundColor: theme.surface }]}>
                      <View style={{ width: 3, alignSelf: 'stretch', backgroundColor: domainColor }} />
                      <View style={{ flex: 1, paddingHorizontal: Sp[4], paddingVertical: Sp[3] }}>
                        <Text style={{ fontFamily: FontMono, fontSize: Fs.xxs, fontWeight: Fw.value, color: domainColor, letterSpacing: Ls.t2_1, marginBottom: Sp[0.5] }}>{(categories[t.domain]?.l ?? t.domain ?? '').toUpperCase()}</Text>
                        <Text style={{ fontFamily: FontSans, fontSize: titleSize, fontWeight: titleWeight, color: theme.title, letterSpacing: titleSize * 0.04, textTransform: 'uppercase' }}>{t.title}</Text>
                        <Text style={{ fontFamily: FontMono, fontSize: Fs.xs, color: theme.mute, letterSpacing: Ls.t0_8, marginTop: Sp[0.5] }}>{t.durationMin} MIN · P{t.priority}</Text>
                      </View>
                      <Touch onPress={() => planner.deleteTask(t.id)} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border }}>
                        <Trash size={14} color={theme.mute} />
                      </Touch>
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {/* Optimize button */}
          <Touch onPress={() => planner.optimize(today)} style={{ height: 64, alignItems: 'center', justifyContent: 'center', borderWidth: 1, backgroundColor: planner.optimizing ? Clr.white5 : Clr.gold10, borderColor: planner.optimizing ? Clr.white10 : Clr.gold30 }}>
            <View style={[sp.row, { gap: Sp[3] }]}>
              <Zap size={20} color={planner.optimizing ? theme.mute : theme.selected} />
              <Text style={[sp.label, { color: planner.optimizing ? theme.mute : theme.selected }]}>{planner.optimizing ? 'CALCUL EN COURS...' : 'OPTIMISER AUJOURD\'HUI'}</Text>
            </View>
          </Touch>

          {/* Schedule result */}
          {planner.schedule && (
            <View>
              <Heading level={4} mono subtitle={`${planner.schedule.slots.length} créneaux`}>PLANNING OPTIMISÉ</Heading>
              {planner.schedule.slots.length === 0 ? (
                <Card variant="flat" style={{ paddingVertical: Sp[10], alignItems: 'center', backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white5 }}>
                  <Text style={[sp.label, { color: theme.mute }]}>AUCUN CRÉNEAU GÉNÉRÉ</Text>
                </Card>
              ) : (
                <View style={{ gap: Sp[2] }}>
                  {planner.schedule.slots.map((slot, i) => {
                    const task = taskMap.get(slot.taskId);
                    return (
                      <Card key={i} variant="flat" style={[sp.row, { gap: Sp[4], paddingVertical: Sp[4], paddingHorizontal: Sp[5], backgroundColor: theme.surface, borderWidth: 1, borderColor: Clr.gold10 }]}>
                        <View style={{ width: 64, alignItems: 'center' }}>
                          <Text style={{ fontSize: Fs.md, fontWeight: Fw.display, color: theme.selected, fontFamily: FontMono }}>{minToTime(slot.startMin)}</Text>
                          <Text style={{ fontSize: Fs.xs, fontWeight: Fw.value, color: theme.mute, fontFamily: FontMono }}>{minToTime(slot.endMin)}</Text>
                        </View>
                        <View style={{ width: 1, height: 32, backgroundColor: Clr.gold20 }} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontSize: Fs.body, fontWeight: Fw.value, color: theme.title, textTransform: 'uppercase', letterSpacing: Ls.tn0_35 }}>{task?.title ?? slot.taskId}</Text>
                          <Text style={[sp.sm, { color: theme.mute }]}>{slot.endMin - slot.startMin} MIN</Text>
                        </View>
                      </Card>
                    );
                  })}
                  {planner.schedule.unscheduled.length > 0 && (
                    <Card variant="flat" style={{ paddingVertical: Sp[4], paddingHorizontal: Sp[5], backgroundColor: `${theme.danger}0D`, borderWidth: 1, borderColor: `${theme.danger}33` }}>
                      <Text style={[sp.sm, { color: theme.danger }]}>{planner.schedule.unscheduled.length} TÂCHES NON PLANIFIÉES</Text>
                    </Card>
                  )}
                </View>
              )}
            </View>
          )}
        </View>
      </ScrollView>
    );
  }

  function renderUnifiedTimeline() {
    // Visionneur AWAN dans le temps — agrège les 8 types de tâches via
    // useTimeline (getByDate + event bus). Remplace l'ancien flux partiel
    // (séances + mesures + db.events mort).
    return <TimelineView />;
  }

  function renderAnalyse() {
    if (!planner.schedule) {
      return (
        <ScrollView contentContainerStyle={{ paddingBottom: Sp[30] }}>
          <View style={{ paddingHorizontal: Sp[6], paddingTop: Sp[8], gap: Sp[4] }}>
            <Card variant="flat" style={{ padding: Sp[6], backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white5 }}>
              <Text style={{ fontSize: Fs.md, fontWeight: Fw.display, color: theme.mute, textTransform: 'uppercase', letterSpacing: Ls.md_02, textAlign: 'center' }}>
                Lance l'optimiseur d'abord (onglet PLANIFIER)
              </Text>
            </Card>
          </View>
        </ScrollView>
      );
    }

    const taskMap = new Map(planner.tasks.map(t => [t.id, t]));
    const { slots, unscheduled } = planner.schedule;

    let totalSlackMin = 0;
    for (let i = 0; i + 1 < slots.length; i++) {
      const gap = slots[i + 1]!.startMin - slots[i]!.endMin;
      if (gap > 0) totalSlackMin += gap;
    }

    const highPrioSlots = slots.filter(s => (taskMap.get(s.taskId)?.priority ?? 99) === 1);
    const alignedSlots = highPrioSlots.filter(s => dominantEnergy(s.startMin, s.endMin - s.startMin) === 'high');
    const alignPct = highPrioSlots.length > 0 ? Math.round((alignedSlots.length / highPrioSlots.length) * 100) : null;

    const minToHH = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

    return (
      <ScrollView contentContainerStyle={{ paddingBottom: Sp[30] }} style={{ backgroundColor: theme.bg }} showsVerticalScrollIndicator={false}>
        <View style={{ paddingHorizontal: Sp[6], paddingTop: Sp[4], gap: Sp[6] }}>
          {/* Summary cards */}
          <Card variant="flat" style={{ padding: Sp[6], backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white5 }}>
            <Heading level={4} mono subtitle="Analyse du planning optimisé">RÉSULTATS</Heading>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: Sp[3], marginTop: Sp[4] }}>
              <View style={{ width: '47%', borderWidth: 1, borderColor: Clr.white5, padding: Sp[4] }}>
                <Text style={[sp.label, { color: theme.mute, marginBottom: Sp[1] }]}>CRÉNEAUX PLACÉS</Text>
                <Text style={{ fontSize: Fs.t24, fontWeight: Fw.display, fontFamily: FontMono, color: theme.title }}>{slots.length}</Text>
                {unscheduled.length > 0 && (
                  <Text style={{ fontSize: Fs.xs, fontFamily: FontMono, color: theme.statusWarn, marginTop: Sp[1] }}>{unscheduled.length} non placé{unscheduled.length > 1 ? 's' : ''}</Text>
                )}
              </View>
              <View style={{ width: '47%', borderWidth: 1, borderColor: Clr.white5, padding: Sp[4] }}>
                <Text style={[sp.label, { color: theme.mute, marginBottom: Sp[1] }]}>TEMPS LIBRE</Text>
                <Text style={{ fontSize: Fs.t24, fontWeight: Fw.display, fontFamily: FontMono, color: theme.title }}>{Math.round(totalSlackMin / 60)}h{totalSlackMin % 60 > 0 ? `${totalSlackMin % 60}m` : ''}</Text>
                <Text style={{ fontSize: Fs.xs, fontFamily: FontMono, color: theme.mute, marginTop: Sp[1] }}>entre créneaux</Text>
              </View>
            </View>
            {alignPct !== null && (
              <View style={{ marginTop: Sp[4], borderWidth: 1, borderColor: Clr.white5, padding: Sp[4] }}>
                <View style={[sp.rowBetween, { alignItems: 'baseline', marginBottom: Sp[2] }]}>
                  <Text style={[sp.label, { color: theme.mute }]}>ALIGNEMENT ÉNERGIE</Text>
                  <Text style={{ fontSize: Fs.t20, fontWeight: Fw.display, fontFamily: FontMono, color: alignPct >= 80 ? theme.statusOk : alignPct >= 50 ? theme.statusWarn : theme.danger }}>{alignPct}%</Text>
                </View>
                <Text style={{ fontSize: Fs.xs, color: theme.mute, lineHeight: Math.round(Fs.xs * 1.5) }}>
                  Tâches haute priorité placées en créneau haute énergie circadienne (06h–09h, 17h–19h)
                </Text>
                <View style={{ marginTop: Sp[2], height: 6, width: '100%', backgroundColor: theme.borderSoft }}>
                  <View style={{ height: '100%', width: `${alignPct}%`, backgroundColor: alignPct >= 80 ? theme.statusOk : alignPct >= 50 ? theme.statusWarn : theme.danger }} />
                </View>
              </View>
            )}
          </Card>

          {/* Slot list */}
          <Card variant="flat" style={{ padding: Sp[6], backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white5 }}>
            <Heading level={4} mono subtitle="Ordre chronologique">SÉQUENCE</Heading>
            <View style={{ gap: Sp[2], marginTop: Sp[4] }}>
              {slots.map((slot, i) => {
                const task = taskMap.get(slot.taskId);
                const energy = dominantEnergy(slot.startMin, slot.endMin - slot.startMin);
                const energyColor = energy === 'high' ? theme.statusOk : energy === 'medium' ? theme.statusWarn : theme.mute;
                return (
                  <View key={i} style={[sp.row, { gap: Sp[3], borderBottomWidth: 1, borderBottomColor: Clr.white5, paddingBottom: Sp[2] }]}>
                    <Text style={{ fontSize: Fs.xs, fontFamily: FontMono, color: theme.mute, width: 80 }}>{minToHH(slot.startMin)}–{minToHH(slot.endMin)}</Text>
                    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: energyColor }} />
                    <Text numberOfLines={1} style={{ fontSize: Fs.sm, fontWeight: Fw.display, color: theme.title, flex: 1, textTransform: 'uppercase', letterSpacing: Ls.t0_5 }}>{task?.title ?? slot.taskId}</Text>
                    {task && task.priority === 1 && (
                      <Text style={{ fontSize: Fs.xs, fontFamily: FontMono, color: theme.selected }}>P{task.priority}</Text>
                    )}
                  </View>
                );
              })}
            </View>
          </Card>
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <View style={{ paddingHorizontal: Sp[6], paddingTop: Sp[4], paddingBottom: Sp[1] }}>
        <View style={[sp.rowBetween, { alignItems: 'baseline' }]}>
          <View style={{ flex: 1 }}>
            <ScreenHeader tag="TIME · PLANNING" title="PLANNING" />
          </View>
          <Touch onPress={() => setShowImportModal(true)} style={{ marginBottom: Sp[6], width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border }}>
            <Download size={16} color={theme.mute} />
          </Touch>
        </View>
        <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: Clr.white10 }}>
          {STABS.map(({ id, label, Icon }) => {
            const active = subTab === id;
            return (
              <Touch key={id} style={{ flex: 1, paddingVertical: Sp[3], alignItems: 'center', justifyContent: 'center', gap: Sp[1.5], borderBottomWidth: 2, borderBottomColor: active ? theme.selected : 'transparent', opacity: active ? 1 : 0.4 }} onPress={() => setSubTab(id)}>
                <Icon size={18} color={active ? theme.selected : theme.mute} />
                <Text style={{ fontSize: Fs.sm, fontWeight: Fw.display, textTransform: 'uppercase', letterSpacing: Ls.sm_02, fontFamily: FontMono, color: active ? theme.title : theme.mute }}>{label}</Text>
              </Touch>
            );
          })}
        </View>
      </View>
      <Animated.View key={subTab} entering={FadeInDown.duration(220)} style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {subTab === 0 && renderWeekly()}
        {subTab === 1 && renderMonthly()}
        {subTab === 2 && renderAnnual()}
        {subTab === 3 && renderDaily()}
        {subTab === 4 && renderAiSchedule()}
        {subTab === 5 && renderUnifiedTimeline()}
        {subTab === 6 && renderAnalyse()}
      </Animated.View>
      <View style={{ paddingHorizontal: Sp[6], paddingBottom: Sp[24], flexDirection: 'row', gap: Sp[4], marginTop: 'auto' }}>
        <Card variant="flat" style={[sp.row, { flex: 1, gap: Sp[4], paddingVertical: Sp[6], paddingHorizontal: Sp[6], backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }]}>
          <View style={{ width: 40, height: 40, backgroundColor: Clr.gold10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Clr.gold20 }}><Zap size={18} color={theme.selected} /></View>
          <View><Text style={{ fontSize: Fs.t24, fontWeight: Fw.display, color: theme.title }}>{todayCount}</Text><Text style={[sp.sm, { color: theme.mute, fontFamily: FontMono }]}>Auj.</Text></View>
        </Card>
        <Card variant="flat" style={[sp.row, { flex: 1, gap: Sp[4], paddingVertical: Sp[6], paddingHorizontal: Sp[6], backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border }]}>
          <View style={{ width: 40, height: 40, backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: theme.border }}><Layers size={18} color={theme.mute} /></View>
          <View><Text style={{ fontSize: Fs.t24, fontWeight: Fw.display, color: theme.title }}>{(db?.tasks || []).filter((t: any) => !t.done).length}</Text><Text style={[sp.sm, { color: theme.mute, fontFamily: FontMono }]}>Tâches</Text></View>
        </Card>
      </View>
      <EventModal visible={showEvModal} initial={editEv} defaultDate={ds(selDate)} categories={categories} onClose={() => setShowEvModal(false)} onSave={async (ev: any) => { const evs = db.events || []; const newEvs = editEv ? evs.map((e: any) => e.id === editEv.id ? { ...e, ...ev } : e) : [...evs, { id: uid(), ...ev }]; await updateDb({ ...db, events: newEvs }); setShowEvModal(false); }} />
      <ImportModal visible={showImportModal} onClose={() => setShowImportModal(false)} onImport={async (json: string) => { try { const raw = JSON.parse(json); const newRoutines = (Array.isArray(raw) ? raw : [raw]).map(r => ({ id: uid(), name: r.name || 'Importé', time: r.time || '08:00', frequency: 'daily', color: theme.title })); await updateDb({ ...db, routines: [...(db.routines || []), ...newRoutines] }); setShowImportModal(false); } catch (e) { Alert.alert('Erreur', 'JSON invalide'); } }} />
      {dragConfirm && (
        <Modal transparent visible animationType="fade">
          <View style={{ flex: 1, backgroundColor: Clr.black90, justifyContent: 'center', alignItems: 'center', padding: Sp[8] }}>
            <Card variant="flat" style={{ width: '100%', padding: Sp[8], backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.selected }}>
              <Heading level={4} mono subtitle="Mise à jour routine" style={{ marginBottom: Sp[6] }}>{L.planning.editRoutine}</Heading>
              <Text style={{ fontSize: Fs.body, color: theme.mute, marginBottom: Sp[8], lineHeight: 22 }}>{L.planning.editPrompt}</Text>
              <View style={{ gap: Sp[4] }}>
                <Touch style={{ backgroundColor: theme.selected, height: 64, alignItems: 'center', justifyContent: 'center' }} onPress={() => confirmRoutineUpdate(true)}><Text style={{ fontWeight: Fw.display, color: Clr.black, fontSize: Fs.t12, textTransform: 'uppercase', letterSpacing: Ls.sm_02, fontFamily: FontMono }}>{L.planning.allOccurrences}</Text></Touch>
                <Touch style={{ backgroundColor: Clr.white5, borderWidth: 1, borderColor: Clr.white10, height: 64, alignItems: 'center', justifyContent: 'center' }} onPress={() => confirmRoutineUpdate(false)}><Text style={{ fontWeight: Fw.display, color: theme.title, fontSize: Fs.t12, textTransform: 'uppercase', letterSpacing: Ls.sm_02, fontFamily: FontMono }}>{L.planning.onlyThis}</Text></Touch>
                <Touch style={{ height: 48, alignItems: 'center', justifyContent: 'center' }} onPress={() => setDragConfirm(null)}><Text style={{ fontSize: Fs.md, fontWeight: Fw.display, color: theme.mute, textTransform: 'uppercase', letterSpacing: Ls.md_02, fontFamily: FontMono }}>{L.common.cancel}</Text></Touch>
              </View>
            </Card>
          </View>
        </Modal>
      )}
    </View>
  );
}

