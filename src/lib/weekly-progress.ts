import type { AppData, AwardRecord, Student, TestRecord } from './types';
import { getLearningWeekRange, koreanDateStr } from './utils';

export function isConfirmedScoredTest(record: Pick<TestRecord, 'status' | 'score' | 'maxScore'>): boolean {
  return record.status === 'confirmed' && record.score !== null && record.maxScore > 0;
}

function weekAwards(state: AppData, studentId: string, week: string, inWeek: (date: string) => boolean): AwardRecord[] {
  return (state.awardRecords || []).filter(record =>
    record.studentId === studentId && (record.week ? record.week === week : inWeek(koreanDateStr(new Date(record.awardedAt)))),
  );
}

function confirmedWeekTests(state: AppData, studentId: string, inWeek: (date: string) => boolean): TestRecord[] {
  const tests = new Map(
    state.testRecords
      .filter(record => record.studentId === studentId && record.kind !== 'course-progress' && record.kind !== 'quiz-practice' && inWeek(record.date))
      .map(record => [`${record.date}/${record.subject}`, record]),
  );
  return [...tests.values()].filter(isConfirmedScoredTest);
}

function reflectedTestIds(awards: AwardRecord[], confirmedTests: TestRecord[]): Set<string> {
  const snapshotted = awards.filter(award => Array.isArray(award.includedTestIds));
  if (snapshotted.length > 0) {
    return new Set(snapshotted.flatMap(award => award.includedTestIds || []));
  }
  const lastAwardedAt = awards.reduce((latest, award) => award.awardedAt > latest ? award.awardedAt : latest, '');
  return new Set(
    confirmedTests
      .filter(test => !test.confirmedAt || !lastAwardedAt || test.confirmedAt <= lastAwardedAt)
      .map(test => test.id),
  );
}

function earnedForCount(maximum: number, count: number, total: number): number {
  if (total <= 0) return 0;
  const rate = count / total;
  return Math.min(maximum, Math.max(0, Math.round(maximum * rate)));
}

export function getWeekConfirmedTestIds(state: AppData, studentId: string, week: string): string[] {
  const range = getLearningWeekRange(week);
  const inWeek = (date: string) => date >= range.start && date <= range.end;
  return confirmedWeekTests(state, studentId, inWeek).map(test => test.id);
}

export function getWeeklyProgress(state: AppData, student: Student, week: string) {
  const range = getLearningWeekRange(week);
  const inWeek = (date: string) => date >= range.start && date <= range.end;
  const total = new Set(student.scheduleDays?.filter(d => ['mon','tue','wed','thu','fri','sat','sun'].includes(d))).size || 5;
  // Latest record per date/day wins; repeated entries cannot inflate a weekly reward.
  const attendance = new Map(state.attendanceRecords.filter(r => r.studentId === student.id && inWeek(r.date)).map(r => [r.date, r]));
  const homework = new Map(state.dayHomeworks.filter(r => r.studentId === student.id && r.week === week).map(r => [r.day, r]));
  const tests = new Map(state.testRecords.filter(r => r.studentId === student.id && r.kind !== 'course-progress' && r.kind !== 'quiz-practice' && inWeek(r.date)).map(r => [`${r.date}/${r.subject}`, r]));
  const attendanceCount = Math.min(total, [...attendance.values()].filter(r => r.status === 'present' || r.status === 'late').length);
  const homeworkCount = Math.min(total, [...homework.values()].filter(r => r.status === 'confirmed' || r.status === 'approved').length);
  const confirmedTests = [...tests.values()].filter(isConfirmedScoredTest);
  const testCount = Math.min(total, new Set(confirmedTests.map(r => r.date)).size);
  const attitude = new Map(state.attitudeRecords.filter(r => r.studentId === student.id && inWeek(r.date)).map(r => [r.date, r]));
  const attitudeScore = [...attitude.values()].reduce((s, r) => s + r.shadowing + r.learningAttitude + r.basicAttitude, 0);
  const breakdown = state.dollarConditions.filter(c => c.enabled).map(c => {
    const maximum = Math.max(0, Number(c.amount) || 0);
    const count = c.type === 'attendance' ? attendanceCount : c.type === 'homework' ? homeworkCount : c.type === 'test' ? testCount : null;
    const rate = count !== null ? count / total : c.type === 'attitude' && attitudeScore >= Math.max(1, state.attitudeDollarSettings.tier3.minScore) ? 1 : 0;
    const earned = Math.min(maximum, Math.max(0, Math.round(maximum * rate)));
    return { ...c, maximum, earned, count, total, met: rate >= 1 };
  });
  const earned = breakdown.reduce((s, c) => s + c.earned, 0);
  const maximum = breakdown.reduce((s, c) => s + c.maximum, 0);
  const awards = weekAwards(state, student.id, week, inWeek);
  const awarded = awards.reduce((s, r) => s + r.amount, 0);
  const remaining = Math.max(0, earned - awarded);
  const reflectedIds = awarded > 0 ? reflectedTestIds(awards, confirmedTests) : new Set<string>();
  const reflectedTestCount = awarded > 0
    ? Math.min(total, new Set(confirmedTests.filter(test => reflectedIds.has(test.id)).map(test => test.date)).size)
    : testCount;
  const unreflectedTests = awarded > 0 ? confirmedTests.filter(test => !reflectedIds.has(test.id)) : [];
  const testCondition = breakdown.find(c => c.type === 'test');
  const additionalExamDollars = awarded > 0 && testCondition
    ? Math.max(0, testCondition.earned - earnedForCount(testCondition.maximum, reflectedTestCount, total))
    : 0;
  return {
    week,
    range,
    total,
    attendanceCount,
    homeworkCount,
    testCount,
    attitudeScore,
    breakdown,
    earned,
    maximum,
    awarded,
    remaining,
    additionalExamDollars,
    payableAdditionalExamDollars: Math.min(additionalExamDollars, remaining),
    unreflectedTestCount: unreflectedTests.length,
    unreflectedTestIds: unreflectedTests.map(test => test.id),
    confirmedTestIds: confirmedTests.map(test => test.id),
    percent: maximum ? Math.min(100, Math.round(earned / maximum * 100)) : 0,
  };
}
