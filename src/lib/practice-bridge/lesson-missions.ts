import scenes from './practice-scenes.json';
import type { QuizQuestion, QuizSkill } from './quiz';
import { mix, sentenceWords, withPassage, formatSourcePrompt, feedback, type SourceQuestion } from './textbook-extra';
import type { TextbookDifficulty } from './textbook-settings';

export type Pair = { english: string; meaning: string; alternatives?: string[]; accepted?: string[] };

function distinct(rows: Pair[]) {
  return rows.filter((row, index) => row.english && row.meaning &&
    !rows.slice(0, index).some(other => other.english.toLowerCase() === row.english.toLowerCase() || other.meaning === row.meaning));
}

function chooseScene(terms: Pair[], lines: Pair[], seed: string) {
  const words = terms.map(term => term.english.toLowerCase().replace(/\(s\)$/, ''));
  const text = ' ' + lines.map(line => line.english.toLowerCase()).join(' ').replace(/[^a-z' ]+/g, ' ') + ' ';
  const score = (scene: typeof scenes[number]) => scene.tags.reduce((sum, tag) => {
    const index = words.indexOf(tag.toLowerCase());
    return sum + (index >= 0 ? 12 + 2 / (index + 1) : 0) + (text.includes(' ' + tag.toLowerCase() + ' ') ? 1 : 0);
  }, 0);
  return mix(scenes, seed).map(scene => ({ scene, rank: score(scene) })).sort((a, b) => b.rank - a.rank)[0].scene;
}

function structureFeedback(line: Pair) {
  const simple = line.english.match(/^(I|You|We|They|He|She|It) (am|are|is|was|were|have|has|like|likes|play|plays|need|needs|want|wants|see|sees|visit|visits|feel|feels|go|goes)\b/i);
  const base = line.english + '\n' + line.meaning;
  return simple ? base + '\n주어 ' + simple[1] + ' · 동사 ' + simple[2] : base;
}

export function buildMissions(courseId: string, time: number, levels: TextbookDifficulty[], terms: Pair[], lines: Pair[], readings: SourceQuestion[]) {
  const gr = courseId.startsWith('GR');
  const seed = courseId + '-' + time + '-';
  const scene = chooseScene(terms, lines, seed);
  const [keyWord, korean, definition, ...otherWords] = scene.word;
  const passage = scene.story.replace(/[{}]/g, '');
  const sceneWord = { english: keyWord, meaning: gr ? definition : korean };
  const vocabulary = distinct([...terms, sceneWord]);
  const sceneLines = scene.usage.map(([template, meaning]) => {
    const [key, ...wrong] = template.match(/\[([^\]]+)\]/)![1].split('/');
    return { english: template.replace(/\[[^\]]+\]/, key), meaning, gap: template.replace(/\[[^\]]+\]/, '_____'), key, wrong };
  });
  const examples = distinct([...lines, ...sceneLines]);

  function choice(id: string, stage: number, skill: QuizSkill, prompt: string, answer: string, wrong: string[], explanation: string): QuizQuestion {
    const count = { easy: 2, standard: 3, challenge: 4 }[levels[stage]];
    const alternatives = [...new Set(wrong)].filter(option => option && option.toLowerCase() !== answer.toLowerCase()).slice(0, count - 1);
    return { id: seed + id, type: 'vocabulary', keepOptions: true, skill, prompt, answer: [answer],
      options: mix([answer, ...alternatives], seed + id), explanation };
  }

  function wordQuestion(term: Pair, id: string, reverse = false) {
    const findEnglish = gr || reverse;
    const prompt = findEnglish ? (gr ? 'Which expression fits?':'어떤 영어 표현일까요?') + '\n' + term.meaning : '어떤 뜻일까요?\n' + term.english;
    const column = findEnglish ? 'english' : 'meaning';
    const distractors = [...(reverse && !gr ? [] : term.alternatives || []), ...(findEnglish && term === sceneWord ? otherWords : []), ...vocabulary.filter(row => row !== term).map(row => row[column])];
    return choice(id, 0, 'vocabulary', prompt, term[column], distractors, term.english + ' → ' + term.meaning);
  }

  const pairRows = distinct([...terms.slice(2), terms[0], sceneWord, terms[1]]).slice(0, levels[0] === 'easy' ? 2 : 3);
  const labels = pairRows.map(row => gr ? row.meaning : row.english);
  const answers = pairRows.map(row => gr ? row.english : row.meaning);
  const match: QuizQuestion = { id: seed + 'pairs', type: 'match', skill: 'vocabulary', prompt: gr ? 'Match each word to its meaning.' : '단어와 뜻을 연결해요.',
    matchLabels: labels, answer: answers, options: mix(answers, seed + 'pairs'), explanation: pairRows.map(row => row.english + ' → ' + row.meaning).join('\n') };
  const meaning = [wordQuestion(terms[0], 'word-1'), match, wordQuestion(terms[1], 'word-2'), wordQuestion(sceneWord, 'story-word', true)];

  function spelling(id: string, skill: QuizSkill, task: string, key: string, explanation: string): QuizQuestion {
    const letters = key.split(' ').map(word => mix([...word], seed + id + word).join(' · ')).join(' / ');
    return { id: seed + id, type: 'write', skill, answerMode: 'short', prompt: task + '\n글자를 모두 사용해요.  ' + letters,
      options: [], answer: [key], explanation };
  }
  const usage = sceneLines.map((line, index) => {
    const prompt = line.meaning + '\n' + line.gap;
    if (index === 2 && levels[1] !== 'easy') return spelling('use-' + index, 'vocabulary', prompt, line.key, line.english);
    return choice('use-' + index, 1, 'vocabulary', '잘 어울리는 말을 골라요.\n' + prompt, line.key, line.wrong, line.english);
  });

  // Reuse the book's phrase in a new task when its Korean cue pins down the missing word.
  const phraseStart = /\b(play(?:s|ed)?|rid(?:e|es|ing)|rode|take(?:s)?|took|borrow(?:s|ed)?|wash(?:es|ed)?|do(?:es)?|mak(?:e|es)|made|wear(?:s)?|wore|visit(?:s|ed)?|eat(?:s)?|ate|drink(?:s)?|drank|brush(?:es|ed)?|listen(?:s|ed)?|put(?:s)?|pick(?:s|ed)?|catch(?:es)?|caught) (?!(?:not|you|we|they|he|she|it|I)\b)[a-z]/i;
  const bookPhrase = lines.find(line => phraseStart.test(line.english) && !/^(?:do|does) /i.test(line.english));
  if (bookPhrase && levels[1] !== 'easy') {
    const hit = bookPhrase.english.match(phraseStart)!;
    const gap = bookPhrase.english.slice(0, hit.index) + '_____' + bookPhrase.english.slice(hit.index! + hit[1].length);
    usage[2] = spelling('book-use', 'vocabulary', bookPhrase.meaning + '\n' + gap, hit[1], bookPhrase.english);
  }

  function reading(index: number, stage: number) {
    const [en, ko, ...choices] = scene.reading[index];
    const options = choices.map(value => value.split('~')[gr ? 0 : 1]);
    return choice('read-' + index, stage, index === 0 ? 'vocabulary' : 'story', withPassage(gr ? en : ko, passage, gr),
      options[0], options.slice(1), (gr ? en : ko) + '\n' + options[0]);
  }
  const hiddenWord = scene.story.replace(/\{[^}]+\}/, '_____');
  const wordInStory = [
    levels[2] === 'challenge' ? spelling('context-word', 'vocabulary', withPassage('빈칸에 들어갈 표현을 써요.', hiddenWord, gr), keyWord, passage)
      : choice('context-word', 2, 'vocabulary', withPassage(gr ? 'Which expression fits the blank?' : '이야기의 빈칸에 어울리는 표현은?', hiddenWord, gr), keyWord, otherWords, passage),
    reading(0, 2),
  ];

  const sentenceMeanings = examples.slice(0, 4).map((line, i) => {
    const toEnglish = i % 2 === 1;
    const field = toEnglish ? 'english' : 'meaning';
    const words = (value: string) => value.toLowerCase().match(/[a-z]+/g) || [];
    const reference = new Set(words(line.english));
    const overlap = (other: Pair) => words(other.english).filter(word => reference.has(word)).length / Math.max(reference.size, words(other.english).length);
    const alternatives = examples.filter(other => other !== line).sort((a, b) => overlap(b) - overlap(a));
    return choice('interpret-' + i, 3, 'structure', (toEnglish ? '같은 뜻의 영어 문장을 골라요.\n' + line.meaning : '이 문장은 무슨 뜻일까요?\n' + line.english),
      line[field], alternatives.map(other => other[field]), line.english + '\n' + line.meaning);
  });

  const orderable = examples.filter(line => sentenceWords(line.english).length >= 2);
  // Revisit two familiar sentences, then transfer the pattern to fresh book examples when available.
  const candidates = [...orderable.slice(0, 2), ...orderable.slice(4), ...orderable.slice(2, 4)];
  const order = candidates.slice(0, 4).map((line, index): QuizQuestion => {
    const id = seed + 'build-' + index;
    if (index === 3 && levels[4] === 'challenge') {
      return { id, type: 'write', answerMode: 'sentence', skill: 'structure', prompt: '배운 표현으로 한 문장을 써요.\n' + line.meaning,
        options: [], answer: [line.english], acceptedAnswers: [...(line.accepted || []), line.english.replace(/\b(I am|[Yy]ou are|[Ww]e are|[Tt]hey are|[Hh]e is|[Ss]he is|[Ii]t is|[Ww]ho is|[Ww]hat is|[Hh]ow is)\b/g, value => value.replace(' am', "'m").replace(' are', "'re").replace(' is', "'s"))], explanation: line.english };
    }
    const cards = sentenceWords(line.english);
    const answer = levels[4] === 'easy' && cards.length >= 5
      ? cards.reduce<string[]>((chunks, word, i) => { if (i % 2) chunks[chunks.length - 1] += ' ' + word; else chunks.push(word); return chunks; }, [])
      : cards;
    return { id, type: 'arrange', skill: 'structure', prompt: '카드를 옮겨 문장을 완성해요.\n' + line.meaning,
      options: mix(answer, id), answer, explanation: structureFeedback(line) };
  });
  const bookReading = readings.find(row => row.passage && row.distractors.length >= 2 && row.prompt.startsWith('🔎') && !/story order|순서/i.test(row.prompt));
  const last = bookReading
    ? choice('book-reading', 5, 'story', withPassage(formatSourcePrompt(bookReading, gr), bookReading.passage, gr),
      bookReading.answer, bookReading.distractors, feedback(bookReading))
    : choice('story-title', 5, 'story', withPassage(gr ? 'Which title fits best?' : '어떤 제목이 가장 잘 어울릴까요?', passage, gr),
      scene.title, mix(scenes.filter(other => other !== scene).map(other => other.title), seed + 'titles'), scene.title);
  return [...meaning, ...usage, ...wordInStory, ...sentenceMeanings, ...order, reading(1, 5), reading(2, 5), last];
}
