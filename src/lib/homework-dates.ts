import type { DayHomework } from './types';
import { DAY_ORDER, getWeekDateRange, koreanDateStr, localDateStr } from './utils';

export function homeworkReceivedDate(homework: DayHomework): string {
  if (homework.receivedDate) return homework.receivedDate;
  const { start } = getWeekDateRange(homework.week);
  const received = new Date(start);
  received.setDate(start.getDate() + Math.max(0, DAY_ORDER.indexOf(homework.day)));
  return localDateStr(received);
}

export function homeworkSubmissionLabel(homework: DayHomework, today = koreanDateStr()): string {
  const dueDate = homework.expectedSubmitDate;
  if (['confirmed', 'approved'].includes(homework.status) &&
      (homework.completionPreviousStatus ? homework.completionPreviousStatus !== 'submitted' : !homework.note)) {
    return '관리자 완료';
  }
  if (['submitted', 'confirmed', 'approved'].includes(homework.status)) {
    const completedDate = homework.completedAt ? koreanDateStr(new Date(homework.completedAt)) : null;
    return completedDate && dueDate && completedDate > dueDate ? '늦게 제출' : '제출함';
  }
  return dueDate && dueDate < today ? '기한 지남 · 미제출' : '미제출';
}

export function cancelHomeworkCompletion(homework: DayHomework): DayHomework {
  const previousStatus = homework.completionPreviousStatus || (homework.note ? 'submitted' : 'agreed');
  return {
    ...homework,
    status: previousStatus,
    approvedAt: undefined,
    completedAt: previousStatus === 'submitted' ? homework.completedAt : undefined,
    completionPreviousStatus: undefined,
  };
}
