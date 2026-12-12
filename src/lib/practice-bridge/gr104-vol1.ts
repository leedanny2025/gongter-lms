import type { SourceQuestion } from './textbook-extra';

type Choice = [prompt: string, answer: string, wrongA: string, wrongB: string];
type Writing = [cue: string, answer: string, ...alternatives: string[]];
type Unit = { page: string; passage: string; words: Choice[]; structure: Choice[]; reading: Choice[]; writing: Writing[] };

// New practice examples based on each lesson's learning targets. No textbook
// passages, textbook exercise pages, answer keys, or student data are included.
const units: Unit[] = [
  {
    page: '4, 7',
    passage: 'Leah packs for a winter trip in the far north. She chooses mukluks, a type of warm boot. The pair in her bag is made of animal skin. The boots help keep her feet warm when she walks in the snow.',
    words: [
      ['🧩 “Very cold”', 'freezing', 'usually', 'bright'],
      ['🧩 “To remain alive”', 'survive', 'forget', 'measure'],
      ['🧩 “Something that keeps you safe”', 'protection', 'temperature', 'size'],
      ['🧩 “In most cases”', 'usually', 'never', 'without'],
      ['🧩 “The plural of foot”', 'feet', 'foot', 'foots'],
    ],
    structure: [
      ["These winter mittens _____ made of wool.", 'are', 'is', 'am'],
      ['A wool hat keeps your ears _____.', 'warm', 'warmth', 'to warm'],
      ["Don’t _____ your scarf if it is cold.", 'forget', 'forgets', 'forgetting'],
      ['“He went outside without a hat.”의 뜻으로 알맞은 것은?', '그는 모자 없이 밖에 나갔다.', '그는 모자를 쓰고 밖에 나갔다.', '그는 모자를 찾으러 밖에 나갔다.'],
    ],
    reading: [
      ['What does Leah pick for her trip?', 'Mukluks', 'Sandals', 'Rain shoes'],
      ['What is the pair made of?', 'animal skin', 'rubber', 'paper'],
      ['Why does she pack the boots?', 'To keep her feet warm', 'To carry water', 'To wear in hot weather'],
      ['What is the passage mainly about?', 'Boots for a cold trip', 'A trip to the beach', 'How to build a sled'],
    ],
    writing: [
      ['이 장갑은 내 손을 따뜻하게 해 준다.', 'These gloves keep my hands warm.'],
      ['나는 모자 없이 밖에 나갔다.', 'I went outside without a hat.', 'I went out without a hat.'],
    ],
  },
  {
    page: '10, 15',
    passage: 'A guide leads Eva across a snowy field. There are few trees where they walk, so she looks down as well as up. A snowy owl stands on the ground. The guide points out the feathers that cover its feet and help it stay warm.',
    words: [
      ['🧩 “Not many”', 'few', 'every', 'more'],
      ['🧩 “Covered in snow”', 'snowy', 'sandy', 'dry'],
      ['🧩 “A bird with big eyes that hunts other animals”', 'owl', 'duck', 'goose'],
      ['🧩 “To use time doing something”', 'spend', 'hide', 'catch'],
      ['🧩 “More than what is usual or needed”', 'extra', 'early', 'empty'],
    ],
    structure: [
      ['Eva wears a thick coat _____ the air is cold.', 'because', 'than', 'but'],
      ['Nora went to the library _____ borrow a book.', 'to', 'from', 'at'],
      ['That is the _____ nest in the park.', 'largest', 'larger', 'more large'],
      ['“The female owl is heavier than the male.”의 뜻으로 알맞은 것은?', '암컷 올빼미는 수컷보다 더 무겁다.', '두 올빼미의 무게는 같다.', '수컷 올빼미가 더 무겁다.'],
    ],
    reading: [
      ['What does Eva see on the ground?', 'A snowy owl', 'A fallen tree', 'A brown fox'],
      ['Are there many trees where they walk?', 'No, there are few trees.', 'Yes, there is a forest.', 'Yes, there are tall trees everywhere.'],
      ['What covers the owl’s feet?', 'feathers', 'leaves', 'scales'],
      ['How does that covering help the owl?', 'It helps the owl stay warm.', 'It makes the owl fly faster.', 'It hides the owl’s food.'],
    ],
    writing: [
      ['나는 발을 따뜻하게 하려고 두꺼운 양말을 신는다.', 'I wear thick socks to keep my feet warm.', 'I put on thick socks to keep my feet warm.'],
      ['이 새는 저 새보다 더 크다.', 'This bird is bigger than that bird.', 'This bird is larger than that bird.'],
    ],
  },
  {
    page: '16, 21',
    passage: 'From the deck, Noor spots a piece of ice in the sea. It is the tip of an iceberg. Most of the iceberg is underwater, where nobody on the deck can see it. The captain takes a different route to avoid the ice.',
    words: [
      ['🧩 “To stay away from something”', 'avoid', 'follow', 'carry'],
      ['🧩 “A large piece of ice floating in the sea”', 'iceberg', 'island', 'wave'],
      ['🧩 “To seem a certain way”', 'appear', 'arrive', 'collect'],
      ['🧩 “Used to emphasize that something is true”', 'indeed', 'perhaps', 'instead'],
      ['🧩 “Made hard by cold”', 'frozen', 'heated', 'broken'],
    ],
    structure: [
      ['From here that island looks much _____ than it does on the map.', 'larger', 'large', 'largest'],
      ['_____ you see from the boat is only the tip.', 'What', 'Where', 'When'],
      ['The toy boat _____ near the shore is mine.', 'floating', 'float', 'floats'],
      ['“The ice looks small, but it can be dangerous.”의 뜻으로 알맞은 것은?', '얼음은 작아 보이지만 위험할 수 있다.', '얼음은 커 보여서 항상 안전하다.', '얼음이 없어서 위험하지 않다.'],
    ],
    reading: [
      ['What does Noor see first?', 'The tip of an iceberg', 'A school of fish', 'The bottom of a boat'],
      ['Where is most of the iceberg?', 'underwater', 'on the deck', 'on the beach'],
      ['What does the captain do?', 'Takes a different route', 'Stops to collect the ice', 'Tells Noor to swim'],
      ['Why is it not enough to look at the tip?', 'Much of the ice is hidden.', 'The tip is made of wood.', 'There is no ice below it.'],
    ],
    writing: [
      ['그 산은 보이는 것보다 훨씬 크다.', 'The mountain is much bigger than it looks.', 'The mountain is much larger than it appears.'],
      ['그것은 아름답지만 위험하다.', 'It is beautiful, but it is dangerous.', 'It looks beautiful, but it is dangerous.', "It's beautiful but dangerous."],
    ],
  },
  {
    page: '22, 24',
    passage: 'Team Blue makes three cards for a class display about the Arctic. On the first card, mukluks protect the feet of people in cold weather. On the next card, extra feathers protect the feet of snowy owls. The last card shows that much of an iceberg is below the surface.',
    words: [
      ['🧩 “Warm boots for Arctic weather”', 'mukluks', 'sandals', 'slippers'],
      ['🧩 “The material on the outside of an animal’s body”', 'animal skin', 'ice', 'snow'],
      ['🧩 “The solid surface you walk on”', 'ground', 'cloud', 'sky'],
      ['🧩 “The soft parts that grow on a bird’s body”', 'feathers', 'teeth', 'claws'],
      ['🧩 “Below the surface of the sea”', 'undersea', 'indoors', 'upstairs'],
    ],
    structure: [
      ['The model boots _____ made with cloth and paper.', 'are', 'is', 'am'],
      ['This coat keeps my shoulders _____.', 'warm', 'warmth', 'warming up'],
      ['Take a flashlight. It is hard to see without _____.', 'it', 'its', 'he'],
      ['“Most of the ice is hidden below the surface.”의 뜻으로 알맞은 것은?', '얼음 대부분은 수면 아래에 숨어 있다.', '얼음 대부분은 수면 위에 떠 있다.', '얼음 대부분이 눈으로 변했다.'],
    ],
    reading: [
      ['What is on the first card?', 'Mukluks', 'A snowy owl', 'An iceberg'],
      ['How do the boots and feathers help?', 'Both help protect feet.', 'Both help an animal fly.', 'Both keep ice above the sea.'],
      ['What keeps the owl’s feet warm?', 'extra feathers', 'wool socks', 'thick boots'],
      ['Where is much of the iceberg?', 'below the surface', 'above the clouds', 'right beside the display'],
    ],
    writing: [
      ['이 양말은 내 발을 따뜻하게 해 준다.', 'These socks keep my feet warm.'],
      ['따뜻하게 지내려고 나는 두꺼운 외투를 입을 거다.', 'I will wear a thick coat to stay warm.', 'I will put on a thick coat to stay warm.'],
    ],
  },
];

