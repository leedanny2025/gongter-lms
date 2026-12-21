import type { AppData } from './types';
import { testScoreSummary } from './test-score-summary';
import { dashboardAttendance } from './dashboard-attendance';
import { makeupHourSlots, makeupHoursSummary } from './makeup-hours';
import { reportMakeupAttendance } from './report-makeup';
import { homeworkReceivedDate } from './homework-dates';
import { getLearningWeekRange, koreanDateStr } from './utils';
import type { WorklogSnapshot } from './director-worklog';

export type ReportType = 'weekly' | 'monthly';
export const operationCountFields = [
  { key: 'previousStudents', label: '전월 학생 수' },
  { key: 'newConsultations', label: '신규 상담' },
  { key: 'newRegistrations', label: '신규 등록' },
  { key: 'suspensionConsultations', label: '휴원 상담' },
  { key: 'expectedSuspensions', label: '휴원 예정' },
] as const;
export const operationNoteFields = [
  { key: 'events', label: '행사 · 활동', placeholder: '이번 기간에 진행한 행사나 활동', maxLength: 300 },
  { key: 'issues', label: '문제점 · 조치사항', placeholder: '확인이 필요한 문제와 조치 내용', maxLength: 300 },
  { key: 'payments', label: '결재 내역', placeholder: '날짜 | 사용 내용 | 금액 | 비고', maxLength: 500 },
  { key: 'consultations', label: '학부모 상담 · 학생 지도', placeholder: '학생 이름, 상담 주제, 지도 내용', maxLength: 500 },
  { key: 'consultationNotes', label: '상담 참고사항', placeholder: '후속 조치나 원장님께 전달할 핵심 내용', maxLength: 300 },
  { key: 'promotion', label: '홍보 활동', placeholder: '블로그, 전단지 등 진행한 홍보 내용', maxLength: 300 },
] as const;
export type ReportOperations = Record<typeof operationCountFields[number]['key'], number | null> & Record<typeof operationNoteFields[number]['key'], string>;
export function emptyReportOperations(): ReportOperations {
  return { previousStudents: null, newConsultations: null, newRegistrations: null, suspensionConsultations: null, expectedSuspensions: null,
    events: '', issues: '', payments: '', consultations: '', consultationNotes: '', promotion: '' };
}
export type ReportInput = { type: ReportType; period: string; group: string; author: string; summary: string; nextPlan: string; operations?: ReportOperations; includeWorklog?: boolean };
export type ReportStudent = {
  id: string; name: string; group: string; attended: number; scheduled: number; absent: number;
  makeup: number; makeupRemaining: number; homeworkDone: number; homeworkTotal: number;
  testCount: number; testAverage: number | null; quizCount: number; quizAverage: number | null;
  testReviewCount?: number; quizReviewCount?: number;
  grade?: string; level?: string;
};
export type DirectorReport = ReportInput & {
  id: string; version: 1; generatedAt: string; submittedAt?: string;
  start: string; end: string; through: string; students: ReportStudent[];
  worklog?: WorklogSnapshot[];
};
export type ReportSummary = Pick<DirectorReport, 'id' | 'type' | 'period' | 'group' | 'author' | 'start' | 'end' | 'submittedAt'> & { studentCount: number };

export function reportRange(type: ReportType, period: string) {
  if (type === 'weekly' && /^20\d{2}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(period)) return getLearningWeekRange(period);
  if (type === 'monthly' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(period)) {
    const [year, month] = period.split('-').map(Number);
    return { start: `${period}-01`, end: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10) };
  }
  throw new Error('보고 기간을 확인해 주세요.');
}

export function parseReportInput(raw: unknown): ReportInput {
  if (!raw || typeof raw !== 'object') throw new Error('보고서 내용을 확인해 주세요.');
  const value = raw as Record<string, unknown>;
  if (value.type !== 'weekly' && value.type !== 'monthly') throw new Error('주간 또는 월간을 선택해 주세요.');
  function field(key: string, max: number, required = false) {
    if (typeof value[key] !== 'string' || value[key].length > max || (required && !value[key].trim())) throw new Error('작성자와 입력 내용을 확인해 주세요.');
    return value[key].trim();
  }
  const input: ReportInput = { type: value.type, period: field('period', 8, true), group: field('group', 100), author: field('author', 40, true), summary: field('summary', 1200), nextPlan: field('nextPlan', 800) };
  if (value.includeWorklog !== undefined) {
    if (typeof value.includeWorklog !== 'boolean') throw new Error('누적 기록 포함 여부를 확인해 주세요.');
    input.includeWorklog = value.includeWorklog;
  }
  if (value.operations !== undefined) {
    if (!value.operations || typeof value.operations !== 'object' || Array.isArray(value.operations)) throw new Error('운영 보고 내용을 확인해 주세요.');
    const rawOperations = value.operations as Record<string, unknown>;
    const operations = emptyReportOperations();
    for (const { key } of operationCountFields) {
      const count = rawOperations[key];
      if (count === undefined || count === null) continue;
      if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0 || count > 9999) throw new Error('운영 현황 인원은 0~9,999 사이 정수로 입력해 주세요.');
      operations[key] = count;
    }
    for (const { key, maxLength } of operationNoteFields) {
      const note = rawOperations[key];
      if (note === undefined) continue;
      if (typeof note !== 'string' || note.length > maxLength) throw new Error('운영 보고 내용의 입력 길이를 확인해 주세요.');
      operations[key] = note.trim();
    }
    input.operations = operations;
  }
  reportRange(input.type, input.period);
  return input;
}

