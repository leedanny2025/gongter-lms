import { getLearningWeekRange, getWeekKey } from './utils';

export type ReportMonthWeek = { month: string; number: number; week: string; start: string; end: string; label: string };

// Each Saturday–Friday learning week belongs to its closing Friday's month.
// This gives every week one monthly label without splitting attendance periods.
export function reportWeeksInMonth(month: string): ReportMonthWeek[] {
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('보고 월을 확인해 주세요.');
  const [year, monthNumber] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const result: ReportMonthWeek[] = [];
  for (let day = 1; day <= lastDay; day++) {
    if (new Date(Date.UTC(year, monthNumber - 1, day)).getUTCDay() !== 5) continue;
    const end = `${month}-${String(day).padStart(2, '0')}`;
    const week = getWeekKey(new Date(`${end}T12:00:00+09:00`));
    const range = getLearningWeekRange(week);
    const number = result.length + 1;
    result.push({ month, number, week, start: range.start, end: range.end, label: `${monthNumber}월 ${number}주차` });
  }
  return result;
}

export function reportMonthWeek(week: string): ReportMonthWeek {
  if (!/^20\d{2}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(week)) throw new Error('학습 주차를 확인해 주세요.');
  const { end } = getLearningWeekRange(week);
  const selected = reportWeeksInMonth(end.slice(0, 7)).find(item => item.week === week);
  if (!selected) throw new Error('학습 주차를 확인해 주세요.');
  return selected;
}

export function reportPeriodLabel(type: 'weekly' | 'monthly', period: string) {
  if (type === 'weekly') {
    const selected = reportMonthWeek(period);
    return `${selected.month.slice(0, 4)}년 ${selected.label}`;
  }
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(period)) throw new Error('보고 월을 확인해 주세요.');
  return `${period.slice(0, 4)}년 ${Number(period.slice(5))}월`;
}

export function learningWeekLabel(week: string) {
  try { return reportMonthWeek(week).label; } catch { return '주차 미정'; }
}
