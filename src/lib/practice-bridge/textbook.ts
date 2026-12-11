import { createHash } from 'node:crypto';
import bank from '@/lib/textbook-quiz-bank.json';
import type { QuizLesson, QuizQuestion } from './quiz';
import { conciseTextbookPrompt, extraTextbookQuestions, sourceSkill } from './textbook-extra';
import { DEFAULT_TEXTBOOK_DIFFICULTIES, type TextbookDifficulty } from './textbook-settings';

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

export function buildTextbookLesson(courseId: string, textbookTime: number,
  stageDifficulties: TextbookDifficulty[] = DEFAULT_TEXTBOOK_DIFFICULTIES): QuizLesson | null {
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
  const cardWords = (item: TextbookQuestion) => {
    const words = item.answer.trim().split(/\s+/);
    return item.kind === '활용영작' || item.kind === '문장'
      ? words.length >= 3 && words.length <= 10 && /[.!?]$/.test(item.answer)
        && new Set(words.map(word => word.toLocaleLowerCase())).size === words.length ? words : []
      : [];
  };
  const isGK = courseId.startsWith('GK');
  const cardQuestion = isGK
    ? ordered.find(item => item.kind === '활용영작' && cardWords(item).length)
      || ordered.find(item => item.kind === '문장' && cardWords(item).length)
    : undefined;
  const storyQuestion = !isGK ? ordered.find(item => item.prompt.startsWith('🔎 Story order')) : undefined;
  const clozeQuestion = ordered.find(item => item !== storyQuestion && item !== cardQuestion
    && item.distractors.length > 0 && /_{2,}/.test(item.prompt)
    && item.answer.trim().split(/\s+/).length <= 3);
  const shuffledCards = (answer: string[], id: string) => {
    const seed = createHash('sha256').update(id).digest();
    const options = [...answer];
    for (let index = options.length - 1; index > 0; index--) {
      const swap = seed[index] % (index + 1);
      [options[index], options[swap]] = [options[swap], options[index]];
    }
    if (options.every((word, index) => word === answer[index])) options.push(options.shift()!);
    return options;
  };
  const converted: QuizQuestion[] = ordered.map(item => {
    const skill = sourceSkill(item);
    const prompt = item.passage
      ? `${courseId.startsWith('GR') ? 'Read the story.' : '이야기를 읽으세요.'}\n\n${item.passage}\n\n${conciseTextbookPrompt(item.prompt)}`
      : conciseTextbookPrompt(item.prompt);
    const explanation = [item.explanation, `출처: ${item.sourceFile} · ${item.sourcePage}`].filter(Boolean).join(' · ');
    if (item === cardQuestion) {
      const answer = cardWords(item);
      return { id: item.id, type: 'arrange', skill: 'structure',
        prompt: '🧱 단어를 올바른 순서로 배열하세요.',
        options: shuffledCards(answer, item.id), answer,
        explanation: `주어와 동사의 순서를 확인해요. ${answer.join(' ')} · ${explanation}` };
    }
    if (item === storyQuestion) {
      const sentences = [...new Set(item.passage.replace(/\n/g, ' ').split(/(?<=[.!?])\s+/)
        .map(sentence => sentence.trim()).filter(sentence => sentence.split(/\s+/).length >= 3 && sentence.length <= 170))];
      if (sentences.length >= 3) {
        const answerIndex = sentences.indexOf(item.answer);
        const start = answerIndex < 1 ? 0 : Math.min(answerIndex - 1, sentences.length - 3);
        const answer = sentences.slice(start, start + 3);
        return { id: item.id, type: 'arrange', skill: 'story',
          prompt: `Read the story.\n\n${item.passage}\n\n📚 Story sequence · Tap the three events in the order they happen.`,
          options: shuffledCards(answer, item.id), answer,
          explanation: `The story goes: ${answer.join(' → ')} · ${explanation}` };
      }
    }
    if (!item.distractors.length) {
      return { id: item.id, type: 'write', skill, answerMode: item.answer.split(/\s+/).length <= 4 ? 'short' : 'sentence', prompt, options: [], answer: [item.answer],
        acceptedAnswers: item.acceptedAnswers, explanation };
    }
    if (item === clozeQuestion) {
      const blank = conciseTextbookPrompt(item.prompt).replace(/^(?:🔤|🧱|📖)\s*/, '');
      return { id: item.id, type: 'write', skill, answerMode: 'short',
        prompt: `✍️ 빈칸에 들어갈 말을 직접 쓰세요.\n${blank}`,
        options: [], answer: [item.answer], acceptedAnswers: item.acceptedAnswers, explanation };
    }
    const choices = [item.answer, ...item.distractors];
    const offset = [...item.id].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 3;
    return { id: item.id, type: 'vocabulary', skill, prompt, options: [...choices.slice(offset), ...choices.slice(0, offset)],
      answer: [item.answer], explanation };
  });
  const remaining = [...converted, ...extraTextbookQuestions(source, converted)];
  const choices = remaining.filter(item => item.type === 'vocabulary');
  const active = remaining.filter(item => item.type !== 'vocabulary');
  const stages: QuizQuestion[][] = Array.from({ length: 4 }, () => []);
  for (const [index, stageQuestions] of stages.entries()) {
    stageQuestions.push(choices.shift()!);
    const preferred = active.findIndex(item => item.type === (index % 2 === 0 ? 'arrange' : 'write'));
    stageQuestions.push(active.splice(preferred < 0 ? 0 : preferred, 1)[0]);
  }
  while (choices.length || active.length) {
    for (const stageQuestions of stages) {
      if (stageQuestions.length === 5) continue;
      const next = stageQuestions.length === 3 && active.length ? active.shift()! : choices.shift() || active.shift()!;
      stageQuestions.push(next);
    }
  }
  const allQuestions = stages.flat();
  const version = `practice-${createHash('sha256').update(JSON.stringify({ courseId, textbookTime, stageDifficulties, allQuestions })).digest('hex').slice(0, 20)}`;
  const isGR = courseId.startsWith('GR');
  return { course_id: courseId, lesson_id: `교재 TIME ${String(textbookTime).padStart(2, '0')}`,
    title: `${courseId} · 교재 TIME ${String(textbookTime).padStart(2, '0')} ${isGR ? '영영·스토리 미션' : '단어·문장 탐험'}`, version,
    stageDifficulties: [...stageDifficulties],
    content_notice: isGR
      ? 'GR · 영어 뜻 찾기 → 이야기 속 어휘 → 문장 읽기 → 이야기 단서 찾기 → 영작 · 교재 TIME 기준'
      : 'GK · 쉬운 단어 → 이야기 속 단어 → 문장 만들기 → 주어·동사 찾기 → 이야기 이해 → 직접 쓰기 · 교재 TIME 기준',
    vocabulary: [], sentences: [], questions: allQuestions, audioFiles: {} };
}