export function buildDirectorReport(data: AppData, input: ReportInput, id: string, now = new Date()): DirectorReport {
  const range = reportRange(input.type, input.period);
  const today = koreanDateStr(now);
  if (range.start > today) throw new Error('아직 시작하지 않은 기간은 제출할 수 없습니다.');
  const through = range.end < today ? range.end : today;
  const inside = (date: string) => date >= range.start && date <= through;
  const average = (records: AppData['testRecords']) => records.length ? Math.round(records.reduce((sum, record) => sum + record.score! / record.maxScore * 100, 0) / records.length) : null;
  const validScore = (record: AppData['testRecords'][number]) => typeof record.score === 'number' && Number.isFinite(record.score) &&
    typeof record.maxScore === 'number' && Number.isFinite(record.maxScore) && record.maxScore > 0 && record.score >= 0 && record.score <= record.maxScore;
  const students = data.students.filter(student => (!input.group || student.classGroup === input.group) && (student.joinedAt || '').slice(0, 10) <= through)
    .sort((a, b) => a.name.localeCompare(b.name, 'ko')).map(student => {
      const ownAttendance = data.attendanceRecords.filter(record => record.studentId === student.id);
      const schedule = student.scheduleDays?.length ? student.scheduleDays : ['mon', 'tue', 'wed', 'thu', 'fri'];
      const attendance = dashboardAttendance(range.start, through, schedule, ownAttendance, today, student.joinedAt);
      const makeup = reportMakeupAttendance(ownAttendance.filter(record => inside(record.date)), data.makeupRequests.filter(request => request.studentId === student.id && inside(request.makeupDate)), schedule);
      const hours = makeupHoursSummary(makeupHourSlots(student, ownAttendance, data.makeupRequests, range.start, through, today));
      const homework = data.dayHomeworks.filter(record => record.studentId === student.id && record.status !== 'no_hw' && inside(record.expectedSubmitDate || homeworkReceivedDate(record)));
      const confirmed = data.testRecords.filter(record => record.studentId === student.id && inside(record.date) && record.status === 'confirmed');
      const testSummary = testScoreSummary(data.testRecords, student.id, inside);
      const allQuizzes = confirmed.filter(record => record.kind === 'quiz-practice');
      const quizzes = allQuizzes.filter(validScore);
      return { id: student.id, name: student.name.trim(), group: student.classGroup,
        ...(student.grade ? { grade: student.grade } : {}), ...(student.level ? { level: student.level } : {}),
        attended: attendance.slots.filter(slot => !slot.isMakeup && (slot.status === 'present' || slot.status === 'late')).length,
        scheduled: attendance.scheduledCount, absent: attendance.absent, makeup: makeup.length, makeupRemaining: hours.remaining,
        homeworkDone: homework.filter(record => ['confirmed', 'approved'].includes(record.status)).length, homeworkTotal: homework.length,
        testCount: testSummary.scores.length, testAverage: testSummary.average, quizCount: quizzes.length, quizAverage: average(quizzes),
        testReviewCount: testSummary.issues.length, quizReviewCount: allQuizzes.length - quizzes.length };
    });
  if (!students.length) throw new Error('선택한 기간과 반에 보고할 학생이 없습니다.');
  return { ...input, ...(input.operations ? { operations: { ...input.operations } } : {}), id, version: 1, generatedAt: now.toISOString(), start: range.start, end: range.end, through, students };
}

export function reportTotals(report: DirectorReport) {
  return report.students.reduce((total, row) => ({ attended: total.attended + row.attended, scheduled: total.scheduled + row.scheduled,
    absent: total.absent + row.absent, makeup: total.makeup + row.makeup, makeupRemaining: total.makeupRemaining + row.makeupRemaining,
    homeworkDone: total.homeworkDone + row.homeworkDone, homeworkTotal: total.homeworkTotal + row.homeworkTotal, quizCount: total.quizCount + row.quizCount }),
  { attended: 0, scheduled: 0, absent: 0, makeup: 0, makeupRemaining: 0, homeworkDone: 0, homeworkTotal: 0, quizCount: 0 });
}
