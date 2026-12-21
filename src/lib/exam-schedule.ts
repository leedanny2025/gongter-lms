import type { HolidayDecision } from './course-progress';
import { isBookProgressSubmission } from './course-progress-record';
import { koreanHoliday } from './korean-holidays';

export const VOLUME_ENDS = [
  { volume: 1 as const, end: 12 },
  { volume: 2 as const, end: 24 },
  { volume: 3 as const, end: 35 },
];

export type VolumeExam = {
  volume: 1 | 2 | 3;
  end: number;
  status: 'scheduled' | 'past' | 'unknown';
  date: string | null;
  classDaysUntilExam: number;
};

function addDay(date: string, count = 1) {
  const next = new Date(`${date}T12:00:00`);
  next.setDate(next.getDate() + count);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
}

export function isStudyDay(date: string, weekdays: number[], holidayDecisions: Record<string, HolidayDecision>, absenceDates: ReadonlySet<string>) {
  if (absenceDates.has(date)) return false;
  const decision = holidayDecisions[date];
  if (decision?.kind === 'closed' || decision?.kind === 'makeup') return false;
  if (koreanHoliday(date) && decision?.kind !== 'class') return false;
  const weekday = new Date(`${date}T12:00:00`).getDay();
  if (weekdays.includes(weekday)) return true;
  return Object.values(holidayDecisions).some(item => item.kind === 'makeup' && item.makeupDate === date);
}

export function upcomingStudyDays(afterDate: string, count: number, weekdays: number[], holidayDecisions: Record<string, HolidayDecision>, absenceDates: ReadonlySet<string>, horizon = 540) {
  const days: string[] = [];
  if (!weekdays.length || count < 1) return days;
  let cursor = afterDate;
  for (let step = 0; step < horizon && days.length < count; step++) {
    cursor = addDay(cursor);
    if (isStudyDay(cursor, weekdays, holidayDecisions, absenceDates)) days.push(cursor);
  }
  return days;
}

// One TIME per upcoming class day. The exam is the class day after the lesson
// that reaches the volume's last TIME. A student already past that TIME has no date.
// Approved book TIME on the same course can hold the position back via progressPosition.
export function estimateVolumeExams(input: {
  today: string;
  currentTime: number | null;
  weekdays: number[];
  holidayDecisions?: Record<string, HolidayDecision>;
  absenceDates?: string[];
}): VolumeExam[] {
  const holidayDecisions = input.holidayDecisions ?? {};
  const absenceDates = new Set(input.absenceDates ?? []);
  return VOLUME_ENDS.map(stop => {
    if (input.currentTime === null || !Number.isInteger(input.currentTime)) {
      return { volume: stop.volume, end: stop.end, status: 'unknown' as const, date: null, classDaysUntilExam: 0 };
    }
    if (input.currentTime > stop.end) {
      return { volume: stop.volume, end: stop.end, status: 'past' as const, date: null, classDaysUntilExam: 0 };
    }
    const classDaysUntilExam = stop.end - input.currentTime;
    const days = upcomingStudyDays(input.today, classDaysUntilExam + 1, input.weekdays, holidayDecisions, absenceDates);
    const date = days[classDaysUntilExam] ?? null;
    return { volume: stop.volume, end: stop.end, status: date ? 'scheduled' as const : 'unknown' as const, date, classDaysUntilExam };
  });
}

export function progressPosition(computerTime: number | null, bookTime: number | null, sameCourse: boolean) {
  if (computerTime === null) return bookTime;
  if (!sameCourse || bookTime === null) return computerTime;
  return Math.min(computerTime, bookTime);
}

export type ExamSourceRecord = {
  studentId: string;
  status?: string;
  subject?: string;
  time: number;
  courseId: string;
  bookCourseId?: string | null;
  bookTime?: number | null;
  date: string;
  submittedAt?: string;
  confirmedAt?: string;
};

// Latest confirmed computer TIME, held back by an approved book TIME on the same course.
// Pending and rejected submissions do not move the exam date.
export function confirmedProgressTime(records: ExamSourceRecord[], studentId: string) {
  const confirmed = records
    .filter(record => record.studentId === studentId && record.status === 'confirmed')
    .sort((a, b) => b.date.localeCompare(a.date) || (b.confirmedAt ?? b.submittedAt ?? '').localeCompare(a.confirmedAt ?? a.submittedAt ?? ''));
  const computer = confirmed.find(record => !isBookProgressSubmission(record)) ?? null;
  const book = confirmed.find(record => record.bookTime != null) ?? null;
  const sameCourse = !computer || !book || (book.bookCourseId || book.courseId) === computer.courseId;
  return progressPosition(computer?.time ?? null, book?.bookTime ?? null, sameCourse);
}

export function examsForStudent(input: {
  today: string;
  records: ExamSourceRecord[];
  studentId: string;
  weekdays: number[];
  holidayDecisions?: Record<string, HolidayDecision>;
  absenceDates?: string[];
}) {
  return estimateVolumeExams({
    today: input.today,
    currentTime: confirmedProgressTime(input.records, input.studentId),
    weekdays: input.weekdays,
    holidayDecisions: input.holidayDecisions,
    absenceDates: input.absenceDates,
  });
}

export function examLabel(exam: VolumeExam) {
  if (exam.status === 'past') return `Vol ${exam.volume} 시험 지남`;
  if (!exam.date) return `Vol ${exam.volume} 시험 미정`;
  return `Vol ${exam.volume} 시험 ${exam.date.slice(5, 7)}/${exam.date.slice(8, 10)}`;
}
