import type { TestRecord } from './types';

export type CountedTestScore = {
  key: string;
  recordId: string;
  date: string;
  label: string;
  score: number;
  maxScore: number;
  source: 'regular' | 'course-progress';
};

export type TestScoreIssue = { recordId: string; date: string; label: string; score: number | null; maxScore: number };
export type ReportTestScore = { id: string; subject: string; date: string; score: number | null; maxScore: number; status: TestRecord['status'] };

export function validTestScore(score: number | null | undefined, maxScore: number): score is number {
  return typeof score === 'number' && Number.isFinite(score) && Number.isFinite(maxScore)
    && maxScore > 0 && score >= 0 && score <= maxScore;
}

export function testScoreSummary(records: TestRecord[], studentId: string, inRange: (date: string) => boolean = () => true) {
  const scores: CountedTestScore[] = [];
  const issues: TestScoreIssue[] = [];
  for (const record of records) {
    if (record.studentId !== studentId || record.status !== 'confirmed' || !inRange(record.date)) continue;
    if (!record.kind) {
      if (validTestScore(record.score, record.maxScore)) scores.push({ key: record.id, recordId: record.id, date: record.date, label: record.subject, score: record.score, maxScore: record.maxScore, source: 'regular' });
      else issues.push({ recordId: record.id, date: record.date, label: record.subject, score: record.score, maxScore: record.maxScore });
    } else if (record.kind === 'course-progress') {
      for (const [field, label] of [['computerScore', '컴퓨터 시험'], ['paperScore', '종이 시험'], ['unitAssessmentScore', '단원 평가']] as const) {
        const score = record[field];
        if (score == null) continue;
        if (validTestScore(score, 100)) scores.push({ key: `${record.id}:${field}`, recordId: record.id, date: record.date, label, score, maxScore: 100, source: 'course-progress' });
        else issues.push({ recordId: record.id, date: record.date, label, score, maxScore: 100 });
      }
    }
  }
  const regularCount = scores.filter(item => item.source === 'regular').length;
  const progressCount = scores.length - regularCount;
  const average = scores.length ? Math.round(scores.reduce((total, item) => total + item.score / item.maxScore * 100, 0) / scores.length) : null;
  return { scores, issues, regularCount, progressCount, average };
}

export function reportTestScores(records: TestRecord[], studentId: string, inRange: (date: string) => boolean, confirmedOnly = false): ReportTestScore[] {
  const regular = records.filter(record => record.studentId === studentId && !record.kind && inRange(record.date) && (!confirmedOnly || record.status === 'confirmed'))
    .map(record => ({ id: record.id, subject: record.subject, date: record.date, score: record.score, maxScore: record.maxScore, status: record.status }));
  const progress = testScoreSummary(records, studentId, inRange).scores.filter(item => item.source === 'course-progress')
    .map(item => ({ id: item.key, subject: item.label, date: item.date, score: item.score, maxScore: item.maxScore, status: 'confirmed' as const }));
  return [...regular, ...progress].sort((left, right) => left.date.localeCompare(right.date) || left.id.localeCompare(right.id));
}
