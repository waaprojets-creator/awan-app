import { useEffect, useRef } from 'react';
import { eventBus } from '@/data/events/bus';
import { toDateString } from '@/utils/date';
import { perfMonitor } from '@/utils/perfMonitor';
import { PerfService } from '@/services/perfService';
import { WeeklyTimeService } from '@/services/weeklyTimeService';
import { TaskNotificationService } from '@/services/taskNotificationService';
import { isoWeekStart } from '@/modules/time/timeFrame';

/**
 * Detects midnight crossings while the app is open and emits `day.ended`
 * for the previous day. Polls once per minute — negligible battery impact.
 * Bilan temporel (J2) : abonne l'invalidation des bilans hebdomadaires pour
 * toute la vie de l'app, et clôt la semaine (week.summarized) au passage
 * du dimanche au lundi.
 */
export function useDayBoundary(): void {
  const lastDate = useRef(toDateString(new Date()));

  useEffect(() => WeeklyTimeService.subscribe(), []);
  useEffect(() => TaskNotificationService.register(), []);

  useEffect(() => {
    const id = setInterval(() => {
      const today = toDateString(new Date());
      if (today !== lastDate.current) {
        const yesterday = lastDate.current;
        eventBus.emit('day.ended', { date: yesterday });
        perfMonitor.buildSnapshot(yesterday)
          .then(snap => PerfService.saveSnapshot(snap))
          .catch(() => { /* silent — perf data non-critique */ });
        if (isoWeekStart(today) !== isoWeekStart(yesterday)) {
          WeeklyTimeService.summarize(yesterday)
            .catch((err) => console.error('[useDayBoundary] week summary failed:', err));
        }
        lastDate.current = today;
      }
    }, 60_000);
    return () => clearInterval(id);
  }, []);
}