export function gr104Vol1Questions(): SourceQuestion[] {
  return units.flatMap((unit, index) => {
    const time = index + 1;
    const t = String(time).padStart(2, '0');
    let number = 0;
    const base = (): SourceQuestion => ({
      id: 'GR104-V1-T' + t + '-P' + String(++number).padStart(2, '0'),
      courseId: 'GR104', textbookTime: time, kind: '', prompt: '', answer: '',
      distractors: [], passage: '', sourceFile: 'GR104 Vol.1 학습 목표 기반 변형',
      sourcePage: unit.page, explanation: '', acceptedAnswers: [],
    });
    const choices = (rows: Choice[], kind: string, prefix = '', passage = '') =>
      rows.map(([prompt, answer, ...distractors]) => ({
        ...base(), kind, prompt: prefix + prompt, answer, distractors, passage, explanation: answer,
      }));
    return [
      ...choices(unit.words, '단어'),
      ...choices(unit.structure, '문장'),
      ...choices(unit.reading, '독해', '🔎 독해 · ', unit.passage),
      ...unit.writing.map(([cue, answer, ...alternatives]) => ({
        ...base(), kind: '활용영작', prompt: '✍️ 활용영작 · ' + cue, answer,
        explanation: answer, acceptedAnswers: [answer, ...alternatives],
      })),
    ];
  });
}

