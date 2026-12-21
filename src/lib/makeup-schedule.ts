import type { Student } from './types';
import { addHoursToTime } from './makeup-hours';

const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

// Student timetables use free text such as "14:00~ 15:00" or "9:30-10:30".
// A single start time means a one-hour regular lesson.
export function regularLessonTimes(value: string) {
  const matches = [...value.matchAll(/(?<!\d)(\d{1,2})\s*:\s*(\d{2})(?!\d)/g)];
  if (matches.length < 1 || matches.length > 2 || matches.some(match => Number(match[1]) > 23 || Number(match[2]) > 59)) return null;
  const times = matches.map(match => `${match[1].padStart(2, '0')}:${match[2]}`);
  const [start] = times;
  const end = times[1] || addHoursToTime(start, 1);
  if (!end || end <= start || end === '24:00') return null;
  return { start, end };
}

export function makeupScheduleForDate(student: Student | undefined, date: string) {
  if (!student || !/^20\d{2}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T12:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return null;
  const day = days[parsed.getUTCDay()];
  const specific = regularLessonTimes(student.scheduleTimes?.[day] || '');
  if (specific) return { ...specific, source: 'day' as const };
  const common = regularLessonTimes(student.scheduleTime || '');
  if (common) return { ...common, source: 'default' as const };
  for (const key of days) {
    const fallback = regularLessonTimes(student.scheduleTimes?.[key] || '');
    if (fallback) return { ...fallback, source: 'default' as const };
  }
  return null;
}
