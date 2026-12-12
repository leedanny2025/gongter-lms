import type { QuizQuestion, QuizSkill } from './quiz';
import { mix, sentenceWords } from './textbook-extra';
import type { TextbookDifficulty } from './textbook-settings';
import basic1 from './workbook/basic1.json';
import basic2 from './workbook/basic2.json';
import basic3 from './workbook/basic3.json';
import intermediate1 from './workbook/intermediate1.json';
import intermediate2 from './workbook/intermediate2.json';
import intermediate3 from './workbook/intermediate3.json';
import intermediate4 from './workbook/intermediate4.json';

type Course = Record<string, string[][][]>;
const books: Record<string, Course> = {
  BASIC1: basic1, BASIC2: basic2, BASIC3: basic3,
  INTERMEDIATE1: intermediate1, INTERMEDIATE2: intermediate2,
  INTERMEDIATE3: intermediate3, INTERMEDIATE4: intermediate4,
};

export function workbookTimes(): Record<string, number[]> {
  return Object.fromEntries(Object.entries(books).flatMap(([book, lessons]) => {
    const times = Object.keys(lessons).map(Number).filter(time => workbookActivities(book, time, []).length === 20);
    return times.length ? [[book, times]] : [];
  }));
}

const unique = (values: string[]) => [...new Set(values)];
const korean = /[가-힣]/;
const forms: string[][] = [
  ['am', 'is', 'are'], ['was', 'were', 'be'], ['has', 'have', 'having'],
  ['does', 'do', 'doing'], ['can', 'cans', 'canning'],
];
const contractions = (line: string) => line.replace(/^I am\b/, "I'm")
  .replace(/^(It|He|She|What|Who) is\b/, "$1's")
  .replace(/^(You|We|They) are\b/, "$1're")
  .replace(/\bcannot\b/, "can't").replace(/\bdoes not\b/, "doesn't").replace(/\bdo not\b/, "don't");

