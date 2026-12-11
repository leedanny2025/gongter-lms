import { createHash } from 'node:crypto';
import type { QuizQuestion, QuizSkill } from './quiz';

export type SourceQuestion = {
  id: string; courseId: string; textbookTime: number; kind: string; prompt: string; answer: string;
  distractors: string[]; passage: string; sourceFile: string; sourcePage: string; explanation: string;
};

const unique = <T>(values: T[]) => [...new Set(values)];
const provenance = (item: SourceQuestion) => `출처: ${item.sourceFile} · ${item.sourcePage}`;

function mix<T>(values: T[], seed: string): T[] {
  const bytes = createHash('sha256').update(seed).digest();
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const swap = bytes[index] % (index + 1);
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  if (result.every((value, index) => value === values[index])) result.push(result.shift()!);
  return result;
}

function sentenceWords(value: string): string[] {
  const words = value.trim().split(/\s+/);
  return words.length >= 3 && words.length <= 12 && /[.!?]$/.test(value) && !/[가-힣]/.test(value)
    && unique(words.map(word => word.toLowerCase())).length === words.length ? words : [];
}

export function sourceSkill(item: SourceQuestion): QuizSkill {
  if (item.kind === '단어') return 'vocabulary';
  if (item.prompt.startsWith('🔎')) return 'story';
  if (item.courseId.startsWith('GR') && (item.prompt.startsWith('📖') || item.prompt.startsWith('✍️'))) return 'story';
  return 'structure';
}

