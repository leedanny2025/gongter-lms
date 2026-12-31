import type { OrderTask, Step, Task, TypeTask, WordLesson } from './types';

function hash(text: string) {
  let value = 2166136261;
  for (const char of text) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return value >>> 0;
}

/** 서버와 브라우저에서 같은 순서가 나오도록 시드로 섞는다. */
export function shuffle<T>(items: T[], seed: string, text: (item: T) => string): T[] {
  return [...items].sort((a, b) => hash(seed + text(a)) - hash(seed + text(b)));
}

export function shuffleChunks(task: OrderTask, seed: string) {
  const mixed = shuffle(task.extra ? [...task.chunks, task.extra] : task.chunks, seed, chunk => chunk);
  // 정답이 앞에서부터 그대로 놓여 있지 않게 한다.
  return mixed.join('|').startsWith(task.chunks.join('|')) ? [...mixed.slice(1), mixed[0]] : mixed;
}

export const orderSentence = (chunks: string[]) => chunks.join(' ') + '.';

export const fillGap = (gap: string, answer: string) => gap.replace('___', answer);

const normalize = (text: string) => text.toLowerCase().replace(/[‘’]/g, "'").replace(/[.!?,]/g, ' ').replace(/\s+/g, ' ').trim();

/** 빈칸 표현만 써도, 문장 전체를 써도 정답으로 본다. */
export function checkTyped(raw: string, task: TypeTask) {
  const text = normalize(raw);
  return task.answers.some(answer => text === normalize(answer) || text === normalize(fillGap(task.gap, answer)));
}

export type WritingCheck = { usedWord: boolean; tips: string[] };

/** 자유 문장은 맞고 틀림을 단정하지 않고, 확실히 알 수 있는 것만 알려 준다. */
export function checkWriting(raw: string, forms: string[]): WritingCheck {
  const text = raw.trim().replace(/[‘’]/g, "'");
  const tips: string[] = [];
  const usedWord = new RegExp(`\\b(${forms.join('|')})\\b`, 'i').test(text);
  if (!usedWord) tips.push(`오늘 배운 단어 ‘${forms[0]}’도 넣어 보세요.`);
  if ((text.match(/[A-Za-z']+/g) || []).length < 3) tips.push('세 단어 이상으로 문장을 만들어 보세요.');
  if (/^[a-z]/.test(text)) tips.push('문장의 첫 글자는 대문자로 써요.');
  if (text && !/[.!?]["']?$/.test(text)) tips.push('문장 끝에 마침표(.)나 느낌표(!)를 찍어요.');
  if (/(^|[.!?]\s+)weather is\b/i.test(text)) tips.push("날씨는 It's …로 말하면 더 자연스러워요.");
  if (/\bI (hot|cold)\b/i.test(text)) tips.push("I 다음에 am이 필요해요. I'm …이라고 해요.");
  if (/\bit'?s fog\b/i.test(text)) tips.push("'안개가 낀'은 fog가 아니라 foggy예요.");
  return { usedWord, tips };
}

/** 화면과 서버가 같은 문제 번호를 쓰도록 한곳에서 순서를 정한다. */
export function lessonSteps(lesson: WordLesson): { id: string; label: string; step: Step }[] {
  const item = (name: string, label: string, step: Step) => ({ id: `${lesson.word}-${name}`, label, step });
  return [
    item('understand', '② 뜻 짐작하기', lesson.understand),
    item('natural', '③ 자연스러운 문장 고르기', lesson.natural),
    item('expression', '④ 짝꿍 표현 찾기', lesson.expression),
    ...lesson.build.map((step, index) => item(`build-${index}`, `⑤ 문장 조립하기 ${index + 1}/${lesson.build.length}`, step)),
    item('recall', '⑥ 표현 직접 쓰기', lesson.recall),
  ];
}

export const writeId = (lesson: WordLesson, index: number) => `${lesson.word}-write-${index}`;

/** 조립한 카드는 | 로 이어 한 문자열로 다룬다. */
export const joinChunks = (chunks: string[]) => chunks.join('|');

export function isCorrect(task: Task, answer: string) {
  if (task.kind === 'choice') return Boolean(task.options.find(option => option.text === answer)?.ok);
  return task.kind === 'order' ? answer === joinChunks(task.chunks) : checkTyped(answer, task);
}

/** 선생님과 학생이 기록에서 볼 문제, 고른 답, 정답 */
export function describeAnswer(task: Task, answer: string) {
  if (task.kind === 'order') return { prompt: task.korean, selected: answer.split('|').join(' '), expected: task.chunks.join(' ') };
  if (task.kind === 'type') return { prompt: `${task.korean} ${task.gap}`, selected: answer, expected: task.answers[0] };
  return { prompt: [task.scene, task.gap || task.line].filter(Boolean).join(' '), selected: answer, expected: task.options.find(option => option.ok)!.text };
}
