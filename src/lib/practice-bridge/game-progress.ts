import type { TestRecord } from '@/lib/types';
import { gradeOf, levelOf, starsOf, STREAK_BONUS, streakBonusDates, type QuizLevel } from './stars';

export const MAX_HEARTS = 5;
export const REFILL_HEARTS = 3;

type PracticeRecord = Pick<TestRecord, 'studentId' | 'kind' | 'subject' | 'score' | 'date' | 'submittedAt' | 'quizLevel' | 'practiceOnly'>;

/** Records keep the lesson only in their subject, e.g. "GK003 교재 TIME 04 연습 퀴즈". */
export function textbookLessonOf(subject: string) {
  const match = subject.match(/^(.+) 교재 TIME (\d{2}) 연습 퀴즈$/);
  return match ? { courseName: match[1], time: Number(match[2]) } : null;
}

/** Repeat practice has its own subject, so it earns stars without marking the TIME as passed. */
export const repeatSubject = (courseName: string, time: number) => `${courseName} 교재 TIME ${String(time).padStart(2, '0')} 반복 연습 퀴즈`;

export function repeatCount(records: PracticeRecord[], studentId: string, courseName: string, time: number) {
  const subject = repeatSubject(courseName, time);
  return records.filter(record => record.studentId === studentId && record.kind === 'quiz-practice' && record.subject === subject).length;
}

/** Most stars earned in one game, and the best grade (1 to 3) on each level passed. */
export type LessonBest = { stars: number; grades: Partial<Record<QuizLevel, number>> };

export const lessonKey = (courseName: string, time: number) => courseName + ':' + time;

function shiftDate(date: string, days: number) {
  const value = new Date(date + 'T00:00:00Z');
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function practiceProgress(records: PracticeRecord[], studentId: string, today: string) {
  const own = records.filter(record => record.studentId === studentId && record.kind === 'quiz-practice')
    .sort((a, b) => (b.submittedAt || b.date).localeCompare(a.submittedAt || a.date));
  const dates = new Set(own.map(record => record.date));
  // Stars and study days come from every game; only the graded path marks lessons as passed.
  const path = own.filter(record => !record.practiceOnly);
  const best = new Map<string, LessonBest>();
  for (const record of path) {
    const lesson = textbookLessonOf(record.subject);
    const grade = gradeOf(record.score);
    if (!lesson || !grade) continue;
    const key = lessonKey(lesson.courseName, lesson.time);
    const current = best.get(key) ?? { stars: 0, grades: {} };
    const level = levelOf(record).id;
    best.set(key, { stars: Math.max(current.stars, starsOf(record)),
      grades: { ...current.grades, [level]: Math.max(current.grades[level] ?? 0, grade.stars) } });
  }

  // A streak stays alive through today, so it only breaks after a full missed day.
  let streak = 0;
  for (let day = dates.has(today) ? today : shiftDate(today, -1); dates.has(day); day = shiftDate(day, -1)) streak++;

  const monday = shiftDate(today, -((new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7));
  const week = [...'월화수목금토일'].map((label, index) => {
    const date = shiftDate(monday, index);
    return { label, date, done: dates.has(date), today: date === today };
  });
  const bonuses = streakBonusDates(dates);
  return {
    stars: own.reduce((sum, record) => sum + starsOf(record), bonuses.length * STREAK_BONUS),
    bonusToday: bonuses.includes(today),
    bonusCount: bonuses.length,
    streak, week, best,
    latest: path.map(record => textbookLessonOf(record.subject)).find(Boolean) ?? null,
  };
}
