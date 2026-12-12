import type { SourceQuestion } from './textbook-extra';

type Choice = [string, string, string, string];
type Lesson = {
  course: string; time: number; page: string; passage: string;
  words: Choice[]; reading: Choice[]; forms: Choice[]; writing: [string, string][];
};

const lessons: Lesson[] = [
  { course: 'GR101', time: 13, page: 'Planting Seeds · 본문 대조', 
    passage: 'Choose a sunny place to start a garden. Remove the weeds and prepare the soil. Put the seeds in small holes, then cover them with soil. Give the seeds water so they can grow.',
    words: [
      ['a small part of a plant that can grow into a new plant', 'seed', 'soil', 'weed'],
      ['the earth that plants grow in', 'soil', 'seed', 'season'],
      ['a plant growing where you do not want it', 'weed', 'seed', 'hole'],
      ['to make a hole in the ground', 'dig', 'cover', 'grow'],
      ['getting plenty of light from the sun', 'sunny', 'cloudy', 'wet'],
    ],
    reading: [
      ['Where should you start the garden?', 'In a sunny place', 'Under a bed', 'Inside a box'],
      ['What goes into the small holes?', 'Seeds', 'Weeds', 'Leaves'],
      ['What should you remove before planting?', 'The weeds', 'The seeds', 'The plants you want'],
      ['What do you give the seeds at the end?', 'Water', 'New holes', 'Stones'],
    ],
    forms: [
      ['Put the seeds _____ small holes.', 'in', 'above', 'outside'],
      ['Give the seeds _____ water.', 'some', 'an', 'many'],
      ['The seeds will _____ soon.', 'grow', 'grows', 'growing'],
      ['“씨앗을 흙으로 덮으세요.”에 맞는 문장을 골라요.', 'Cover the seeds with soil.', 'Dig a hole in the soil.', 'Water the seeds.'],
    ],
    writing: [['씨앗을 흙으로 덮으세요.', 'Cover the seeds with soil.'], ['씨앗은 곧 자랄 거예요.', 'The seeds will grow soon.']],
  },
  { course: 'GR101', time: 25, page: 'Ostriches · 본문 대조',
    passage: 'Ostriches are large birds that live in Africa. Their wings are big, but they cannot fly. Their strong legs help them move very fast on land. They can also run into bushes to catch food.',
    words: [
      ['a very large bird with long legs that cannot fly', 'ostrich', 'parrot', 'chicken'],
      ['the light things that cover a bird’s body', 'feathers', 'legs', 'feet'],
      ['parts of a bird it usually uses to fly', 'wings', 'eyes', 'ears'],
      ['the opposite of weak', 'strong', 'fast', 'large'],
      ['a low plant with many branches', 'bush', 'river', 'wing'],
    ],
    reading: [
      ['Where do the ostriches in the passage live?', 'Africa', 'Europe', 'Antarctica'],
      ['Which body part helps them move fast?', 'Their legs', 'Their wings', 'Their eyes'],
      ['What can an ostrich not do?', 'Fly', 'Run', 'Walk'],
      ['What do they look for in the bushes?', 'Food', 'Feathers', 'A nest'],
    ],
    forms: [
      ['Ostriches _____ large birds.', 'are', 'is', 'am'],
      ['They cannot _____.', 'fly', 'flies', 'flying'],
      ['An ostrich _____ two strong legs.', 'has', 'have', 'having'],
      ['“그들의 날개는 크다.”에 맞는 문장을 골라요.', 'Their wings are big.', 'Their legs are short.', 'Their eyes are small.'],
    ],
    writing: [['타조는 날 수 없어요.', 'Ostriches cannot fly.'], ['타조는 아프리카에 살아요.', 'Ostriches live in Africa.']],
  },
  { course: 'GR102', time: 1, page: 'Chickens · 본문 대조',
    passage: 'Chickens are birds with feathers and beaks. A hen can lay eggs. Some of the eggs hatch, and baby chicks come out. A rooster can crow loudly in the morning.',
    words: [
      ['a female chicken', 'hen', 'rooster', 'chick'],
      ['a male chicken', 'rooster', 'hen', 'chick'],
      ['a baby chicken', 'chick', 'hen', 'rooster'],
      ['the hard mouth of a bird', 'beak', 'wing', 'feather'],
      ['to come out of an egg', 'hatch', 'crow', 'lay'],
    ],
    reading: [
      ['Which chicken can lay eggs?', 'A hen', 'A rooster', 'A baby chick'],
      ['What comes out when a chicken egg hatches?', 'A chick', 'A feather', 'A new egg'],
      ['Which chicken crows loudly in the passage?', 'A rooster', 'A hen', 'A baby chick'],
      ['What covers a chicken’s body?', 'Feathers', 'Leaves', 'Fur'],
    ],
    forms: [
      ['A chicken _____ a bird.', 'is', 'are', 'am'],
      ['A hen can _____ eggs.', 'lay', 'lays', 'laying'],
      ['Some eggs _____ into baby chicks.', 'hatch', 'hatches', 'hatching'],
      ['“수탉은 크게 울 수 있다.”에 맞는 문장을 골라요.', 'A rooster can crow loudly.', 'A rooster can lay eggs.', 'A rooster is a baby chicken.'],
    ],
    writing: [['닭은 새의 한 종류예요.', 'A chicken is a type of bird.'], ['암탉은 알을 낳을 수 있어요.', 'A hen can lay eggs.']],
  },
];

export function grWorkbookReading(): SourceQuestion[] {
  return lessons.flatMap(lesson => {
    const prefix = 'W-' + lesson.course + '-T' + String(lesson.time).padStart(2, '0') + '-';
    const base = { courseId: lesson.course, textbookTime: lesson.time, sourceFile: '첨부 교재 정리 엑셀', sourcePage: lesson.page };
    const rows: SourceQuestion[] = [];
    const add = (kind: string, prompt: string, answer: string, distractors: string[], explanation: string, passage = '') => {
      rows.push({ ...base, id: prefix + String(rows.length + 1), kind, prompt, answer, distractors, explanation, passage, acceptedAnswers: [] });
    };
    for (const [definition, answer, ...wrong] of lesson.words) add('단어', '🧩 · “' + definition + '”', answer, wrong, definition + ' → ' + answer);
    for (const [prompt, answer, ...wrong] of lesson.reading) add('문장', '🔎 Story clue · ' + prompt, answer, wrong, answer, lesson.passage);
    for (const [prompt, answer, ...wrong] of lesson.forms) add('문장', '📖 Story sentence · ' + prompt, answer, wrong,
      prompt.includes('_____') ? prompt.replace('_____', answer) : answer);
    for (const [cue, answer] of lesson.writing) add('활용영작', '✍️ · 다음을 영어로 쓰세요: ' + cue, answer, [], answer);
    return rows;
  });
}
