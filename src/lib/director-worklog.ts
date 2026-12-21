import { reportRange, type DirectorReport, type ReportOperations } from './director-report';
import { normalizeStudentName } from './student-name';
import { getWeekKey } from './utils';
import { learningWeekLabel } from './director-report-weeks';

export const worklogCategories = [
  { key: 'consultation', label: '상담 · 학생 지도' },
  { key: 'receipt', label: '영수증 · 지출' },
  { key: 'class', label: '수업 특이사항' },
  { key: 'student-note', label: '학생 특이사항' },
  { key: 'event', label: '행사 · 활동' },
  { key: 'issue', label: '문제점 · 조치사항' },
  { key: 'plan', label: '다음 계획' },
  { key: 'consultation-note', label: '상담 참고사항' },
  { key: 'promotion', label: '홍보 활동' },
] as const;
export type WorklogCategory = typeof worklogCategories[number]['key'];
export type WorklogScope = 'daily' | 'weekly' | 'monthly';
export type WorklogInput = {
  category: WorklogCategory; date: string; title: string; content: string;
  author: string; group: string; studentName: string; studentId?: string; amount: number | null;
  audience?: 'all-students';
  scope?: WorklogScope; period?: string;
};
export type WorklogStudent = { id: string; name: string; classGroup: string };
export type ReceiptAttachment = { digest: string; fileName: string; size: number; mime: 'image/jpeg' };
export type WorklogEntry = WorklogInput & {
  id: string; createdAt: string; updatedAt: string; revision: number; archived: boolean;
  attachment?: ReceiptAttachment;
};
export type WorklogSnapshot = Omit<WorklogEntry, 'revision' | 'archived'>;
export const categoryLabel = (category: WorklogCategory) => worklogCategories.find(item => item.key === category)?.label || category;
export const validWorklogId = (id: string) => /^w-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id);
export const MAX_RECEIPT_BYTES = 600 * 1024;

export function validWorklogDate(value: string) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function worklogScopeRange(scope: WorklogScope, period: string) {
  if (scope === 'daily' && validWorklogDate(period)) return { start: period, end: period };
  if (scope === 'weekly') {
    const range = reportRange('weekly', period);
    if (getWeekKey(new Date(`${range.start}T12:00:00+09:00`)) !== period) throw new Error('학습 주차를 확인해 주세요.');
    return { start: range.start, end: range.end };
  }
  if (scope === 'monthly') return reportRange('monthly', period);
  throw new Error('적용 날짜와 기간을 확인해 주세요.');
}

export function worklogPeriodRange(entry: Pick<WorklogInput, 'date' | 'scope' | 'period'>) {
  return entry.scope && entry.period ? worklogScopeRange(entry.scope, entry.period) : { start: entry.date, end: entry.date };
}
export function worklogOverlaps(entry: Pick<WorklogInput, 'date' | 'scope' | 'period'>, start = '', end = '') {
  const range = worklogPeriodRange(entry);
  return (!start || range.end >= start) && (!end || range.start <= end);
}
export function worklogPeriodLabel(entry: Pick<WorklogInput, 'date' | 'scope' | 'period'>) {
  const range = worklogPeriodRange(entry);
  const label = entry.scope === 'weekly' && entry.period ? learningWeekLabel(entry.period) : entry.scope === 'monthly' ? '월간' : '일간';
  return `${label} · ${range.start}${range.start !== range.end ? ` ~ ${range.end}` : ''}`;
}

export function parseWorklogInput(raw: unknown): WorklogInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('기록 내용을 확인해 주세요.');
  const value = raw as Record<string, unknown>;
  if (!worklogCategories.some(item => item.key === value.category)) throw new Error('기록 종류를 선택해 주세요.');
  const field = (key: string, max: number, required = false) => {
    const text = value[key] ?? '';
    if (typeof text !== 'string' || text.length > max || (required && !text.trim())) throw new Error('제목과 입력 길이를 확인해 주세요.');
    return text.trim();
  };
  const date = field('date', 10, true);
  if (!validWorklogDate(date)) throw new Error('기록 날짜를 확인해 주세요.');
  const amount = value.amount ?? null;
  if (amount !== null && (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < 0 || amount > 1_000_000_000)) throw new Error('금액은 0원 이상의 정수로 입력해 주세요.');
  const studentId = field('studentId', 100);
  if (studentId && !/^[a-zA-Z0-9_-]+$/.test(studentId)) throw new Error('학생을 다시 선택해 주세요.');
  const studentName = field('studentName', 60);
  const audience = value.audience === undefined ? undefined : value.audience === 'all-students' ? 'all-students' : null;
  if (audience === null || (audience && (value.category !== 'student-note' || studentId || studentName || field('group', 100)))) throw new Error('전체 학생 적용 대상을 확인해 주세요.');
  if (value.category === 'student-note' && !studentId && !audience) throw new Error('특이사항을 기록할 학생을 선택해 주세요.');
  let scope: WorklogScope | undefined, period: string | undefined;
  if (value.scope !== undefined || value.period !== undefined) {
    if (!['daily', 'weekly', 'monthly'].includes(value.scope as string)) throw new Error('적용 단위를 선택해 주세요.');
    scope = value.scope as WorklogScope;
    period = field('period', 10, true);
    worklogScopeRange(scope, period);
  }
  if (value.category === 'receipt') { scope = undefined; period = undefined; }
  return { category: value.category as WorklogCategory, date: scope && period ? worklogScopeRange(scope, period).start : date, scope, period, title: field('title', 100, true), content: field('content', 2000, value.category === 'student-note'),
    author: field('author', 40) || '관리자', group: field('group', 100), studentName, studentId, audience: audience || undefined, amount: value.category === 'receipt' ? amount as number | null : null };
}