export function workbookActivities(courseId: string, time: number, levels: TextbookDifficulty[]): QuizQuestion[] {
  const data = books[courseId]?.[time];
  if (!data) return [];
  const [words, lines] = data;
  const stem = courseId + '-T' + String(time).padStart(2, '0') + '-';
  const choice = (slug: string, skill: QuizSkill, prompt: string, answer: string, alternatives: string[], explanation: string): QuizQuestion => ({
    id: stem + slug, type: 'vocabulary', keepOptions: true, skill, prompt, answer: [answer],
    options: mix([answer, ...unique(alternatives).filter(value => value !== answer).slice(0, 2)], stem + slug),
    explanation,
  });
  const short = (slug: string, skill: QuizSkill, prompt: string, answer: string, explanation: string): QuizQuestion => ({
    id: stem + slug, type: 'write', answerMode: 'short', skill, prompt, options: [], answer: [answer], explanation,
  });

  const vocabulary = words.map(([word, gloss], index) => choice('word-' + index, 'vocabulary',
    '뜻을 골라요.\n' + word, gloss, words.map(row => row[1]), word + ' → ' + gloss));
  const reverse = words.map(([word, gloss], index) => choice('reverse-' + index, 'vocabulary',
    '뜻에 맞는 영어를 골라요.\n' + gloss, word, words.filter(row => row[1] !== gloss).map(row => row[0]), gloss + ' → ' + word));
  const pairs = words.filter((row, index) => words.findIndex(other => other[1] === row[1]) === index).slice(0, 3);
  const matching: QuizQuestion = { id: stem + 'match', type: 'match', skill: 'vocabulary',
    prompt: '단어와 뜻을 짝지어요.', matchLabels: pairs.map(row => row[0]), answer: pairs.map(row => row[1]),
    options: mix(pairs.map(row => row[1]), stem + 'match'),
    explanation: pairs.map(([word, gloss]) => word + ' → ' + gloss).join('\n') };
  const typedWords = words.map(([word, gloss], index) => short('spell-' + index, 'vocabulary',
    '뜻에 맞는 영어 단어나 표현을 써 보세요.\n' + gloss, word, gloss + ' → ' + word));
  const cards: QuizQuestion[] = lines.flatMap(([english, gloss], index) => {
    const answer = sentenceWords(english);
    if (answer.length < 3 || !korean.test(gloss)) return [];
    return [{ id: stem + 'order-' + index, type: 'arrange', skill: 'structure',
      prompt: '단어 카드로 문장을 만들어요.\n' + gloss, answer,
      options: mix(answer, stem + 'order-' + index), explanation: english + ' → ' + gloss }];
  });
  const bilingual = lines.filter(row => korean.test(row[1]) && row[1].length <= 120);
  const meanings = bilingual.flatMap(([english, gloss], index) => {
    const distractors = unique(bilingual.filter(row => row[0] !== english && row[1] !== gloss).map(row => row[1]));
    return distractors.length < 2 ? [] : [choice('meaning-' + index, 'structure',
      '문장의 뜻을 골라요.\n' + english, gloss, distractors, english + ' → ' + gloss)];
  });
  const writing: QuizQuestion[] = bilingual.map(([english, gloss], index) => ({
    id: stem + 'write-' + index, type: 'write', answerMode: 'sentence', skill: 'structure',
    prompt: '교재에서 배운 표현으로 써 보세요.\n' + gloss, options: [], answer: [english],
    acceptedAnswers: unique([contractions(english)]).filter(answer => answer !== english), explanation: english,
  }));

  const grammar = lines.flatMap(([english, gloss], index) => {
    const words = english.split(' ');
    const target = words.findIndex((word, i) => i > 0 && i < words.length - 1 && forms.some(group => group.includes(word)));
    if (target < 1) return [];
    const answer = words[target];
    const variants = forms.find(group => group.includes(answer))!;
    // Use examples with an explicit meaning cue, so an alternative tense cannot tell a different valid story.
    if (!korean.test(gloss) && !['am', 'is', 'are'].includes(answer)) return [];
    const cue = words.map((word, i) => i === target ? '_____' : word).join(' ');
    const prompt = '문장에 알맞은 형태를 골라요.\n' + (korean.test(gloss) ? gloss + '\n' : '') + cue;
    return [choice('form-' + index, 'structure', prompt, answer, variants, english)];
  });

  const terms = [...vocabulary, ...reverse].filter(q => q.options.length === 3);
  if (terms.length < 9 || pairs.length < 3 || cards.length < 2 || !writing.length) return [];
  const sentenceChoices = [...grammar, ...meanings];
  if (sentenceChoices.length < 5) return [];

  const pick = <T>(values: T[], count: number) => values.splice(0, count);
  // Choose the longest, independently translated line for the final writing mission.
  const finalWrite = [...writing].sort((a, b) => b.answer[0].length - a.answer[0].length)[0];
  const extraWrite = writing.find(item => item.id !== finalWrite.id) || finalWrite;
  const opening = pick(terms, 4);
  const structures = pick(sentenceChoices, 5);
  const gapChoice = grammar.find(item => !structures.includes(item));
  const gap = gapChoice
    ? short('gap', 'structure', gapChoice.prompt.replace('골라요.', '써 보세요.'), gapChoice.answer[0], gapChoice.explanation)
    : typedWords[0];
  const firstGap = levels[1] === 'easy' && gapChoice
    ? { ...gapChoice, id: stem + 'gap-easy' }
    : gap;
  const staged = [
    [opening[0], matching, opening[1], opening[2], opening[3]],
    [structures[0], cards[0], structures[1], firstGap, terms.shift()!],
    [structures[2], terms.shift()!, cards[1], structures[3], typedWords[1]],
    [structures[4], terms.shift()!, levels[3] === 'challenge' ? extraWrite : terms.shift()!,
      finalWrite, terms.shift() || typedWords[2]],
  ];
  return staged.flat();
}

export function workbookTopic(courseId: string, time: number): string {
  return books[courseId]?.[time]?.[2]?.[0]?.[0] || '';
}
