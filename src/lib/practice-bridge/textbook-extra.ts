import { createHash } from 'node:crypto';
import type { QuizQuestion, QuizSkill } from './quiz';

export type SourceQuestion = {
  id: string; courseId: string; textbookTime: number; kind: string; prompt: string; answer: string;
  distractors: string[]; passage: string; sourceFile: string; sourcePage: string; explanation: string;
  acceptedAnswers: string[];
};

const pictureEmoji: Record<string, string> = {
  elephant: '🐘', rabbit: '🐰', monkey: '🐵', tiger: '🐯', horse: '🐴', parrot: '🦜',
  dog: '🐶', cat: '🐱', bird: '🐦', fish: '🐟', apple: '🍎', banana: '🍌',
  pencil: '✏️', book: '📖', umbrella: '☂️', bicycle: '🚲', airplane: '✈️',
  sunny: '☀️', rainy: '🌧️', snowy: '❄️', cloudy: '☁️', windy: '🌬️', foggy: '🌫️',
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

export function sourceSkill(item: SourceQuestion): QuizSkill {
  if (item.kind === '단어') return 'vocabulary';
  if (item.prompt.startsWith('🔎')) return 'story';
  return 'structure';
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

export function buildTextbookExtras(source: SourceQuestion[], original: QuizQuestion[], card: SourceQuestion): QuizQuestion[] {
  const first = source[0];
  const isGR = first.courseId.startsWith('GR');
  const prefix = 'X-' + first.courseId + '-T' + String(first.textbookTime).padStart(2, '0');
  const terms = source.flatMap(item => {
    if (!item.prompt.startsWith(isGR ? '🧩' : '🌱')) return [];
    const text = item.prompt.match(/["“'‘]([^"”'’]+)["”'’]/)?.[1];
    if (!text) return [];
    return [{ label: text, answer: item.answer }];
  });
  const pairs: typeof terms = [];
  for (const term of terms) {
    if (pairs.length === 3) break;
    if (!pairs.some(pair => pair.label === term.label || pair.answer === term.answer)) pairs.push(term);
  }

  const target = pairs.find(pair => Object.hasOwn(pictureEmoji, (isGR ? pair.answer : pair.label).toLowerCase())) || pairs.at(-1)!;
  const word = isGR ? target.answer : target.label;
  const image = pictureEmoji[word.toLowerCase()];
  const reverse = isGR ? terms.map(pair => pair.answer) : terms.map(pair => pair.label);
  const vocabSource = source.find(item => item.answer === target.answer)!;
  const otherWords = [...new Set([...reverse, ...(isGR ? vocabSource.distractors : [])])].filter(value => value !== word);
  const wordTask: QuizQuestion = otherWords.length >= 2
    ? { id: prefix + '-WORD', type: 'vocabulary', skill: 'vocabulary', keepOptions: true,
      prompt: image ? (isGR ? 'What does the picture show?' : '그림에 맞는 단어를 골라요.') + '\n' + image
        : isGR ? 'Find the word.\n' + target.label : '영어로 어떻게 말할까요?\n' + target.answer,
      options: mix([word, ...otherWords.slice(0, 3)], prefix + '-WORD'), answer: [word],
      explanation: target.label + ' → ' + target.answer }
    : { id: prefix + '-WORD', type: 'write', skill: 'vocabulary', answerMode: 'short',
      prompt: '영어로 써 보세요.\n' + target.answer, options: [], answer: [word],
      explanation: target.label + ' → ' + target.answer };

  const writing = source.filter(item => item.kind === '활용영작');
  const usedSentences = new Set(original.filter(item => item.type === 'arrange').map(item => item.answer.join(' ')));
  const cardItem = [...source.filter(item => item.kind === '문장'), ...writing].find(item => sentenceWords(item.answer).length && !usedSentences.has(item.answer)) || writing.find(item => sentenceWords(item.answer).length && !usedSentences.has(item.answer)) || card;
  const cards = sentenceWords(cardItem.answer);
  const cardCue = cardItem.kind === '활용영작' ? '\n' + translationCue(cardItem) : '';
  const gapItem = writing.find(item => item.answer !== card.answer && item.answer !== cardItem.answer) || card;
  const blankWords = gapItem.answer.trim().split(/\s+/);
  // Use a meaning cue from the same workbook row to constrain free input.
  const blankIndex = blankWords.findLastIndex(token => /[a-z]{2,}/i.test(token));
  const missing = blankWords[blankIndex].replace(/[.!?]+$/, '');
  blankWords[blankIndex] = '_____' + (blankWords[blankIndex].match(/[.!?]+$/)?.[0] || '');

  const verb = source.find(item => item.prompt.startsWith('🧱 문장 탐정') && item.prompt.includes('동사'));
  const context = source.findLast(item => item.prompt.startsWith('🔎') && item.passage && !item.prompt.includes('order')
    && !item.prompt.includes('순서') && item.distractors.length);
  let finalTask: QuizQuestion;
  if (isGR && context) {
    const prompt = formatSourcePrompt(context, true);
    finalTask = { id: prefix + '-EVIDENCE', type: 'vocabulary', skill: 'story', keepOptions: true,
      prompt: withPassage('Which line gives you the clue?\n' + prompt, context.passage, true),
      options: [], answer: [], explanation: '' };
    const lines = storyLines(context.passage);
    const cue = context.answer.toLowerCase().replace(/[.!?]+$/, '');
    const evidence = lines.find(line => line.toLowerCase().includes(cue));
    const distractors = lines.filter(line => !line.toLowerCase().includes(cue));
    if (evidence && distractors.length >= 2) {
      finalTask.options = mix([evidence, ...distractors.slice(0, 2)], finalTask.id);
      finalTask.answer = [evidence];
      finalTask.explanation = evidence;
    }
  } else if (conversation(card)) {
    finalTask = { id: prefix + '-SCENE', type: 'vocabulary', skill: 'structure', keepOptions: true,
      prompt: conversation(card),
      options: mix([card.answer, ...sceneDistractors(card.answer)], prefix + '-SCENE'),
      answer: [card.answer], explanation: translationCue(card) + ' → ' + card.answer };
  } else if (verb) {
    const [head, sentence = ''] = formatSourcePrompt(verb, false).split('\n');
    finalTask = { id: prefix + '-STRUCT', type: 'write', skill: 'structure', answerMode: 'short',
      prompt: head.replace('찾아요.', '써 보세요.') + '\n' + sentence,
      options: [], answer: [verb.answer], explanation: '동사: ' + verb.answer };
  } else {
    finalTask = { id: prefix + '-SCENE', type: 'write', skill: 'structure', answerMode: 'sentence',
      prompt: formatSourcePrompt(card, isGR), options: [], answer: [card.answer],
      acceptedAnswers: card.acceptedAnswers, explanation: card.answer };
  }
  if (!finalTask.answer.length) {
    const sentence = writing.at(-1)!;
    finalTask = { id: prefix + '-SCENE', type: 'vocabulary', skill: 'story', keepOptions: true,
      prompt: 'Which line matches this moment?\n' + translationCue(sentence),
      options: mix([sentence.answer, ...writing.filter(item => item.answer !== sentence.answer).map(item => item.answer),
        ...storyLines(context?.passage || '').filter(line => line !== sentence.answer)].filter((line, index, list) => list.indexOf(line) === index).slice(0, 3), prefix + '-SCENE'),
      answer: [sentence.answer], explanation: sentence.answer };
  }

  return [
    { id: prefix + '-MATCH', type: 'match', skill: 'vocabulary',
      prompt: isGR ? 'Match each meaning to its word.' : '영어와 뜻을 짝지어요.',
      matchLabels: pairs.map(pair => pair.label), options: mix(pairs.map(pair => pair.answer), prefix + '-MATCH'),
      answer: pairs.map(pair => pair.answer), explanation: pairs.map(pair => pair.label + ' → ' + pair.answer).join('\n') },
    wordTask,
    { id: prefix + '-CARD', type: 'arrange', skill: 'structure',
      prompt: (isGR ? 'Build the sentence.' : '단어 카드로 문장을 만들어요.') + cardCue,
      options: mix(cards, prefix + '-CARD'), answer: cards, explanation: cardItem.answer },
    { id: prefix + '-GAP', type: 'write', skill: 'structure', answerMode: 'short',
      prompt: '빈칸에 한 단어를 써 보세요.\n' + translationCue(gapItem) + '\n' + blankWords.join(' '),
      options: [], answer: [missing], explanation: gapItem.answer },
    finalTask,
  ];
}

function sceneDistractors(answer: string) {
  if (/^Can I (use|borrow) /i.test(answer)) return ['Can I help you?', 'Can I sit here?'];
  if (/^What time do you /i.test(answer)) return ['Where do you go?', 'Who do you go with?'];
  if (/^Where do you live/i.test(answer)) return ['Where are you going?', 'Where do you study?'];
  if (/^How many /i.test(answer)) return ['How much is it?', 'Which one is yours?'];
  return ['How are you feeling?', 'How was your day?'];
}

export function grammarEditor(rows: SourceQuestion[], id: string, seen: Set<string>, isGR: boolean): QuizQuestion | undefined {
  const replacements: Record<string, string> = { is: 'are', are: 'is', am: 'are', was: 'were', were: 'was',
    has: 'have', have: 'has', does: 'do', do: 'does' };
  const eligible = rows.filter(item => item.kind === '활용영작' || item.kind === '문장');
  for (const item of eligible) {
    if (!/^(?:I|[Hh]e|[Ss]he|[Ii]t|[Ww]e|[Tt]hey|[Yy]ou) (?:is|are|am|was|were|has|have|does|do) /u.test(item.answer)) continue;
    const words = item.answer.split(/\s+/);
    if (words.length < 3 || !/[.!]$/.test(item.answer) || /[가-힣]/.test(item.answer)) continue;
    const [subject, verb, ...rest] = words;
    const tail = rest.join(' ');
    const incorrect = subject + ' ' + replacements[verb] + ' ' + tail;
    if (seen.has(incorrect)) continue;
    seen.add(incorrect);
    return { id, type: 'vocabulary', skill: 'structure', keepOptions: true,
      prompt: (isGR ? 'Which part needs fixing?' : '틀린 부분을 찾아요.') + '\n' + incorrect,
      options: mix([subject, replacements[verb], tail], id), answer: [replacements[verb]],
      explanation: replacements[verb] + ' → ' + verb + '\n' + item.answer };
  }
}

function conversation({ answer }: SourceQuestion) {
  if (/^Can I (use|borrow) /i.test(answer)) return '친구의 물건을 빌리고 싶어요. 어떻게 물어볼까요?';
  if (/^What time do you /i.test(answer)) return '친구가 몇 시에 하는지 궁금해요. 시간을 물어봐요.';
  if (/^Where do you live/i.test(answer)) return '새 친구와 이야기 중이에요. 어디에 사는지 물어봐요.';
  if (/^How many .+ are there/i.test(answer)) return '몇 개인지 궁금해요. 친구에게 물어봐요.';
  if (/^How[’']s the weather/i.test(answer)) return '친구가 밖에서 돌아왔어요. 날씨가 어떤지 물어봐요.';
  return '';
}

export function storyLines(passage: string): string[] {
  return [...new Set(passage.replace(/\n/g, ' ').split(/(?<=[.!?])\s+/)
    .map(sentence => sentence.trim()).filter(sentence => sentence.split(/\s+/).length >= 3 && sentence.length <= 170))];
}