// Legacy names are associated only when there is exactly one matching student.
export function worklogStudent(entry: Pick<WorklogInput, 'studentId' | 'studentName'>, students: WorklogStudent[]) {
  if (entry.studentId) return students.find(student => student.id === entry.studentId);
  const name = normalizeStudentName(entry.studentName);
  if (!name) return undefined;
  const matches = students.filter(student => normalizeStudentName(student.name) === name);
  return matches.length === 1 ? matches[0] : undefined;
}

export function linkWorklogStudent(input: WorklogInput, students: WorklogStudent[]): WorklogInput {
  if (input.category === 'receipt') return { ...input, studentId: '', studentName: '' };
  if (input.category === 'student-note' && input.audience === 'all-students') return { ...input, studentId: '', studentName: '', group: '' };
  const student = worklogStudent(input, students);
  if (input.studentId && !student) throw new Error('등록된 학생을 다시 선택해 주세요.');
  return student ? { ...input, studentId: student.id, studentName: student.name, group: student.classGroup || '' } : input;
}

export function worklogForStudent(entries: WorklogEntry[], studentId: string, students: WorklogStudent[]) {
  return entries.filter(entry => entry.category !== 'receipt' &&
    ((entry.category === 'student-note' && entry.audience === 'all-students') || worklogStudent(entry, students)?.id === studentId));
}

export function worklogInRange(entries: WorklogEntry[], start: string, end: string, group: string) {
  return entries.filter(entry => !entry.archived && worklogOverlaps(entry, start, end) && (!group || !entry.group || entry.group === group))
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

function condensed(entry: WorklogEntry) {
  const title = `${entry.scope && entry.scope !== 'daily' ? worklogPeriodLabel(entry) : entry.date.slice(5)} ${entry.audience === 'all-students' ? '전체 학생 공통 · ' : entry.studentName ? `${entry.studentName} · ` : ''}${entry.title}`;
  const detail = entry.category === 'receipt' ? (entry.amount === null ? '금액 미입력' : `${entry.amount.toLocaleString('ko-KR')}원`) : entry.content.replace(/\s+/g, ' ').trim();
  const line = `${title}${detail ? `: ${detail}` : ''}`;
  return line.length > 90 ? `${line.slice(0, 89)}…` : line;
}

export function withWorklog(report: DirectorReport, allEntries: WorklogEntry[]): DirectorReport {
  const entries = worklogInRange(allEntries, report.start, report.through, report.group);
  if (!entries.length) return { ...report, worklog: [] };
  const operations = { previousStudents: null, newConsultations: null, newRegistrations: null, suspensionConsultations: null, expectedSuspensions: null,
    events: '', issues: '', payments: '', consultations: '', consultationNotes: '', promotion: '', ...report.operations } as ReportOperations;
  const result = { ...report, operations, worklog: entries.map(entry => ({
    id: entry.id, category: entry.category, date: entry.date, title: entry.title, content: entry.content,
    author: entry.author, group: entry.group, studentName: entry.studentName, ...(entry.studentId ? { studentId: entry.studentId } : {}), ...(entry.audience ? { audience: entry.audience } : {}), amount: entry.amount,
    ...(entry.scope && entry.period ? { scope: entry.scope, period: entry.period } : {}),
    createdAt: entry.createdAt, updatedAt: entry.updatedAt, ...(entry.attachment ? { attachment: { ...entry.attachment } } : {}),
  })) };
  const targets = { class: 'summary', 'student-note': 'summary', plan: 'nextPlan', receipt: 'payments', consultation: 'consultations', event: 'events', issue: 'issues', 'consultation-note': 'consultationNotes', promotion: 'promotion' } as const;
  for (const { key: category } of worklogCategories) {
    const rows = entries.filter(entry => entry.category === category);
    if (!rows.length) continue;
    const latest = rows.slice(-3);
    const amount = rows.reduce((sum, entry) => sum + (entry.amount ?? 0), 0);
    const missing = rows.filter(entry => entry.amount === null).length;
    const heading = `${categoryLabel(category)} · 누적 ${rows.length}건${category === 'receipt' ? ` · 합계 ${amount.toLocaleString('ko-KR')}원${missing ? ` (금액 미입력 ${missing}건)` : ''}` : ''}`;
    const summary = `${heading}\n${latest.map(condensed).join('\n')}${rows.length > 3 ? `\n외 ${rows.length - 3}건 · 전체 내용은 사이트의 포함 기록에서 확인` : ''}`;
    const target = targets[category];
    if (target === 'summary' || target === 'nextPlan') result[target] = [result[target], summary].filter(Boolean).join('\n\n');
    else operations[target] = [operations[target], summary].filter(Boolean).join('\n\n');
  }
  return result;
}
