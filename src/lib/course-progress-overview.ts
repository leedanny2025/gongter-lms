import type { PlanDay, ProgressRow } from './course-progress';

export function progressAtRecordDate(
  plan: ProgressRow | null,
  timeline: PlanDay[],
  actual: ProgressRow | null,
  date: string,
) {
  const expected = timeline.findLast(day => day.kind === 'lesson' && day.date <= date)?.time ?? null;

  if (!plan) return { expected, status: 'review', label: '계획 미등록' } as const;
  if (!actual) return { expected, status: 'review', label: '실제 미기록' } as const;
  if (plan.courseId !== actual.courseId) return { expected, status: 'review', label: '예정과 단계 다름' } as const;
  if (expected === null) return { expected, status: 'review', label: '기준일 확인' } as const;
  if (actual.time < 1 || actual.time > 35) return { expected, status: 'review', label: 'TIME 범위 확인' } as const;

  const difference = actual.time - expected;
  if (difference < 0) return { expected, status: 'delayed', label: `${-difference} TIME 지연` } as const;
  if (difference > 0) return { expected, status: 'ahead', label: `${difference} TIME 앞섬` } as const;
  return { expected, status: 'on-track', label: '계획대로' } as const;
}

export function textbookDifference(computer: ProgressRow | null, book: { courseId: string; time: number } | null) {
  if (!computer || !book) return null;
  if (computer.courseId !== book.courseId) return '교재 단계 다름';
  if (![computer.time, book.time].every(time => Number.isInteger(time) && time >= 1 && time <= 35)) return null;
  const difference = book.time - computer.time;
  if (!difference) return null;
  return difference < 0 ? `교재 ${-difference} TIME 뒤` : `교재 ${difference} TIME 앞`;
}
