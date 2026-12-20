import { Sp, Fs, Ls, Fw } from '../../theme/tokens';
import { useEffect, useState, useCallback } from 'react';
import { View, Text } from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { Card } from '@/components/ui/Card';
import { WidgetInfo } from '@/components/ui/WidgetInfo';
import { Touch } from '@/components/ui/Touch';
import { Heading } from '@/components/ui/Heading';
import { SleepService } from '@/services/sleepService';
import { WorkoutService } from '@/services/workoutService';
import { getStorage } from '@/data/storage/storageService';
import { migrateMealEntry } from '@/data/schemas/nutrition/mealEntry';
import { migratePrayerLog } from '@/data/schemas/islam/prayerLog';
import type { PrayerLogLatest } from '@/data/schemas/islam/prayerLog';
import type { MealEntryLatest } from '@/data/schemas/nutrition/mealEntry';
import type { SleepEntryLatest } from '@/data/schemas/sleep/sleepEntry';
import { Planner } from '@/modules/planning/api';
import type { ScheduleTaskLatest } from '@/data/schemas/planning/scheduleTask';
import { migrateDaySchedule, type DayScheduleLatest } from '@/data/schemas/planning/daySchedule';
import { useTheme } from '@/hooks/useTheme';
import { FontMono } from '@/constants/typography';
import type { TimeView, DayLayers, DaySlot, AllData } from './temps/types';
import { computeDayLayers, computeDaySlots, computePeriod } from './temps/compute';
import { ClockPie } from './temps/ClockPie';
import { StackedBars } from './temps/StackedBars';
import { StackedArea } from './temps/StackedArea';
import { Legend } from './temps/Legend';

