import { useCallback, useEffect, useRef, useState } from 'react';
import { eventBus } from '@/data/events/bus';
import { periodRange, isoWeekStart, type Granularity, type TimeFrame } from '@/modules/time/timeFrame';
import { WeeklyTimeService, summaryToFrame } from '@/services/weeklyTimeService';

export interface WeeklyTimeState {
  frame: TimeFrame | null;
  /** 4 semaines glissantes finissant par celle de l'ancre (vue semaine). */
  weeks: TimeFrame[];
  loading: boolean;
  /** Recalcul sur demande (émet `week.summarized`). */
  recompute: () => Promise<void>;
}

/**
 * Budget temporel (J2). Semaine : bilans persistés en SQLite, lus tels quels ;
 * jour / mois / année : calculés à la demande. Rechargé quand un bilan est
 * recalculé ou qu'une tâche change, jamais à chaque rendu.
 */
export function useWeeklyTimeStore(granularity: Granularity, anchor: string): WeeklyTimeState {
  const [frame, setFrame] = useState<TimeFrame | null>(null);
  const [weeks, setWeeks] = useState<TimeFrame[]>([]);
  const [loading, setLoading] = useState(true);
  const [rev, setRev] = useState(0);

  // Un seul chargement à la fois : les bumps reçus pendant un chargement sont
  // regroupés en un rechargement unique à la fin (évite les lectures SQLite
  // concurrentes en rafale observées sur émulateur).
  const busy = useRef(false);
  const pendingBump = useRef(false);

  useEffect(() => {
    let active = true;
    busy.current = true;
    setLoading(true);
    (async () => {
      if (granularity === 'week') {
        const list = (await WeeklyTimeService.getWeeks(anchor, 4)).map(summaryToFrame);
        if (!active) return;
        setWeeks(list);
        setFrame(list[list.length - 1] ?? null);
      } else {
        const { from, to } = periodRange(granularity, anchor);
        const f = await WeeklyTimeService.period(from, to);
        if (!active) return;
        setWeeks([]);
        setFrame(f);
      }
    })()
      .catch((err) => console.error('[useWeeklyTimeStore] load failed:', err))
      .finally(() => {
        busy.current = false;
        if (active) setLoading(false);
        if (pendingBump.current) { pendingBump.current = false; setRev((n) => n + 1); }
      });
    return () => { active = false; };
  }, [granularity, anchor, rev]);

  useEffect(() => {
    const bump = () => {
      if (busy.current) pendingBump.current = true;
      else setRev((n) => n + 1);
    };
    // Pas `task.modified` : le bilan doit d'abord être effacé (week.invalidated).
    const offs = [eventBus.on('week.summarized', bump), eventBus.on('week.invalidated', bump)];
    return () => { for (const off of offs) off(); };
  }, []);

  const recompute = useCallback(async () => {
    await WeeklyTimeService.summarize(isoWeekStart(anchor));
  }, [anchor]);

  return { frame, weeks, loading, recompute };
}
