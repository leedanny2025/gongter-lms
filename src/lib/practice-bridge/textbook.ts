import { createHash } from 'node:crypto';
import bank from '@/lib/textbook-quiz-bank.json';
import type { QuizLesson } from './quiz';
import { gk003FollowupQuestions } from './gk003-volumes';
import { gr104Vol1Questions } from './gr104-vol1';
import { grWorkbookReading } from './gr-workbook-reading';
import { textbookCourseName } from './textbook-labels';
import { workbookTimes, workbookMaterial } from './workbook-lessons';
import { translationCue, type SourceQuestion } from './textbook-extra';
import { buildMissions, type Pair } from './lesson-missions';
import { textbookStages } from './textbook-stages';
import { DEFAULT_TEXTBOOK_DIFFICULTIES, type TextbookDifficulty } from './textbook-settings';

const questions: SourceQuestion[] = [...bank, ...gk003FollowupQuestions(), ...gr104Vol1Questions(), ...grWorkbookReading()];
const byLesson = new Map<string, SourceQuestion[]>();
for (const item of questions) {
  const key = `${item.courseId}:${item.textbookTime}`;
  byLesson.set(key, [...(byLesson.get(key) || []), item]);
}

const workbookCoverage = workbookTimes();

export function textbookQuizCoverage() {
  const coverage: Record<string, number[]> = Object.fromEntries(Object.entries(workbookCoverage).map(([course, times]) => [course, [...times]]));
  for (const key of byLesson.keys()) {
    const [courseId, time] = key.split(':');
    (coverage[courseId] ||= []).push(Number(time));
  }
  return Object.fromEntries(Object.entries(coverage).map(([course, times]) => [course, [...new Set(times)].sort((a, b) => a - b)]));
}

export function buildTextbookLesson(courseId: string, textbookTime: number,
  stageDifficulties: TextbookDifficulty[] = DEFAULT_TEXTBOOK_DIFFICULTIES): QuizLesson | null {
  if (!Number.isInteger(textbookTime) || textbookTime < 1 || textbookTime > 36) return null;
  const source = byLesson.get(courseId + ':' + textbookTime) || [];
  const workbook = workbookCoverage[courseId]?.includes(textbookTime) ? workbookMaterial(courseId, textbookTime) : undefined;
  if (!workbook && source.length !== 15) return null;
  const gr = courseId.startsWith('GR');
  const terms: Pair[] = workbook ? workbook[0].map(([english, meaning, , korean]) => ({ english, meaning, korean }))
    : source.flatMap(row => {
      if (!row.prompt.startsWith(gr ? '🧩' : '🌱')) return [];
      const quoted = row.prompt.match(/["“](.+?)["”]|['‘](.+)['’]/);
      const cue = quoted?.[1] || quoted?.[2];
      if (!cue) return [];
      return [{ english: gr ? row.answer : cue, meaning: gr ? cue : row.answer, alternatives: row.distractors }];
    });
  const lines: Pair[] = workbook
    ? workbook[1].filter(([, meaning]) => /[가-힣]/.test(meaning)).map(([english, meaning]) => ({ english, meaning }))
    : source.filter(row => row.kind === '활용영작').map(row => ({ english: row.answer, meaning: translationCue(row), accepted: row.acceptedAnswers }));
  const questions = buildMissions(courseId, textbookTime, stageDifficulties, terms, lines, source);
  const stageSizes = textbookStages.map(stage => stage.size);
  const version = 'practice-' + createHash('sha256').update(JSON.stringify({ courseId, textbookTime, stageDifficulties, stageSizes, questions })).digest('hex').slice(0, 20);
  const name = textbookCourseName(courseId);
  const time = '교재 TIME ' + String(textbookTime).padStart(2, '0');
  return { course_id: name, lesson_id: time, title: name + ' · ' + time, version, stageSizes, stageDifficulties: [...stageDifficulties],
    content_notice: workbook?.[2]?.[0]?.[0] ? '교재 학습 주제 · ' + workbook[2][0][0] : '교재 어휘와 문장 · 짧은 이야기로 연습하기',
    vocabulary: [], sentences: [], questions, audioFiles: {} };
}
