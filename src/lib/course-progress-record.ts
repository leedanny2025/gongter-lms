import type { TestRecord } from './types';

export type CourseProgressRecord = TestRecord & {
  kind: 'course-progress';
  courseId: string;
  time: number;
};

export const isCourseProgressRecord = (record: TestRecord): record is CourseProgressRecord =>
  record.kind === 'course-progress' && typeof record.courseId === 'string' && typeof record.time === 'number';

export const isBookProgressSubmission = (record: { subject?: string }) => record.subject === '책 진도';

export const volumeForTime = (time: number): 1 | 2 | 3 => time <= 12 ? 1 : time <= 24 ? 2 : 3;

export function parseScore(value: string): number | null | undefined {
  if (!value.trim()) return null;
  const score = Number(value);
  return Number.isInteger(score) && score >= 0 && score <= 100 ? score : undefined;
}

export function validProgress(courseId: string, time: number): boolean {
  return /^(GK|GR)\d{3}$/.test(courseId) && Number.isInteger(time) && time >= 1 && time <= 35;
}
