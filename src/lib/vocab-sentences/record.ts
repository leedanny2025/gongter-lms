import { koreanDateStr } from '@/lib/utils';
import { vocabLessons, vocabTitle, type VocabPart } from './lessons';
import { describeAnswer, isCorrect, lessonSteps, writeId } from './logic';

/** 시험·별·달러 계산에 섞이지 않도록 tests가 아닌 vocabRecords에 따로 저장한다. */
export type VocabRecord = {
  id: string;
  studentId: string;
  studentName: string;
  title: string;
  part: VocabPart;
  words: string[];
  date: string;
  submittedAt: string;
  durationSeconds: number;
  /** 처음에 바로 맞힌 개수 */
  correctCount: number;
  total: number;
  review: { id: string; word: string; prompt: string; selected: string; expected: string; correct: boolean }[];
  sentences: { id: string; word: string; scene: string; text: string }[];
};

/** answers는 문제마다 처음 고른 답, sentences는 학생이 쓴 문장이다. */
export type VocabSubmission = { id: string; studentId: string; part: VocabPart; startedAt: string; answers: Record<string, string>; sentences: Record<string, string> };

export class SubmissionError extends Error {}

/** 맞고 틀림은 브라우저가 보낸 값을 믿지 않고 여기서 다시 채점한다. */
export function buildVocabRecord(input: unknown, student: { id: string; name: string }, now: Date): VocabRecord {
  const value = input as Partial<VocabSubmission> | null;
  if (!value || typeof value !== 'object' || typeof value.id !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value.id) ||
    (value.part !== 1 && value.part !== 2)) throw new SubmissionError('학습 기록 형식이 올바르지 않아요.');
  // 저장 직전에 다른 학생으로 로그인했다면 그 학생의 기록으로 남기지 않는다.
  if (value.studentId !== student.id) throw new SubmissionError('다른 학생으로 로그인되어 있어요. 학습한 학생으로 로그인해 주세요.');
  const started = Date.parse(value.startedAt || '');
  if (!Number.isFinite(started) || started > now.getTime() + 60_000) throw new SubmissionError('학습 시작 시간이 올바르지 않아요.');
  const text = (source: Record<string, string> | undefined, id: string) => {
    const found = source && Object.hasOwn(source, id) ? source[id] : undefined;
    if (typeof found !== 'string' || !found.trim() || found.length > 300) throw new SubmissionError('빠진 답이 있어요. 새로고침한 뒤 다시 학습해 주세요.');
    return found.trim();
  };
  const lessons = vocabLessons(value.part);
  const review = lessons.flatMap(lesson => lessonSteps(lesson).map(({ id, step }) => {
    const answer = text(value.answers, id);
    return { id, word: lesson.word, ...describeAnswer(step.task, answer), correct: isCorrect(step.task, answer) };
  }));
  const sentences = lessons.flatMap(lesson => lesson.write.map((prompt, index) => {
    const id = writeId(lesson, index);
    return { id, word: lesson.word, scene: prompt.scene, text: text(value.sentences, id) };
  }));
  return {
    id: value.id, studentId: student.id, studentName: student.name, title: vocabTitle, part: value.part,
    words: lessons.map(lesson => lesson.word), date: koreanDateStr(now), submittedAt: now.toISOString(),
    durationSeconds: Math.max(0, Math.round((now.getTime() - started) / 1000)),
    correctCount: review.filter(item => item.correct).length, total: review.length, review, sentences,
  };
}

/** 처음에 틀린 학생이 많은 문제부터 */
export function commonMistakes(records: VocabRecord[], limit = 5) {
  const items = new Map<string, { id: string; word: string; prompt: string; expected: string; wrong: number; tries: number }>();
  for (const record of records) for (const answer of record.review) {
    const item = items.get(answer.id) ?? { id: answer.id, word: answer.word, prompt: answer.prompt, expected: answer.expected, wrong: 0, tries: 0 };
    item.tries++;
    if (!answer.correct) item.wrong++;
    items.set(answer.id, item);
  }
  return [...items.values()].filter(item => item.wrong).sort((a, b) => b.wrong - a.wrong || b.wrong / b.tries - a.wrong / a.tries).slice(0, limit);
}
