import { createHash } from 'node:crypto';
import type { TestRecord } from '@/lib/types';
import bundled from './lesson.json';

export type PracticeQuestion = {
  id: string;
  courseId: string;
  time: number;
  studentId?: string;
  kind: 'word' | 'sentence' | 'application';
  prompt: string;
  answer: string;
  distractors?: string[];
  vocabulary?: string[];
  explanation?: string;
  createdAt: string;
};
export type QuizSkill = 'vocabulary' | 'structure' | 'story';
export type QuizQuestionType = 'listen' | 'vocabulary' | 'arrange' | 'write' | 'match';
export type QuizQuestion = { id: string; type: QuizQuestionType; matchLabels?: string[]; keepOptions?: boolean; skill?: QuizSkill; answerMode?: 'short' | 'sentence'; prompt: string; audio?: string; options: string[]; answer: string[]; acceptedAnswers?: string[]; explanation: string; vocabulary?: string[] };
export type QuizLesson = { course_id: string; lesson_id: string; title: string; version: string; content_notice: string; stageSizes?: number[]; stageNames?: string[]; stageDifficulties?: import('./textbook-settings').TextbookDifficulty[]; vocabulary: { word: string; meaning: string }[]; sentences: { english: string; korean: string }[]; questions: QuizQuestion[]; audioFiles: Record<string, Record<string, string>> };
export const legacyQuizLesson: QuizLesson = { course_id: bundled.courseId, lesson_id: bundled.lessonId, title: bundled.title, version: bundled.version, content_notice: '기존 연습 문제', vocabulary: [], sentences: [], questions: bundled.questions as QuizQuestion[], audioFiles: {} };
const all = <T>(raw: unknown): T[] => Object.values((raw || {}) as Record<string, T>).filter(Boolean);
export const normalizeWrittenAnswer = (value: string) => value.normalize('NFKC').trim().toLowerCase().replace(/[‘’]/g, "'").replace(/[.!?]+$/g, '').replace(/\s+/g, ' ');
export const progressForPractice = (records: TestRecord[], studentId: string) => records
  .filter(record => record.studentId === studentId && record.kind === 'course-progress' && record.status === 'confirmed' && /^(GK|GR)\d{3}$/.test(record.courseId || '') && Number.isInteger(record.time) && Number(record.time) >= 1 && Number(record.time) <= 35)
  .sort((a, b) => (b.confirmedAt || b.submittedAt || b.date).localeCompare(a.confirmedAt || a.submittedAt || a.date))[0];

export function selectedPracticeProgress(records: TestRecord[], studentId: string) {
  const confirmed = progressForPractice(records, studentId);
  return confirmed?.courseId && confirmed.time ? { courseId: confirmed.courseId, time: confirmed.time, fallback: false } : { courseId: 'GK003', time: 3, fallback: true };
}

export function questionToQuiz(item: PracticeQuestion): QuizQuestion | null {
  if (!item?.id || !['word', 'sentence', 'application'].includes(item.kind) || !item.prompt?.trim() || !item.answer?.trim()) return null;
  if (item.kind === 'application') {
    const vocabulary = (item.vocabulary || []).map(word => word.trim()).filter(Boolean);
    if (vocabulary.some(word => !normalizeWrittenAnswer(item.answer).includes(normalizeWrittenAnswer(word)))) return null;
    return { id: item.id, type: 'write', prompt: item.prompt.trim(), options: [], answer: [item.answer.trim()], vocabulary, explanation: item.explanation?.trim() || item.answer.trim() };
  }
  const distractors = (item.distractors || []).map(value => value.trim()).filter(value => value && value !== item.answer.trim());
  const choices = [...new Set([item.answer.trim(), ...distractors])].slice(0, 3);
  if (choices.length !== 3) return null;
  const offset = [...item.id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 3;
  const options = [...choices.slice(offset), ...choices.slice(0, offset)];
  return { id: item.id, type: 'vocabulary', prompt: item.prompt.trim(), options, answer: [item.answer.trim()], explanation: item.explanation?.trim() || item.answer.trim() };
}

function matchingQuestions(courseId: string, time: number, raw: unknown, studentId?: string): QuizQuestion[] {
  return all<PracticeQuestion>(raw)
    .filter(item => item.courseId === courseId && item.time === time && (!studentId || item.studentId === studentId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(questionToQuiz).filter((item): item is QuizQuestion => Boolean(item));
}

export function buildPracticeLesson(courseId: string, time: number, commonRaw: unknown, studentRaw?: unknown, studentId?: string): QuizLesson | null {
  const personal = studentId ? matchingQuestions(courseId, time, studentRaw, studentId) : [];
  const common = matchingQuestions(courseId, time, commonRaw);
  const authored = [...personal, ...common];
  const legacy = courseId === 'GK003' && time === 3 ? bundled.questions as QuizQuestion[] : [];
  const seen = new Set<string>();
  const questions = [...authored, ...legacy].filter(item => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  }).slice(0, 15);
  if (questions.length < 15) return null;
  const version = authored.length === 0 && legacy.length === 15 ? bundled.version : `practice-${createHash('sha256').update(JSON.stringify({ courseId, time, questions })).digest('hex').slice(0, 20)}`;
  return { course_id: courseId, lesson_id: `TIME ${String(time).padStart(2, '0')}`, title: `${courseId} · TIME ${String(time).padStart(2, '0')} 연습`, version,
    content_notice: personal.length ? '선생님이 지정한 문제와 내 진도에 맞춘 연습' : '확인된 진도에 맞춘 연습 문제', vocabulary: [], sentences: [], questions, audioFiles: {} };
}

export function availableQuestionCount(courseId: string, time: number, commonRaw: unknown, studentRaw?: unknown, studentId?: string) {
  const personal = studentId ? matchingQuestions(courseId, time, studentRaw, studentId) : [];
  const common = matchingQuestions(courseId, time, commonRaw);
  return Math.min(15, new Set([...personal, ...common, ...(courseId === 'GK003' && time === 3 ? bundled.questions as QuizQuestion[] : [])].map(item => item.id)).size);
}

export function assignedQuestionCount(courseId: string, time: number, studentRaw: unknown, studentId: string) {
  return matchingQuestions(courseId, time, studentRaw, studentId).length;
}
