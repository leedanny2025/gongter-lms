'use client';

import { getWeekKey, koreanDateStr } from '@/lib/utils';
import { validWorklogDate, worklogScopeRange, type WorklogInput, type WorklogScope } from '@/lib/director-worklog';
import MonthWeekPicker from '@/components/MonthWeekPicker';

export const scopeName = (scope: WorklogScope) => scope === 'weekly' ? '주간' : scope === 'monthly' ? '월간' : '일간';
export function periodForDate(scope: WorklogScope, date: string) {
  const anchor = validWorklogDate(date) ? date : koreanDateStr();
  return scope === 'weekly' ? getWeekKey(new Date(`${anchor}T12:00:00+09:00`)) : scope === 'monthly' ? anchor.slice(0, 7) : anchor;
}
export function safePeriodRange(scope: WorklogScope, period: string) {
  try { return worklogScopeRange(scope, period); } catch { return null; }
}

export function NotePeriodFields({ value, onChange }: { value: WorklogInput; onChange: (input: WorklogInput) => void }) {
  const scope = value.scope || 'daily';
  const period = value.period ?? value.date;
  const range = safePeriodRange(scope, period);
  function update(nextScope: WorklogScope, nextPeriod: string) {
    onChange({ ...value, scope: nextScope, period: nextPeriod, date: safePeriodRange(nextScope, nextPeriod)?.start || value.date });
  }
  return <>
    <label>적용 단위<select value={scope} onChange={event => { const nextScope = event.target.value as WorklogScope; update(nextScope, periodForDate(nextScope, value.date)); }}><option value="daily">일간 · 하루</option><option value="weekly">주간 · 한 주</option><option value="monthly">월간 · 한 달</option></select></label>
    {scope === 'weekly' ? <div><MonthWeekPicker required label="적용 주차" monthLabel="적용 월" value={period} onChange={next => update(scope, next)} />{range && <small>{range.start} ~ {range.end} · 토요일~금요일</small>}</div> : <label>적용 {scope === 'monthly' ? '월' : '날짜'}<input required type={scope === 'monthly' ? 'month' : 'date'} value={period} onChange={event => update(scope, event.target.value)} />{range && scope !== 'daily' && <small>{range.start} ~ {range.end}</small>}</label>}
  </>;
}
