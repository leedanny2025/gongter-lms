import type { TestRecord } from './types';

export type CourseProgressRecord = TestRecord & {
  kind: 'course-progress';
  courseId: string;
  time: number;
};

export const isCourseProgressRecord = (record: TestRecord): record is CourseProgressRecord =>
  record.kind === 'course-progress' && typeof record.courseId === 'string' && typeof record.time === 'number';

export const isBookProgressSubmission = (record: { subject?: string }) => record.subject === '책 진도';

export type ProgressCaptionSource = {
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

function byRecency(a: ProgressCaptionSource, b: ProgressCaptionSource) {
  return b.date.localeCompare(a.date) || (b.confirmedAt ?? b.submittedAt ?? '').localeCompare(a.confirmedAt ?? a.submittedAt ?? '');
}

// The same sentence on the admin grid and the student page.
// A pending book submission is marked even when an older confirmed book exists.
export function studentProgressText(records: ProgressCaptionSource[], studentId: string) {
  const mine = records.filter(record => record.studentId === studentId);
  const confirmed = mine.filter(record => record.status === 'confirmed').sort(byRecency);
  const computer = confirmed.find(record => !isBookProgressSubmission(record)) ?? null;
  const book = confirmed.find(record => record.bookTime != null) ?? null;
  const pending = mine.some(record => record.status === 'pending' && (isBookProgressSubmission(record) || record.bookTime != null));
  const computerText = computer ? `컴퓨터 TIME ${computer.time}` : '컴퓨터 기록 없음';
  const bookCourse = book ? (book.bookCourseId || book.courseId) : null;
  const bookText = book?.bookTime != null
    ? `교재 ${bookCourse} TIME ${book.bookTime}${pending ? ' · 승인 대기' : ''}`
    : pending ? '교재 승인 대기' : '교재 기록 없음';
  return {
    label: `${computerText} · ${bookText}`,
    computerTime: computer?.time ?? null,
    bookTime: book?.bookTime ?? null,
    bookCourseId: bookCourse,
    bookDate: book?.date ?? '',
    pending,
  };
}

export const volumeForTime = (time: number): 1 | 2 | 3 => time <= 12 ? 1 : time <= 24 ? 2 : 3;

export function parseScore(value: string): number | null | undefined {
  if (!value.trim()) return null;
  const score = Number(value);
  return Number.isInteger(score) && score >= 0 && score <= 100 ? score : undefined;
}

export function validProgress(courseId: string, time: number): boolean {
  return /^(GK|GR)\d{3}$/.test(courseId) && Number.isInteger(time) && time >= 1 && time <= 35;
}
