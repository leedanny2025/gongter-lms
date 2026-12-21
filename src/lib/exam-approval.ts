import type { TestRecord } from './types';

export type ExamApprovalSkipReason = 'missing-score';

export interface ExamApprovalPlan {
  pending: TestRecord[];
  approvable: TestRecord[];
  skipped: { record: TestRecord; reason: ExamApprovalSkipReason }[];
}

export function canApproveExam(record: TestRecord): boolean {
  return record.status === 'pending' && record.score !== null && Number.isFinite(record.score);
}

export function planBulkExamApproval(
  records: TestRecord[],
  options?: {
    week?: string;
    weekDates?: string[];
    studentIds?: Iterable<string>;
  },
): ExamApprovalPlan {
  const studentIds = options?.studentIds ? new Set(options.studentIds) : null;
  const pending = records.filter(record => {
    if (record.status !== 'pending') return false;
    if (studentIds && !studentIds.has(record.studentId)) return false;
    if (options?.week || options?.weekDates) {
      const inWeek = options.week ? record.week === options.week : false;
      const inDates = options.weekDates ? options.weekDates.includes(record.date) : false;
      if (!inWeek && !inDates) return false;
    }
    return true;
  });
  const approvable = pending.filter(canApproveExam);
  const skipped = pending
    .filter(record => !canApproveExam(record))
    .map(record => ({ record, reason: 'missing-score' as const }));
  return { pending, approvable, skipped };
}

export function pruneSelectedExamIds(
  selectedIds: Iterable<string>,
  eligibleIds: Iterable<string>,
): string[] {
  const eligible = new Set(eligibleIds);
  return [...selectedIds].filter(id => eligible.has(id));
}

export function toggleSelectAllExamIds(
  selectedIds: Iterable<string>,
  eligibleIds: Iterable<string>,
): string[] {
  const eligible = [...eligibleIds];
  if (eligible.length === 0) return [];
  const selected = new Set(selectedIds);
  const allSelected = eligible.every(id => selected.has(id));
  return allSelected ? [] : eligible;
}

export function planSelectedExamApproval(
  records: TestRecord[],
  selectedIds: Iterable<string>,
  options?: {
    week?: string;
    weekDates?: string[];
    studentIds?: Iterable<string>;
  },
): ExamApprovalPlan {
  const selected = new Set(selectedIds);
  const weekPlan = planBulkExamApproval(records, options);
  const pending = weekPlan.pending.filter(record => selected.has(record.id));
  const approvable = pending.filter(canApproveExam);
  const skipped = pending
    .filter(record => !canApproveExam(record))
    .map(record => ({ record, reason: 'missing-score' as const }));
  return { pending, approvable, skipped };
}

export function applyExamApprovals(
  records: TestRecord[],
  ids: Iterable<string>,
  confirmedAt: string,
): TestRecord[] {
  const idSet = new Set(ids);
  return records.map(record => {
    if (!idSet.has(record.id) || !canApproveExam(record)) return record;
    return { ...record, status: 'confirmed' as const, confirmedAt };
  });
}

export function summarizeBulkExamApproval(plan: ExamApprovalPlan, approvedCount = plan.approvable.length): string {
  if (plan.pending.length === 0) return '승인할 대기 시험이 없습니다.';
  if (approvedCount === 0 && plan.skipped.length > 0) {
    return `승인된 시험이 없습니다. 점수가 없는 대기 시험 ${plan.skipped.length}건은 건너뛰었습니다.`;
  }
  if (plan.skipped.length > 0) {
    return `${approvedCount}건의 시험을 승인했습니다. 점수가 없는 ${plan.skipped.length}건은 건너뛰었습니다.`;
  }
  return `${approvedCount}건의 시험을 승인했습니다.`;
}

export function summarizeSelectedExamApproval(plan: ExamApprovalPlan, approvedCount = plan.approvable.length): string {
  if (plan.pending.length === 0) return '선택된 승인 가능 시험이 없습니다.';
  if (approvedCount === 0 && plan.skipped.length > 0) {
    return `승인된 시험이 없습니다. 점수가 없는 선택 시험 ${plan.skipped.length}건은 건너뛰었습니다.`;
  }
  if (plan.skipped.length > 0) {
    return `${approvedCount}건의 시험을 승인했습니다. 점수가 없는 ${plan.skipped.length}건은 건너뛰었습니다.`;
  }
  return `${approvedCount}건의 시험을 승인했습니다.`;
}
