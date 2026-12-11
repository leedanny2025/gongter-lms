import { createHash } from 'node:crypto';
import bank from '@/lib/textbook-quiz-bank.json';
import type { QuizLesson, QuizQuestion } from './quiz';

type TextbookQuestion = {
  id: string;
  courseId: string;
  textbookTime: number;
  volume: string;
  kind: string;
  prompt: string;
  answer: string;
  distractors: string[];
  acceptedAnswers: string[];
  explanation: string;
  passage: string;
  sourceFile: string;
  sourcePage: string;
  reviewStatus: string;
  supportStatus: string;
};

const questions = bank as TextbookQuestion[];
const byLesson = new Map<string, TextbookQuestion[]>();
for (const item of questions) {
  const key = `${item.courseId}:${item.textbookTime}`;
  byLesson.set(key, [...(byLesson.get(key) || []), item]);
}

export function textbookQuizCoverage() {
  const coverage: Record<string, number[]> = {};
  for (const key of byLesson.keys()) {
    const [courseId, time] = key.split(':');
    (coverage[courseId] ||= []).push(Number(time));
  }
  for (const times of Object.values(coverage)) times.sort((a, b) => a - b);
  return coverage;
}

export function buildTextbookLesson(courseId: string, textbookTime: number): QuizLesson | null {
  if (!/^(GK|GR)\d{3}$/.test(courseId) || !Number.isInteger(textbookTime) || textbookTime < 1 || textbookTime > 36) return null;
  const source = byLesson.get(`${courseId}:${textbookTime}`) || [];
  if (source.length !== 15) return null;
  const converted: QuizQuestion[] = source.map(item => {
    const prompt = item.passage ? `다음 지문을 읽고 답하세요.\n\n${item.passage}\n\n${item.prompt}` : item.prompt;
    const explanation = [item.explanation, `출처: ${item.sourceFile} · ${item.sourcePage}`].filter(Boolean).join(' · ');
    if (!item.distractors.length) {
      return { id: item.id, type: 'write', prompt, options: [], answer: [item.answer],
        acceptedAnswers: item.acceptedAnswers, explanation };
    }
    const choices = [item.answer, ...item.distractors];
    const offset = [...item.id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 3;
    return { id: item.id, type: 'vocabulary', prompt, options: [...choices.slice(offset), ...choices.slice(0, offset)],
      answer: [item.answer], explanation };
  });
  const version = `practice-${createHash('sha256').update(JSON.stringify({ courseId, textbookTime, converted })).digest('hex').slice(0, 20)}`;
  return { course_id: courseId, lesson_id: `교재 TIME ${String(textbookTime).padStart(2, '0')}`,
    title: `${courseId} · 교재 TIME ${String(textbookTime).padStart(2, '0')} 연습`, version,
    content_notice: '교재 TIME 기준 연습 문제 · 컴퓨터 진도 TIME과 별개',
    vocabulary: [], sentences: [], questions: converted, audioFiles: {} };
}
