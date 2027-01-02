import { createHash } from 'node:crypto';
import type { QuizLesson, QuizQuestion, QuizSkill } from './quiz';
import { structureFeedback, type Pair } from './lesson-missions';
import { repeatPartner, repeatStages } from './repeat-courses';
import { mix, sentenceWords } from './textbook-extra';
import { textbookCourseName } from './textbook-labels';
import { workbookMaterial } from './workbook-lessons';

const WORDS = 6;
const SENTENCES = 4;
const spaced = (text: string) => ' ' + text.toLowerCase().replace(/[^a-z' -]+/g, ' ') + ' ';

function distinct(rows: Pair[]) {
  const seen = new Set<string>();
  return rows.filter(row => {
    const keys = [row.english.toLowerCase(), row.meaning];
    if (keys.some(key => seen.has(key))) return false;
    keys.forEach(key => seen.add(key));
    return true;
  });
}

const alternate = (lists: Pair[][]) => Array.from({ length: Math.max(0, ...lists.map(list => list.length)) },
  (_, index) => lists.flatMap(list => list[index] ? [list[index]] : [])).flat();

/** Words and sentences of this TIME and of the same TIME in the paired book, then earlier TIMEs if that is too little. */
function pools(courseId: string, time: number) {
  const partner = repeatPartner(courseId);
  const words: Pair[][] = [], lines: Pair[][] = [];
  const nearby = Array.from({ length: 36 }, (_, index) => index + 1).sort((a, b) =>
    Math.abs(a - time) + (a > time ? 0.5 : 0) - Math.abs(b - time) - (b > time ? 0.5 : 0));
  for (const other of nearby) {
    const books = [courseId, partner].map(course => course ? workbookMaterial(course, other) : undefined);
    words.push(alternate(books.map(book => (book?.[0] ?? []).map(([english, meaning, , korean]) => ({ english, meaning: korean || meaning })))));
    lines.push(alternate(books.map(book => (book?.[1] ?? []).map(([english, meaning]) => ({ english, meaning }))
      .filter(line => /[가-힣]/.test(line.meaning) && line.meaning.length <= 60 && sentenceWords(line.english).length >= 3))));
    const found = { words: distinct(words.flat()).slice(0, 4 * WORDS), lines: distinct(lines.flat()).slice(0, 4 * SENTENCES) };
    if (found.words.length >= 2 * WORDS && found.lines.length >= 2 * SENTENCES) return found;
  }
  return null;
}

/** How many different sets a TIME has before the first one comes back. */
export function repeatRounds(courseId: string, time: number) {
  const pool = pools(courseId, time);
  return pool ? Math.max(Math.ceil(pool.words.length / WORDS), Math.ceil(pool.lines.length / SENTENCES)) : 0;
}

/** One set of six words and four sentences, each asked again in several ways. The next round moves on to the next set. */
export function buildRepeatLesson(courseId: string, time: number, played: number): QuizLesson | null {
  const pool = pools(courseId, time);
  if (!pool) return null;
  const round = played % repeatRounds(courseId, time);
  const seed = `${courseId}-${time}-repeat-${round}-`;
  const turn = (rows: Pair[], size: number) => Array.from({ length: size }, (_, index) => rows[(round * size + index) % rows.length]);
  const words = turn(pool.words, WORDS);
  const lines = turn(pool.lines, SENTENCES);

  function choice(id: string, skill: QuizSkill, prompt: string, answer: string, wrong: string[], explanation: string): QuizQuestion {
    const others = [...new Set(wrong)].filter(option => option.toLowerCase() !== answer.toLowerCase()).slice(0, 2);
    return { id: seed + id, type: 'vocabulary', keepOptions: true, skill, prompt, answer: [answer], options: mix([answer, ...others], seed + id), explanation };
  }
  function wordNote(word: Pair) {
    const example = pool!.lines.find(line => spaced(line.english).includes(` ${word.english.toLowerCase()} `));
    return `‘${word.english}’의 뜻은 ‘${word.meaning}’예요.` + (example ? `\n${example.english} → ${example.meaning}` : ' 소리 내어 한 번 더 읽어 봐요.');
  }
  const others = (word: Pair, id: string) => mix([...words, ...pool.words.filter(row => !words.includes(row)).slice(0, 4)].filter(row => row !== word), seed + id);

  const pairs = words.slice(3);
  const meet: QuizQuestion[] = [
    ...words.slice(0, 3).map((word, index) => choice('meet-' + index, 'vocabulary', '어떤 뜻일까요?\n' + word.english, word.meaning,
      others(word, 'meet-' + index).map(row => row.meaning), wordNote(word))),
    { id: seed + 'pairs', type: 'match', skill: 'vocabulary', prompt: '단어와 뜻을 연결해요.', matchLabels: pairs.map(word => word.english),
      answer: pairs.map(word => word.meaning), options: mix(pairs.map(word => word.meaning), seed + 'pairs'), explanation: pairs.map(wordNote).join('\n') },
  ];
  // Short words met a moment ago are spelled; the others are picked.
  const spelled = words.filter(word => /^[a-z]{3,7}$/.test(word.english)).slice(0, 2);
  const again = mix(words, seed + 'again').map((word, index): QuizQuestion => spelled.includes(word)
    ? { id: seed + 'again-' + index, type: 'write', skill: 'vocabulary', answerMode: 'short', options: [], answer: [word.english], explanation: wordNote(word),
      prompt: `뜻을 읽고 영어 단어를 완성해요.\n${word.meaning}\n글자를 모두 사용해요.  ${mix([...word.english], seed + word.english).join(' · ')}` }
    : choice('again-' + index, 'vocabulary', '어떤 영어 표현일까요?\n' + word.meaning, word.english, others(word, 'again-' + index).map(row => row.english), wordNote(word)));

  const sameWords = (line: Pair) => (other: Pair) => spaced(other.english).split(' ').filter(word => word && spaced(line.english).includes(` ${word} `)).length;
  const understand = lines.map((line, index) => {
    const close = pool.lines.filter(other => other !== line).sort((a, b) => sameWords(line)(b) - sameWords(line)(a));
    return index % 2
      ? choice('mean-' + index, 'structure', '같은 뜻의 영어 문장을 골라요.\n' + line.meaning, line.english, close.map(other => other.english), structureFeedback(line))
      : choice('mean-' + index, 'structure', '이 문장은 무슨 뜻일까요?\n' + line.english, line.meaning, close.map(other => other.meaning), structureFeedback(line));
  });
  const singles = pool.words.map(word => word.english).filter(word => /^[a-z]{2,}$/.test(word));
  const fill = mix(lines, seed + 'fill').map((line, index) => {
    const tokens = line.english.split(' ').map(token => token.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, ''));
    const usable = tokens.slice(1).filter(token => /^[a-z]{2,}$/.test(token) && tokens.filter(other => other.toLowerCase() === token).length === 1);
    // A word of the list if the sentence has one, otherwise its longest word.
    const key = usable.find(token => singles.includes(token)) ?? [...usable].sort((a, b) => b.length - a.length)[0] ?? tokens.at(-1)!;
    const at = tokens.lastIndexOf(key);
    const gap = line.english.split(' ').map((part, position) => position === at ? part.replace(key, '_____') : part).join(' ');
    return choice('fill-' + index, 'structure', `빈칸에 맞는 단어를 골라요.\n${line.meaning}\n${gap}`, key,
      // Lists made of phrases leave few single words, so words of the other sentences stand in.
      [...mix(singles, seed + 'fill-' + index), ...mix(pool.lines.flatMap(other => other.english.match(/\b[a-z]{3,}\b/g) ?? []), seed + 'more-' + index)]
        .filter(word => !tokens.includes(word)), structureFeedback(line));
  });
  const build = mix(lines, seed + 'build').map((line, index): QuizQuestion => {
    const cards = sentenceWords(line.english);
    return { id: seed + 'build-' + index, type: 'arrange', skill: 'structure', prompt: '카드를 옮겨 문장을 완성해요.\n' + line.meaning,
      options: mix(cards, seed + 'build-' + index), answer: cards, explanation: structureFeedback(line) };
  });

  const questions = [...meet, ...again, ...understand, ...fill, ...build];
  const stageSizes = repeatStages.map(stage => stage.size);
  const stageDifficulties = repeatStages.map(() => 'standard' as const);
  const version = 'practice-' + createHash('sha256').update(JSON.stringify({ seed, stageSizes, questions })).digest('hex').slice(0, 20);
  const name = textbookCourseName(courseId);
  const lessonId = `교재 TIME ${String(time).padStart(2, '0')} 반복`;
  const partner = repeatPartner(courseId);
  return { course_id: name, lesson_id: lessonId, title: `${name} · ${lessonId}`, version, stageSizes, stageNames: repeatStages.map(stage => stage.name), stageDifficulties,
    content_notice: `${partner ? `${name} + ${textbookCourseName(partner)} · ` : ''}${round + 1}번째 묶음 (모두 ${repeatRounds(courseId, time)}묶음)`,
    vocabulary: [], sentences: [], questions, audioFiles: {} };
}
