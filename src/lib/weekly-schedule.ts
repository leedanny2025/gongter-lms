import type { HolidayDecision, PlanDay } from './course-progress';
import type { VolumeExam } from './exam-schedule';
import { koreanHoliday } from './korean-holidays';

const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

function addDay(date: string, count = 1) {
  const next = new Date(`${date}T12:00:00`);
  next.setDate(next.getDate() + count);
  const year = next.getFullYear();
  const month = String(next.getMonth() + 1).padStart(2, '0');
  const day = String(next.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function mondayOf(date: string) {
  const next = new Date(`${date}T12:00:00`);
  next.setDate(next.getDate() - ((next.getDay() + 6) % 7));
  const year = next.getFullYear();
  const month = String(next.getMonth() + 1).padStart(2, '0');
  const day = String(next.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftWeek(monday: string, delta: number) {
  return addDay(monday, delta * 7);
}

export function weekDates(monday: string) {
  return Array.from({ length: 7 }, (_, index) => addDay(monday, index));
}

export function formatWeekRange(monday: string) {
  const sunday = addDay(monday, 6);
  const start = `${monday.slice(0, 4)}년 ${Number(monday.slice(5, 7))}월 ${Number(monday.slice(8))}일`;
  const end = monday.slice(0, 4) === sunday.slice(0, 4)
    ? `${Number(sunday.slice(5, 7))}월 ${Number(sunday.slice(8))}일`
    : `${sunday.slice(0, 4)}년 ${Number(sunday.slice(5, 7))}월 ${Number(sunday.slice(8))}일`;
  return `${start} – ${end}`;
}

export type WeekStudent = {
  id: string;
  name: string;
  group: string;
  weekdays: number[];
  timeline: PlanDay[];
  planCourseId: string | null;
  actuals: { date: string; courseId: string; time: number }[];
  absenceDates: string[];
  exams: VolumeExam[];
  progressLabel: string;
};

export type WeekClassStudent = {
  id: string;
  name: string;
  group: string;
  state: 'absence' | 'holiday' | 'record' | 'planned' | 'exam' | 'class';
  courseId: string | null;
  time: number | null;
  note: string;
  exams: string[];
  progressLabel: string;
};

export type WeekClassDay = {
  date: string;
  weekday: string;
  holidayName: string | null;
  cancelled: boolean;
  makeup: boolean;
  today: boolean;
  students: WeekClassStudent[];
};

function makeupSource(date: string, holidayDecisions: Record<string, HolidayDecision>) {
  return Object.entries(holidayDecisions).find(([, decision]) => decision.kind === 'makeup' && decision.makeupDate === date)?.[0] ?? null;
}

function dayClosed(date: string, holidayDecisions: Record<string, HolidayDecision>) {
  const decision = holidayDecisions[date];
  const holidayName = koreanHoliday(date);
  const cancelled = decision?.kind === 'closed' || decision?.kind === 'makeup' || Boolean(holidayName && decision?.kind !== 'class');
  return { holidayName, cancelled };
}

// One card per class day in the Monday–Sunday week. A day stays visible when it
// is a holiday or a planned absence, so the teacher can see why that lesson moved.
export function weekClassDays(monday: string, today: string, rows: WeekStudent[], holidayDecisions: Record<string, HolidayDecision>): WeekClassDay[] {
  return weekDates(monday).flatMap(date => {
    const weekday = new Date(`${date}T12:00:00`).getDay();
    const { holidayName, cancelled } = dayClosed(date, holidayDecisions);
    const makeupFrom = makeupSource(date, holidayDecisions);
    const students = rows.flatMap(row => {
      const absence = row.absenceDates.includes(date);
      const ownWeekday = row.weekdays.includes(weekday);
      const attendsMakeup = Boolean(makeupFrom && row.weekdays.includes(new Date(`${makeupFrom}T12:00:00`).getDay()));
      const record = row.actuals.find(item => item.date === date) ?? null;
      const planned = row.timeline.find(item => item.date === date && (item.kind === 'lesson' || item.kind === 'test')) ?? null;
      const exams = row.exams.filter(exam => exam.date === date).map(exam => `Vol ${exam.volume} 시험`);
      if (!absence && !ownWeekday && !attendsMakeup && !record && exams.length === 0) return [];
      const onHoliday = ownWeekday && cancelled && !attendsMakeup;
      const state: WeekClassStudent['state'] = absence ? 'absence' : onHoliday ? 'holiday' : record ? 'record' : planned ? 'planned' : exams.length ? 'exam' : 'class';
      const courseId = record?.courseId ?? (planned && row.planCourseId ? row.planCourseId : null);
      const time = record?.time ?? planned?.time ?? null;
      const note = absence
        ? '예정 결석'
        : onHoliday
          ? `${holidayName ?? '학원 휴강'} · 휴강`
          : record
            ? `${record.courseId} · TIME ${record.time}`
            : planned && time !== null
              ? `예정 ${courseId ? `${courseId} · ` : ''}TIME ${time}`
              : attendsMakeup
                ? '보충 수업'
                : '수업';
      return [{ id: row.id, name: row.name, group: row.group, state, courseId, time, note, exams, progressLabel: row.progressLabel }];
    }).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    if (!students.length) return [];
    return [{
      date,
      weekday: WEEKDAY_LABELS[weekday],
      holidayName,
      cancelled: cancelled && !makeupFrom,
      makeup: Boolean(makeupFrom),
      today: date === today,
      students,
    }];
  });
}
