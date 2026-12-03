'use client';

import { useCallback, useEffect, useState } from 'react';
import { emptyProgress, type HolidayDecision, type ProgressData } from './course-progress';
import { fbGet, fbSet } from './firebase';
import type { PlannedAbsence } from './types';

const ABSENCE_KEY = 'gongter-lms-absences-v1';

function asAbsences(value: unknown): PlannedAbsence[] {
  if (!value || typeof value !== 'object') return [];
  return Object.values(value as Record<string, PlannedAbsence>).filter(item => item && typeof item.date === 'string' && typeof item.studentId === 'string');
}

function readLocalAbsences(): PlannedAbsence[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(ABSENCE_KEY) || '[]') as PlannedAbsence[];
    return Array.isArray(parsed) ? parsed.filter(item => item?.date && item.studentId) : [];
  } catch { return []; }
}

function writeLocalAbsences(absences: PlannedAbsence[]) {
  localStorage.setItem(ABSENCE_KEY, JSON.stringify(absences));
}

// Holidays, plans and planned absences are shared through the existing database route.
// A missing remote value falls back to the browser copy in gongter-lms-progress-v1.
export function useSharedCalendar() {
  const [absences, setAbsences] = useState<PlannedAbsence[]>([]);
  const [holidays, setHolidays] = useState<Record<string, HolidayDecision> | null>(null);
  const [plans, setPlans] = useState<ProgressData | null>(null);

  useEffect(() => {
    let cancel = false;
    const within = <T,>(promise: Promise<T>) => Promise.race([
      promise.catch(() => null),
      new Promise<null>(resolve => setTimeout(() => resolve(null), 4000)),
    ]);
    Promise.all([
      within(fbGet('lms/absences')),
      within(fbGet('lms/holidays/shared')),
      within(fbGet('lms/plans/shared')),
    ]).then(([absenceNode, holidayNode, planNode]) => {
      if (cancel) return;
      const remoteAbsences = asAbsences(absenceNode);
      setAbsences(remoteAbsences.length ? remoteAbsences : readLocalAbsences());
      const remoteHolidays = holidayNode && typeof holidayNode === 'object' && !Array.isArray(holidayNode) ? holidayNode as Record<string, HolidayDecision> : {};
      let localHolidays: Record<string, HolidayDecision> = {};
      try {
        const saved = JSON.parse(localStorage.getItem('gongter-lms-progress-v1') || 'null') as { holidayDecisions?: Record<string, HolidayDecision> } | null;
        localHolidays = saved?.holidayDecisions ?? {};
      } catch { localHolidays = {}; }
      setHolidays(Object.keys(remoteHolidays).length ? remoteHolidays : localHolidays);
      const plan = planNode as Partial<ProgressData> | null;
      let localPlans: ProgressData | null = null;
      try {
        const saved = JSON.parse(localStorage.getItem('gongter-lms-progress-v1') || 'null') as Partial<ProgressData> | null;
        localPlans = saved && Array.isArray(saved.weekdays) ? { ...emptyProgress(), ...saved } : null;
      } catch { localPlans = null; }
      setPlans(plan && Array.isArray(plan.weekdays) ? { ...emptyProgress(), ...plan } : localPlans);
    });
    return () => { cancel = true; };
  }, []);

  const savePlans = useCallback((next: ProgressData) => {
    setPlans(next);
    setHolidays(next.holidayDecisions);
    void fbSet('lms/plans/shared', next);
    void fbSet('lms/holidays/shared', next.holidayDecisions);
  }, []);

  const addAbsence = useCallback((absence: PlannedAbsence) => {
    setAbsences(current => {
      const next = [...current, absence];
      writeLocalAbsences(next);
      return next;
    });
    void fbSet(`lms/absences/${absence.id}`, absence);
  }, []);

  const updateAbsence = useCallback((absence: PlannedAbsence) => {
    setAbsences(current => {
      const next = current.map(item => item.id === absence.id ? absence : item);
      writeLocalAbsences(next);
      return next;
    });
    void fbSet(`lms/absences/${absence.id}`, absence);
  }, []);

  return { absences, holidays, plans, savePlans, addAbsence, updateAbsence };
}