// ─── Main component ───────────────────────────────────────────────────────────
export default function TempsTab() {
  const theme = useTheme();
  const [view, setView] = useState<TimeView>('semaine');
  const [offset, setOffset] = useState(0);
  const [allData, setAllData] = useState<AllData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeBar, setActiveBar] = useState<number | null>(null);

  // Load all data once
  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      try {
        const [sessions, sleepEntries, storage] = await Promise.all([
          WorkoutService.getAllSessions(),
          SleepService.getAll(),
          getStorage(),
        ]);
        const planner = new Planner(storage);
        const allTasks = await planner.getActiveTasks();

        // Build task lookup map for schedule slot resolution
        const taskMap: Record<string, ScheduleTaskLatest> = {};
        allTasks.forEach(t => { taskMap[t.id] = t; });

        // Load real per-day schedules from planning.schedule silo
        const scheduleKeys = await storage.list('planning.schedule');
        const scheduleEntries = await Promise.all(
          scheduleKeys.map(k => storage.get(k, migrateDaySchedule)),
        );
        const scheduleByDate: Record<string, DayScheduleLatest> = {};
        scheduleEntries.forEach(e => { if (e) scheduleByDate[e.date] = e; });

        const sleepByDate: Record<string, SleepEntryLatest> = {};
        sleepEntries.forEach(e => { sleepByDate[e.date] = e; });

        // Load meals
        const mealKeys = await storage.list('nutrition.meal');
        const mealEntries = await Promise.all(
          mealKeys.map(k => storage.get(k, migrateMealEntry)),
        );
        const mealsByDate: Record<string, MealEntryLatest[]> = {};
        mealEntries.forEach(e => {
          if (!e) return;
          if (!mealsByDate[e.date]) mealsByDate[e.date] = [];
          (mealsByDate[e.date] as MealEntryLatest[]).push(e);
        });

        // Load prayers
        const prayerKeys = await storage.list('islam.prayer');
        const prayerEntries = await Promise.all(
          prayerKeys.map(k => storage.get(k, migratePrayerLog)),
        );
        const prayersByDate: Record<string, PrayerLogLatest> = {};
        prayerEntries.forEach(e => {
          if (!e) return;
          prayersByDate[e.date] = e;
        });

        if (!active) return;
        setAllData({ sessions, sleepByDate, mealsByDate, prayersByDate, scheduleByDate, taskMap });
      } catch (_) {
        // silently fail — show empty state
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => { active = false; };
  }, []);

  const period = computePeriod(view, offset);

  const emptyAllData: AllData = {
    sessions: [], sleepByDate: {}, mealsByDate: {}, prayersByDate: {}, scheduleByDate: {}, taskMap: {},
  };
  const dayLayersList: DayLayers[] = period.days.map(date =>
    computeDayLayers(date, allData ?? emptyAllData),
  );

  const daySlots: DaySlot[] =
    allData && view === 'jour' && period.days[0]
      ? computeDaySlots(period.days[0], allData)
      : [];

  const handlePrev = useCallback(() => {
    setOffset(o => o - 1);
    setActiveBar(null);
  }, []);

  const handleNext = useCallback(() => {
    setOffset(o => Math.min(0, o + 1));
    setActiveBar(null);
  }, []);

  const handleViewChange = useCallback((v: TimeView) => {
    setView(v);
    setOffset(0);
    setActiveBar(null);
  }, []);

  const handleBarPress = useCallback((i: number) => {
    setActiveBar(prev => (prev === i ? null : i));
  }, []);

  const handleResetActiveBar = useCallback(() => {
    setActiveBar(null);
  }, []);

  const canGoForward = offset < 0;

  const VIEW_LABELS: Record<TimeView, string> = {
    jour: 'JOUR',
    semaine: 'SEMAINE',
    mois: 'MOIS',
    annee: 'ANNÉE',
  };

  return (
    <View style={{ flex: 1 }}>
      <WidgetInfo id="Wt2" title="CALENDRIER TEMPOREL" content="Visualisation jour/semaine/mois/année des activités classifiées — Production, Friction, Slack, Somatique, Islam. Base de calcul du Cet hebdomadaire." />
      {/* Sub-view selector */}
      <View
        style={{
          flexDirection: 'row',
          gap: Sp[2],
          marginBottom: Sp[4],
          paddingLeft: Sp[6],
          paddingRight: Sp[6],
        }}
      >
        {(Object.keys(VIEW_LABELS) as TimeView[]).map(v => {
          const isActive = view === v;
          return (
            <Touch
              key={v}
              onPress={() => handleViewChange(v)}
              style={{
                flex: 1,
                paddingTop: Sp[2],
                paddingBottom: Sp[2],
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 1,
              borderColor: isActive ? theme.selected : theme.border,
              }}
            >
              <Text
                style={{
                  fontFamily: FontMono,
                  fontSize: Fs.sm,
                  fontWeight: Fw.bold,
                  letterSpacing: Ls.t0_9,
                  color: isActive ? theme.selected : theme.mute,
                }}
              >
                {VIEW_LABELS[v]}
              </Text>
            </Touch>
          );
        })}
      </View>

      {/* Period navigator */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingLeft: Sp[6],
          paddingRight: Sp[6],
          marginBottom: Sp[4],
        }}
      >
        <Touch onPress={handlePrev} style={{ padding: Sp[2] }}>
          <ChevronLeft size={18} color={theme.text} />
        </Touch>
        <Text
          style={{
            fontFamily: FontMono,
            fontSize: Fs.t12,
            fontWeight: Fw.bold,
            color: theme.title,
            letterSpacing: Ls.t1_2,
            textTransform: 'uppercase',
            flex: 1,
            textAlign: 'center',
          }}
        >
          {period.label}
        </Text>
        <Touch
          onPress={handleNext}
          disabled={!canGoForward}
          style={{ padding: Sp[2], opacity: canGoForward ? 1 : 0.3 }}
        >
          <ChevronRight size={18} color={theme.text} />
        </Touch>
      </View>

      {/* Chart card */}
      <View style={{ paddingLeft: Sp[6], paddingRight: Sp[6] }}>
        <Card variant="flat">
          <Touch onPress={handleResetActiveBar} style={{ width: '100%' }}>
            <Heading level={4} mono subtitle="Répartition du temps">
              TEMPS · {VIEW_LABELS[view]}
            </Heading>
          </Touch>

          {loading ? (
            <View
              style={{
                height: 220,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text
                style={{
                  fontFamily: FontMono,
                  fontSize: Fs.lg,
                  color: theme.mute,
                  letterSpacing: Ls.lg_02,
                  textTransform: 'uppercase',
                }}
              >
                CHARGEMENT...
              </Text>
            </View>
          ) : (
            <>
              {view === 'jour' && period.days[0] && (
                <ClockPie slots={daySlots} date={period.days[0]} />
              )}

              {(view === 'semaine' || view === 'mois') && (
                <StackedBars
                  days={period.days}
                  dayLayersList={dayLayersList}
                  activeBar={activeBar}
                  onBarPress={handleBarPress}
                  view={view}
                />
              )}

              {view === 'annee' && (
                <StackedArea
                  days={period.days}
                  dayLayersList={dayLayersList}
                />
              )}

              <Legend
                dayLayersList={dayLayersList}
                activeBar={activeBar}
                view={view}
              />
            </>
          )}
        </Card>
      </View>
    </View>
  );
}
