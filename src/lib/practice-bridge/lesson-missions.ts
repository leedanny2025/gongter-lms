import scenes from './practice-scenes.json';
import type { QuizQuestion, QuizSkill } from './quiz';
import { mix, sentenceWords, withPassage, formatSourcePrompt, feedback, type SourceQuestion } from './textbook-extra';
import type { TextbookDifficulty } from './textbook-settings';

export type Pair = { english: string; meaning: string; korean?: string; alternatives?: string[]; accepted?: string[] };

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

export function structureFeedback(line: Pair) {
  const simple = line.english.match(/^(I|You|We|They|He|She|It) (am|are|is|was|were|have|has|like|likes|play|plays|need|needs|want|wants|see|sees|visit|visits|feel|feels|go|goes)\b/i);
  const words = line.english;
  const clause = simple ? '‘' + simple[1] + '’가 주어이고 그 뒤의 ‘' + simple[2] + '’가 동사예요.' : '';
  const cues: [RegExp, string][] = [
    [/^how many\b/i, 'How many 다음에 나오는 대상의 개수를 묻는 문장이에요.'],
    [/^what time\b/i, 'What time은 몇 시인지 묻는 표현이에요.'],
    [/^what colou?r\b/i, 'What color는 색깔을 묻는 표현이에요.'],
    [/^how often\b/i, 'How often은 얼마나 자주 하는지 묻는 표현이에요.'],
    [/^where\b/i, 'Where로 시작하므로 장소를 묻고 있어요.'],
    [/^who(?:\b|’)/i, 'Who로 시작하므로 어떤 사람인지 묻고 있어요.'],
    [/^can I\b/i, 'Can I로 시작하면 내가 어떤 일을 해도 되는지 물어볼 수 있어요.'],
    [/^(?:do|does|did|is|are|can) .+\?$/i, '동사를 앞으로 보내서 상대가 예 또는 아니요로 답할 수 있는 질문을 만들었어요.'],
    [/\b(?:not|never|can['’]t|don['’]t|doesn['’]t)\b/i, '부정 표현이 들어 있어요. 해석할 때 하지 않거나 그렇지 않다는 뜻을 살려요.'],
    [/\bthere (?:is|are)\b/i, 'There is와 There are는 뒤에 나오는 대상이 있다고 말할 때 써요.'],
    [/^let['’]s\b/i, 'Let’s로 시작하면 상대에게 같이 하자고 제안하는 말이에요.'],
  ];
  const cue = cues.find(([pattern]) => pattern.test(words))?.[1] || clause;
  return [words + ' → ' + line.meaning, cue].filter(Boolean).join('\n');
}

// "I am fine." is as right as "I'm fine."
function fullForms(text: string) {
  return text.replace(/\b([Cc])an't\b/g, '$1annot').replace(/n't\b/g, ' not').replace(/\b([Ll])et's\b/g, '$1et us').replace(/\bI'm\b/g, 'I am')
    .replace(/'re\b/g, ' are').replace(/'ll\b/g, ' will').replace(/\b(it|he|she|that|what|where|who|how|there|here)'s\b/gi, '$1 is');
}

export function buildMissions(courseId: string, time: number, levels: TextbookDifficulty[], terms: Pair[], lines: Pair[], readings: SourceQuestion[]) {
  const gr = courseId.startsWith('GR');
  const seed = courseId + '-' + time + '-';
  const scene = chooseScene(terms, lines, seed);
  const [keyWord, korean, definition, ...otherWords] = scene.word;
  const passage = scene.story.replace(/[{}]/g, '');
  const sceneWord = { english: keyWord, meaning: gr ? definition : korean };
  const extraTerms = scene.extraWords.map(word => ({ english: word.english, meaning: gr ? word.definition : word.korean }));
  const vocabulary = distinct([...terms, sceneWord, ...extraTerms]);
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

  function wordFeedback(term: Pair) {
    const gloss = '‘' + term.english + '’의 뜻은 ‘' + (term.korean || term.meaning) + '’예요.';
    const extra = scene.extraWords.find(word => word.english === term.english);
    if (extra) return gloss + '\n' + extra.gap.replace('___', extra.english) + ' → ' + extra.translation;
    if (term.english === keyWord) return gloss + '\n' + scene.transfer[3];
    const example = lines.find(line => (' ' + line.english.toLowerCase().replace(/[.!?,]/g, '') + ' ').includes(' ' + term.english.toLowerCase() + ' '));
    if (example) return gloss + '\n' + example.english + ' → ' + example.meaning;
    const contrast = vocabulary.find(other => other.english !== term.english && other.meaning !== term.meaning);
    return contrast ? gloss + ' 함께 배운 ' + contrast.english + '의 뜻은 ‘' + contrast.meaning + '’예요.' : gloss;
  }

  function wordQuestion(term: Pair, id: string, reverse = false) {
    const findEnglish = gr || reverse;
    const prompt = findEnglish ? (gr ? 'Which expression fits?':'어떤 영어 표현일까요?') + '\n' + term.meaning : '어떤 뜻일까요?\n' + term.english;
    const column = findEnglish ? 'english' : 'meaning';
    const distractors = [...(reverse && !gr ? [] : term.alternatives || []), ...(findEnglish && term === sceneWord ? otherWords : []), ...vocabulary.filter(row => row !== term).map(row => row[column])];
    return choice(id, 0, 'vocabulary', prompt, term[column], distractors, wordFeedback(term));
  }

  const pairRows = distinct([...terms.slice(2), terms[0], sceneWord, terms[1]]).slice(0, levels[0] === 'easy' ? 2 : 3);
  // Long definitions push the cards off a phone screen, so those show the Korean meaning.
  const labels = pairRows.map(row => !gr ? row.english : row.korean && row.meaning.length > 45 ? row.korean : row.meaning);
  const answers = pairRows.map(row => gr ? row.english : row.meaning);
  const match: QuizQuestion = { id: seed + 'pairs', type: 'match', skill: 'vocabulary', prompt: gr ? 'Match each word to its meaning.' : '단어와 뜻을 연결해요.',
    matchLabels: labels, answer: answers, options: mix(answers, seed + 'pairs'), explanation: pairRows.map(wordFeedback).join('\n') };
  const meaning = [wordQuestion(terms[0], 'word-1'), match, wordQuestion(terms[1], 'word-2'), wordQuestion(sceneWord, 'story-word', true)];

  const newTerms = distinct([...terms.slice(2), ...extraTerms, ...terms]).filter(term =>
    ![terms[0].english, terms[1].english, keyWord].includes(term.english)).slice(0, 2);
  meaning.push(...newTerms.map((term, index) => wordQuestion(term, 'extra-meaning-' + index, index === 1)));

  function spelling(id: string, skill: QuizSkill, task: string, key: string, explanation: string): QuizQuestion {
    const letters = key.split(' ').map(word => mix([...word], seed + id + word).join(' · ')).join(' / ');
    return { id: seed + id, type: 'write', skill, answerMode: 'short', prompt: task + '\n글자를 모두 사용해요.  ' + letters,
      options: [], answer: [key], explanation };
  }
  for (const term of terms.slice(0, 2 - newTerms.length)) {
    meaning.push(spelling('recall-' + meaning.length, 'vocabulary', '뜻을 읽고 영어 표현을 완성해요.\n' + term.meaning, term.english, wordFeedback(term)));
  }
  const usage = sceneLines.map((line, index) => {
    const prompt = line.meaning + '\n' + line.gap;
    if (index === 2 && levels[1] !== 'easy') return spelling('use-' + index, 'vocabulary', prompt, line.key, scene.usageNotes[index] + '\n' + line.english);
    return choice('use-' + index, 1, 'vocabulary', '잘 어울리는 말을 골라요.\n' + prompt, line.key, line.wrong, scene.usageNotes[index] + '\n' + line.english);
  });

  // Reuse the book's phrase in a new task when its Korean cue pins down the missing word.
  const phraseStart = /\b(play(?:s|ed)?|rid(?:e|es|ing)|rode|take(?:s)?|took|borrow(?:s|ed)?|wash(?:es|ed)?|do(?:es)?|mak(?:e|es)|made|wear(?:s)?|wore|visit(?:s|ed)?|eat(?:s)?|ate|drink(?:s)?|drank|brush(?:es|ed)?|listen(?:s|ed)?|put(?:s)?|pick(?:s|ed)?|catch(?:es)?|caught) (?!(?:not|you|we|they|he|she|it|I)\b)[a-z]/i;
  const bookPhrase = lines.find(line => phraseStart.test(line.english) && !/^(?:do|does) /i.test(line.english));
  if (bookPhrase && levels[1] !== 'easy') {
    const hit = bookPhrase.english.match(phraseStart)!;
    const gap = bookPhrase.english.slice(0, hit.index) + '_____' + bookPhrase.english.slice(hit.index! + hit[1].length);
    usage[2] = spelling('book-use', 'vocabulary', bookPhrase.meaning + '\n' + gap, hit[1], structureFeedback(bookPhrase));
  }

  for (const [index, word] of scene.extraWords.entries()) {
    const prompt = word.translation + '\n' + word.gap.replace('___', '_____');
    const note = '‘' + word.english + '’의 뜻은 ‘' + word.korean + '’예요. ' + word.gap.replace('___', word.english);
    const id = 'extra-use-' + index;
    usage.push(levels[1] === 'challenge' ? spelling(id, 'vocabulary', prompt, word.english, note)
      : choice(id, 1, 'vocabulary', '빈칸에 맞는 단어를 골라요.\n' + prompt, word.english, word.wrong, note));
  }

  function reading(index: number, stage: number) {
    const [en, ko, ...choices] = scene.reading[index];
    const options = choices.map(value => value.split('~')[gr ? 0 : 1]);
    return choice('read-' + index, stage, index === 0 ? 'vocabulary' : 'story', withPassage(gr ? en : ko, passage, gr),
      options[0], options.slice(1), scene.readingNotes[index]);
  }
  const hiddenWord = scene.story.replace(/\{[^}]+\}/, '_____');
  const wordInStory = [
    levels[2] === 'challenge' ? spelling('context-word', 'vocabulary', withPassage('빈칸에 들어갈 표현을 써요.', hiddenWord, gr), keyWord, scene.readingNotes[0] + ' 여기서 ' + keyWord + '의 뜻은 ‘' + korean + '’예요.')
      : choice('context-word', 2, 'vocabulary', withPassage(gr ? 'Which expression fits the blank?' : '이야기의 빈칸에 어울리는 표현은?', hiddenWord, gr), keyWord, otherWords, scene.readingNotes[0] + ' 여기서 ' + keyWord + '의 뜻은 ‘' + korean + '’예요.'),
    reading(0, 2),
    choice('transfer', 2, 'vocabulary', gr ? 'When would you use “' + keyWord + '”?' : '어떤 장면에 ' + keyWord + ' 표현이 어울릴까요?',
      scene.transfer[0], scene.transfer.slice(1, 3), scene.transfer[3]),
  ];

  const sentenceMeanings = examples.slice(0, 4).map((line, i) => {
    const toEnglish = i % 2 === 1;
    const field = toEnglish ? 'english' : 'meaning';
    const words = (value: string) => value.toLowerCase().match(/[a-z]+/g) || [];
    const reference = new Set(words(line.english));
    const overlap = (other: Pair) => words(other.english).filter(word => reference.has(word)).length / Math.max(reference.size, words(other.english).length);
    const alternatives = examples.filter(other => other !== line).sort((a, b) => overlap(b) - overlap(a));
    return choice('interpret-' + i, 3, 'structure', (toEnglish ? '같은 뜻의 영어 문장을 골라요.\n' + line.meaning : '이 문장은 무슨 뜻일까요?\n' + line.english),
      line[field], alternatives.map(other => other[field]), structureFeedback(line));
  });

  const orderable = examples.filter(line => sentenceWords(line.english).length >= 2);
  // Revisit two familiar sentences, then transfer the pattern to fresh book examples when available.
  const candidates = [...orderable.slice(0, 2), ...orderable.slice(4), ...orderable.slice(2, 4)];
  const order = candidates.slice(0, 4).map((line, index): QuizQuestion => {
    const id = seed + 'build-' + index;
    if (index === 3 && levels[4] === 'challenge') {
      return { id, type: 'write', answerMode: 'sentence', skill: 'structure', prompt: '배운 표현으로 한 문장을 써요.\n' + line.meaning,
        options: [], answer: [line.english], acceptedAnswers: [...(line.accepted || []), line.english.replace(/\b(I am|[Yy]ou are|[Ww]e are|[Tt]hey are|[Hh]e is|[Ss]he is|[Ii]t is|[Ww]ho is|[Ww]hat is|[Hh]ow is)\b/g, value => value.replace(' am', "'m").replace(' are', "'re").replace(' is', "'s")), fullForms(line.english)], explanation: structureFeedback(line) };
    }
    const cards = sentenceWords(line.english);
    const answer = levels[4] === 'easy' && cards.length >= 5
      ? cards.reduce<string[]>((chunks, word, i) => { if (i % 2) chunks[chunks.length - 1] += ' ' + word; else chunks.push(word); return chunks; }, [])
      : cards;
    return { id, type: 'arrange', skill: 'structure', prompt: '카드를 옮겨 문장을 완성해요.\n' + line.meaning,
      options: mix(answer, id), answer, explanation: structureFeedback(line) };
  });
  const bookReading = readings.find(row => row.passage && row.distractors.length >= 2 && row.prompt.startsWith('🔎') && !/story order|순서/i.test(row.prompt));
  function passageFeedback(row: SourceQuestion) {
    const original = feedback(row);
    if (original.startsWith('정답 근거:')) return '글 속 단서 · ' + original.slice('정답 근거:'.length).trim() + '\n이 부분이 가리키는 답은 ‘' + row.answer + '’예요.';
    const normalize = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9'가-힣]+/g, ' ').trim();
    const key = normalize(row.answer).replace(/^(the|a|an) /, '');
    const sentences = row.passage.split(/(?<=[.!?])\s+|\n+/).filter(Boolean);
    const evidence = key && sentences.find(line => (' ' + normalize(line) + ' ').includes(' ' + key + ' '));
    if (evidence) return '글 속 단서 · ' + evidence + '\n이 문장에서 ‘' + row.answer + '’의 근거를 찾을 수 있어요.';
    if (/중심 내용/.test(row.prompt)) return '‘' + sentences.slice(0, 3).join(' ') + '’처럼 같은 상황이 이어져요. 이 장면들을 함께 설명하는 내용이 ‘' + row.answer + '’예요.';
    if (original !== row.answer && !/직접 제시된 내용|바탕으로 판단/.test(original)) return original;
    return '글을 다시 읽어 보면 ‘' + row.answer + '’라는 답을 찾을 수 있어요.\n' + row.passage;
  }
  const last = bookReading
    ? choice('book-reading', 5, 'story', withPassage(formatSourcePrompt(bookReading, gr), bookReading.passage, gr),
      bookReading.answer, bookReading.distractors, passageFeedback(bookReading))
    : choice('story-title', 5, 'story', withPassage(gr ? 'Which title fits best?' : '어떤 제목이 가장 잘 어울릴까요?', passage, gr),
      scene.title, mix(scenes.filter(other => other !== scene).map(other => other.title), seed + 'titles'), scene.readingNotes[1] + ' ' + scene.readingNotes[2]);
  return [...meaning, ...usage, ...wordInStory, ...sentenceMeanings, ...order, reading(1, 5), reading(2, 5), last];
}
