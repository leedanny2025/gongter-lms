import { createHash } from 'node:crypto';

export type SourceQuestion = {
  id: string; courseId: string; textbookTime: number; kind: string; prompt: string; answer: string;
  distractors: string[]; passage: string; sourceFile: string; sourcePage: string; explanation: string;
  acceptedAnswers: string[];
};

export function mix<T>(values: T[], seed: string): T[] {
  const bytes = createHash('sha256').update(seed).digest();
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const swap = bytes[index % bytes.length] % (index + 1);
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  if (result.length > 1 && result.every((value, index) => value === values[index])) result.push(result.shift()!);
  return result;
}

export function translationCue(item: SourceQuestion): string {
  return item.prompt.split(' · ').slice(1).join(' · ')
    .replace(/^다음을 영어로 쓰세요[.:\s]*/, '')
    .replace(/^‘(.+)’를 영어로 쓰세요\.?$/, '$1').trim();
}

export function sentenceWords(value: string): string[] {
  const words = value.trim().split(/\s+/);
  if (words.length < 2 || words.length > 12 || !/[.!?]$/.test(value) || /[가-힣]/.test(value)) return [];
  const tokens = words.map(word => word.toLowerCase());
  const cards = [];
  for (let index = 0; index < words.length; index++) {
    // Keep identical tokens distinguishable by grouping the first with its neighbor.
    if (tokens.includes(tokens[index], index + 1)) {
      cards.push(words[index] + ' ' + words[index + 1]);
      index++;
    } else {
      cards.push(words[index]);
    }
  }
  return cards.length >= 2 && new Set(cards).size === cards.length ? cards : [];
}

export function formatSourcePrompt(item: SourceQuestion, isGR: boolean): string {
  const raw = item.prompt.split(' · ').slice(1).join(' · ') || item.prompt;
  const quoted = raw.match(/["“'‘]([^"”'’]+)["”'’]/)?.[1];
  if (item.prompt.startsWith('🌱') && quoted) {
    return '뜻이 맞는 것을 골라요.\n' + quoted;
  }
  if (item.prompt.startsWith('🧩') && quoted) return 'Which word fits this meaning?\n' + quoted;
  if (item.kind === '활용영작') return '영어 한 문장으로 써 보세요.\n' + translationCue(item);
  if (/_{2,}/.test(raw)) {
    const fragment = raw.split('\n').find(line => /_{2,}/.test(line)) || raw;
    const sentence = fragment
      .replace(/^.*:\s*(?=[^:]*_{2,})/, '')
      .replace(/^(?:교재 .*?[?.]|빈칸[^.?!]*[.?!])\s*(?=.+_{2,})/, '')
      .replace(/\s*(?:Which word fits\?|빈칸에 알맞은 말은\?|알맞은 동사는\?)\s*$/, '');
    return (isGR ? 'Complete the sentence.\n' : '빈칸에 들어갈 말을 골라요.\n') + sentence.replace(/_{2,}/g, '_____');
  }
  return raw
    .replace(/^다음 문장의 뜻으로 알맞은 것은\?\s*/, '이 문장은 무슨 뜻일까요?\n')
    .replace(/^다음 단어를 올바르게 배열한 문장을 고르세요:.*$/, isGR ? 'Which sentence is in the right order?' : '단어 순서가 자연스러운 문장을 골라요.')
    .replace(/^교재의 문장 구조에 맞는 문장을 고르세요\.$/, '가장 자연스러운 문장을 골라요.')
    .replace(/^교재 내용과 일치하는 문장을 고르세요\.$/, '교재에서 배운 문장을 골라요.')
    .replace(/^지문의 중심 내용으로 가장 알맞은 것은\?$/, '이 이야기는 무엇에 관한 내용일까요?')
    .replace(/^지문에 실제로 나오는 문장은\?$/, '이야기에서 실제로 한 말이나 일은?')
    .replace(/^“(.+)”에서 (주어|본동사|동사\(동사구\))는 무엇일까요\?$/, '$2를 찾아요.\n$1');
}

export function withPassage(task: string, passage: string, isGR: boolean) {
  return passage ? [isGR ? 'Read the story.' : '이야기를 읽어요.', passage, task].join('\n\n') : task;
}

export function feedback(item: SourceQuestion) {
  return item.explanation.replace(/\s*·\s*출처:.*$/, '') || item.answer;
}
