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
  const stage = (item: TextbookQuestion) => {
    if (/^(🌱|🧩)/u.test(item.prompt)) return 0;
    if (item.prompt.startsWith('🔤')) return 1;
    if (item.prompt.startsWith('🧱 문장 탐정')) return 3;
    if (item.prompt.startsWith('🔎')) return 4;
    if (item.prompt.startsWith('✍️')) return 5;
    return 2;
  };
  const ordered = [...source].sort((left, right) => stage(left) - stage(right));
  const converted: QuizQuestion[] = ordered.map(item => {
    const prompt = item.passage
      ? `${courseId.startsWith('GR') ? 'Read the story and answer.' : '다음 이야기를 읽고 답하세요.'}\n\n${item.passage}\n\n${item.prompt}`
      : item.prompt;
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
  const isGR = courseId.startsWith('GR');
  return { course_id: courseId, lesson_id: `교재 TIME ${String(textbookTime).padStart(2, '0')}`,
    title: `${courseId} · 교재 TIME ${String(textbookTime).padStart(2, '0')} ${isGR ? '영영·스토리 미션' : '단어·문장 탐험'}`, version,
    content_notice: isGR
      ? 'GR · 영어 뜻 찾기 → 이야기 속 어휘 → 문장 읽기 → 이야기 단서 찾기 → 영작 · 교재 TIME 기준'
      : 'GK · 쉬운 단어 → 이야기 속 단어 → 문장 만들기 → 주어·동사 찾기 → 이야기 이해 → 직접 쓰기 · 교재 TIME 기준',
    vocabulary: [], sentences: [], questions: converted, audioFiles: {} };
}
