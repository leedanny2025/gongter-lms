import { getCalendarWeeks, volumeFor, type HolidayDecision, type PlanDay } from './course-progress';
import { hasKoreanHolidayYear, koreanHoliday } from './korean-holidays';

export type GridBucket = 'on' | 'ahead' | 'behind' | 'none';
export type HeatTone = 'h2' | 'h1' | 'h0' | 'hn' | 'ghost' | 'empty' | 'holiday' | 'off';

export type GridColumn = {
  date: string;
  weekday: string;
  holidayName: string | null;
  cancelled: boolean;
  makeup: boolean;
  inMonth: boolean;
};

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

function addDay(date: string, count = 1) {
  const next = new Date(`${date}T12:00:00`);
  next.setDate(next.getDate() + count);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
}

export function shiftMonth(month: string, delta: number) {
  const [year, monthNumber] = month.split('-').map(Number);
  const next = new Date(year, monthNumber - 1 + delta, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthDay(date: string) {
  return `${date.slice(5, 7)}/${date.slice(8, 10)}`;
}

export function formatMonthTitle(month: string) {
  return `${month.slice(0, 4)}년 ${Number(month.slice(5))}월`;
}

// Study columns run from the Monday of the week containing the 1st through the
// first week of the next month, so a month that opens mid-week still shows that
// week's earlier class day. Cancelled holidays stay visible but are not lessons.
export function monthGridColumns(
  month: string,
  weekdays: number[],
  holidayDecisions: Record<string, HolidayDecision>,
  extraDates: string[],
  makeupDates: string[],
  today: string,
) {
  const weeks = getCalendarWeeks(month, true);
  const empty = { columns: [] as GridColumn[], referenceDate: '', pastLessons: 0, remainingLessons: 0 };
  if (!weeks.length) return empty;
  const start = weeks[0].start;
  const end = weeks[weeks.length - 1].end;
  const extras = new Set(extraDates.filter(date => date >= start && date <= end));
  const makeups = new Set(makeupDates);
  const columns: GridColumn[] = [];
  for (let date = start; date <= end; date = addDay(date)) {
    const day = new Date(`${date}T12:00:00`).getDay();
    if (!weekdays.includes(day) && !extras.has(date)) continue;
    const holidayName = koreanHoliday(date);
    columns.push({
      date,
      weekday: WEEKDAYS[day],
      holidayName,
      cancelled: holidayDecisions[date]?.kind === 'closed' || Boolean(holidayName && holidayDecisions[date]?.kind !== 'class'),
      makeup: makeups.has(date),
      inMonth: date.startsWith(month),
    });
  }
  const lessons = columns.filter(column => !column.cancelled).map(column => column.date);
  const monthKey = today.slice(0, 7);
  const referenceDate = month < monthKey
    ? lessons.at(-1) ?? ''
    : month === monthKey
      ? [...lessons].reverse().find(date => date <= today) ?? ''
      : '';
  const pastLessons = referenceDate ? lessons.filter(date => date <= referenceDate).length : 0;
  const remainingLessons = lessons.filter(date => referenceDate ? date > referenceDate : true).length;
  return { columns, referenceDate, pastLessons, remainingLessons };
}

// Class days inside one Monday–Sunday week. Holidays stay in the table as cancelled columns.
export function weekGridColumns(
  monday: string,
  weekdays: number[],
  holidayDecisions: Record<string, HolidayDecision>,
  extraDates: string[],
  makeupDates: string[],
  today: string,
) {
  const end = addDay(monday, 6);
  const extras = new Set(extraDates.filter(date => date >= monday && date <= end));
  const makeups = new Set(makeupDates);
  const columns: GridColumn[] = [];
  for (let date = monday; date <= end; date = addDay(date)) {
    const day = new Date(`${date}T12:00:00`).getDay();
    if (!weekdays.includes(day) && !extras.has(date)) continue;
    const holidayName = koreanHoliday(date);
    columns.push({
      date,
      weekday: WEEKDAYS[day],
      holidayName,
      cancelled: holidayDecisions[date]?.kind === 'closed' || Boolean(holidayName && holidayDecisions[date]?.kind !== 'class'),
      makeup: makeups.has(date),
      inMonth: true,
    });
  }
  const lessons = columns.filter(column => !column.cancelled).map(column => column.date);
  const referenceDate = today < monday
    ? ''
    : today > end
      ? lessons.at(-1) ?? ''
      : [...lessons].reverse().find(date => date <= today) ?? '';
  const pastLessons = referenceDate ? lessons.filter(date => date <= referenceDate).length : 0;
  const remainingLessons = lessons.filter(date => referenceDate ? date > referenceDate : true).length;
  return { columns, referenceDate, pastLessons, remainingLessons };
}

export function uncoveredHolidayYears(columns: GridColumn[]) {
  return [...new Set(columns.map(column => column.date.slice(0, 4)))].filter(year => !hasKoreanHolidayYear(year));
}

export function bucketFor(status: 'on-track' | 'ahead' | 'delayed' | 'review'): GridBucket {
  if (status === 'on-track') return 'on';
  if (status === 'ahead') return 'ahead';
  if (status === 'delayed') return 'behind';
  return 'none';
}

export function statusWord(status: 'on-track' | 'ahead' | 'delayed' | 'review', label: string) {
  if (status === 'on-track') return '계획대로';
  if (status === 'ahead') return '앞섬';
  if (status === 'delayed') return '지연';
  if (label === '실제 미기록' || label === '계획 미등록') return '미기록';
  return '확인';
}

export function formatDelta(difference: number) {
  return difference > 0 ? `+${difference}` : String(difference);
}

export function sessionTone(input: {
  cancelled: boolean;
  scheduled: boolean;
  future: boolean;
  actual: { courseId: string; time: number } | null;
  planned: { courseId: string; time: number } | null;
}): HeatTone {
  if (input.cancelled && !input.actual) return 'holiday';
  if (!input.scheduled && !input.actual) return 'off';
  if (input.future && !input.actual) return 'ghost';
  if (!input.actual) return 'empty';
  if (!input.planned || input.actual.courseId !== input.planned.courseId) return input.planned ? 'hn' : 'h0';
  const difference = input.actual.time - input.planned.time;
  if (difference >= 2) return 'h2';
  if (difference === 1) return 'h1';
  if (difference === 0) return 'h0';
  return 'hn';
}

export function planLine(columns: GridColumn[], timeline: PlanDay[], weekdays: number[]) {
  let last: number | null = null;
  return columns.map(column => {
    const lesson = timeline.find(item => item.date === column.date && item.kind === 'lesson');
    if (lesson) {
      last = lesson.time;
      return lesson.time;
    }
    const test = timeline.find(item => item.date === column.date && item.kind === 'test');
    if (test) return test.time;
    const day = new Date(`${column.date}T12:00:00`).getDay();
    if (column.cancelled && weekdays.includes(day) && last !== null) return last;
    return null;
  });
}

export function actualLine(columns: GridColumn[], actuals: { date: string; time: number }[]) {
  const byDate = new Map(actuals.map(actual => [actual.date, actual.time]));
  return columns.map(column => byDate.get(column.date) ?? null);
}

export function volumeMarks(series: (number | null)[]) {
  const marks: { index: number; label: string }[] = [];
  let previous: number | null = null;
  series.forEach((time, index) => {
    if (time === null) return;
    if (previous !== null && volumeFor(time) > volumeFor(previous)) marks.push({ index, label: `Vol ${volumeFor(time)}` });
    previous = time;
  });
  return marks;
}

export function timeScale(values: number[]) {
  const finite = values.filter(value => Number.isFinite(value));
  if (!finite.length) return { lo: 1, hi: 35 };
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  if (min === max) return { lo: min - 2, hi: max + 2 };
  const pad = Math.max(1, (max - min) * 0.25);
  return { lo: min - pad, hi: max + pad };
}

export function timeTop(time: number, scale: { lo: number; hi: number }) {
  const span = scale.hi - scale.lo || 1;
  const raw = (scale.hi - time) / span;
  return 14 + Math.min(1, Math.max(0, raw)) * 72;
}

export function nextVolumeAssessment(time: number | null) {
  if (time === null || time < 1) return null;
  const stops = [{ volume: 1, end: 12 }, { volume: 2, end: 24 }, { volume: 3, end: 35 }] as const;
  const stop = stops.find(item => time <= item.end);
  if (!stop) return null;
  return { title: `Vol ${stop.volume} 종료 평가`, volume: stop.volume, end: stop.end, remaining: stop.end - time };
}

export function columnX(index: number, count: number) {
  return count ? ((index + 0.5) / count) * 100 : 0;
}

export function lineSegments(series: (number | null)[], count: number, scale: { lo: number; hi: number }) {
  const segments: { x: number; y: number }[][] = [];
  let current: { x: number; y: number }[] = [];
  series.forEach((time, index) => {
    if (time === null) {
      if (current.length) segments.push(current);
      current = [];
      return;
    }
    current.push({ x: columnX(index, count), y: timeTop(time, scale) });
  });
  if (current.length) segments.push(current);
  return segments;
}

export function heatLabel(input: {
  date: string;
  holidayName: string | null;
  cancelled: boolean;
  makeup: boolean;
  tone: HeatTone;
  actualTime: number | null;
  plannedTime: number | null;
}) {
  const day = formatMonthDay(input.date);
  if (input.tone === 'holiday') return `${day} ${input.holidayName ?? '공휴일'} · 휴강`;
  if (input.tone === 'off') return input.makeup ? `${day} 다른 학생 보충` : `${day} 수업 없음`;
  if (input.tone === 'ghost') return `${day} 예정 수업${input.plannedTime ? ` · TIME ${input.plannedTime}` : ''}`;
  if (input.tone === 'empty') return `${day} 기록 없음${input.plannedTime ? ` · 예정 TIME ${input.plannedTime}` : ''}`;
  const actual = input.actualTime === null ? '' : `실제 TIME ${input.actualTime}`;
  const planned = input.plannedTime === null ? '계획 없음' : `예정 TIME ${input.plannedTime}`;
  return `${day} ${actual} · ${planned}`;
}