export function extraTextbookQuestions(source: SourceQuestion[], original: QuizQuestion[]): QuizQuestion[] {
  const first = source[0];
  const isGR = first.courseId.startsWith('GR');
  const prefix = `${first.courseId}-T${String(first.textbookTime).padStart(2, '0')}`;
  const passage = source.reduce((longest, item) => item.passage.length > longest.length ? item.passage : longest, '');
  const extras: QuizQuestion[] = [];

  if (isGR) {
    const definitions = source.filter(item => item.prompt.startsWith('🧩') && /“[^”]+”/.test(item.prompt)).slice(0, 2);
    for (const [index, item] of definitions.entries()) {
      const definition = item.prompt.match(/“([^”]+)”/)![1];
      extras.push({ id: `X-${prefix}-DEF${index + 1}`, type: 'write', skill: 'vocabulary',
        prompt: `🧠 Definition recall ${index + 1} · Type the English word: “${definition}”`,
        options: [], answer: [item.answer], explanation: `${definition} → ${item.answer} · ${provenance(item)}` });
    }
  } else {
    const known = source.filter(item => item.kind === '단어' && item.prompt.startsWith('🌱'))
      .map(item => ({ item, word: item.prompt.match(/["“'‘]([^"”'’]{2,40})["”'’]/)?.[1] || '' }))
      .filter(entry => entry.word).slice(0, 2);
    const wordPool = unique(source.filter(item => item.kind === '단어').flatMap(item => {
      const quoted = item.prompt.startsWith('🌱') ? item.prompt.match(/["“'‘]([^"”'’]{2,40})["”'’]/)?.[1] : '';
      return quoted ? [quoted] : /^[A-Za-z]/.test(item.answer) && item.answer.split(/\s+/).length <= 3 ? [item.answer] : [];
    }));
    for (const [index, { item, word }] of known.entries()) {
      const options = [word, ...wordPool.filter(candidate => candidate !== word).slice(0, 2)];
      extras.push({ id: `X-${prefix}-VOC${index + 1}`, type: 'vocabulary', skill: 'vocabulary',
        prompt: `🧠 어휘 뒤집기 ${index + 1} · “${item.answer}”에 맞는 영어 단어·표현은?`,
        options: mix(options, `${prefix}-VOC${index}`), answer: [word],
        explanation: `${word} = ${item.answer} · ${provenance(item)}` });
    }
  }

  const usedCards = new Set(original.filter(item => item.type === 'arrange').map(item => item.answer.join(' ')));
  const candidates = unique(source.filter(item => item.kind === '문장' || item.kind === '활용영작')
    .map(item => item.answer)).filter(sentence => sentenceWords(sentence).length);
  const sentence = candidates.find(value => !usedCards.has(value)) || candidates[0];
  const sentenceSource = source.find(item => item.answer === sentence)!;
  const words = sentenceWords(sentence);
  const cardTask = isGR ? '🧱 Word order lab · Drag the word cards to rebuild a story sentence.'
    : '🧱 문장 구조 실험실 · 단어 카드를 드래그해 주어와 동사의 순서로 문장을 만드세요.';
  extras.push({ id: `X-${prefix}-CARD`, type: 'arrange', skill: 'structure',
    prompt: passage ? `${isGR ? 'Read the story.' : '교재 문장을 읽으세요.'}\n\n${passage}\n\n${cardTask}` : cardTask,
    options: mix(words, `${prefix}-CARD`), answer: words,
    explanation: `올바른 문장: ${sentence} · ${provenance(sentenceSource)}` });

  if (isGR) {
    const ordered = words.join(' ');
    const wrong1 = [words[1], words[0], ...words.slice(2)].join(' ');
    const wrong2 = [...words.slice(0, -2), words.at(-1)!, words.at(-2)!].join(' ');
    extras.push({ id: `X-${prefix}-ORDER`, type: 'vocabulary', skill: 'structure',
      prompt: `📐 Sentence structure · Which sentence keeps the story's word order?`,
      options: mix([ordered, wrong1, wrong2], `${prefix}-ORDER`), answer: [ordered],
      explanation: `The subject comes before the verb: ${ordered} · ${provenance(sentenceSource)}` });
  } else {
    const subject = source.find(item => item.prompt.startsWith('🧱 문장 탐정') && item.prompt.includes('주어'))!;
    const verb = source.find(item => item.prompt.startsWith('🧱 문장 탐정') && item.prompt.includes('동사'))!;
    const target = subject.prompt.match(/“([^”]+)”/)?.[1] || sentence;
    const other = target.split(/\s+/).find(word => word !== subject.answer && word !== verb.answer) || subject.answer;
    const answer = `${subject.answer} → ${verb.answer}`;
    extras.push({ id: `X-${prefix}-STRUCT`, type: 'vocabulary', skill: 'structure',
      prompt: `📐 문장 구조 점검 · “${target}”의 주어 → 동사(동사구)를 고르세요.`,
      options: mix([answer, `${verb.answer} → ${subject.answer}`, `${subject.answer} → ${other}`], `${prefix}-STRUCT`),
      answer: [answer], explanation: `주어 ${subject.answer}, 동사 ${verb.answer} · ${provenance(subject)}` });
  }

  const clue = source.find(item => item.prompt.startsWith('🔎')
    && !item.prompt.includes('Story order') && !item.prompt.includes('이야기 순서') && item.answer.length <= 65)
    || source.find(item => item.kind === '활용영작')!;
  extras.push({ id: `X-${prefix}-RECALL`, type: 'write', skill: clue.prompt.startsWith('🔎') ? 'story' : 'structure',
    prompt: `${clue.prompt.startsWith('🔎') ? isGR ? '🔎 Story recall · Answer without choices: ' : '🔎 이야기 복습 · 선택지 없이 답해 보세요: '
      : '✍️ 문장 활용 복습 · 선택지 없이 직접 써 보세요: '}${clue.prompt}`,
    options: [], answer: [clue.answer], explanation: `${clue.explanation} · ${provenance(clue)}` });

  if (extras.length !== 5 || extras.some(item => !item.answer.length || (item.type !== 'write' && unique(item.options).length !== item.options.length)))
    throw new Error(`교재 TIME ${prefix}의 추가 문제를 확인해 주세요.`);
  return extras;
}
