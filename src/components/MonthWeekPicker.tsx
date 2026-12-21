'use client';

import { useState } from 'react';
import { reportMonthWeek, reportWeeksInMonth } from '@/lib/director-report-weeks';
import styles from './month-week-picker.module.css';

type Props = { value: string; onChange: (week: string) => void; label: string; monthLabel?: string; required?: boolean };

export default function MonthWeekPicker({ value, onChange, label, monthLabel = '대상 월', required = false }: Props) {
  let selected: ReturnType<typeof reportMonthWeek> | null = null;
  try { selected = reportMonthWeek(value); } catch { /* An empty field stays empty until a month is selected. */ }
  const [clearedMonth, setClearedMonth] = useState('');
  const month = selected?.month ?? clearedMonth;
  const options = /^20\d{2}-(0[1-9]|1[0-2])$/.test(month) ? reportWeeksInMonth(month) : [];

  function changeMonth(next: string) {
    setClearedMonth(next);
    const weeks = /^20\d{2}-(0[1-9]|1[0-2])$/.test(next) ? reportWeeksInMonth(next) : [];
    onChange(weeks[Math.min((selected?.number || 1) - 1, weeks.length - 1)]?.week || '');
  }

  return <div className={styles.picker}>
    <label>{monthLabel}<input type="month" min="2000-01" max="2099-12" required={required} value={month} onChange={event => changeMonth(event.target.value)} /></label>
    <label>{label}<select required={required} value={value} disabled={!options.length} onChange={event => onChange(event.target.value)}>{!selected && <option value="">월을 먼저 선택해 주세요</option>}{options.map(item => <option key={item.week} value={item.week}>{item.label}</option>)}</select></label>
  </div>;
}
