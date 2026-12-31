import type { ChoiceTask, Option, OrderTask, Phrase, TypeTask, WordLesson } from './types';

const ok = (text: string, note: string): Option => ({ text, ok: true, note });
const no = (text: string, note: string): Option => ({ text, note });
const choice = (scene: string, ask: string, options: Option[], line?: string): ChoiceTask => ({ kind: 'choice', scene, ask, options, line });
const fill = (scene: string, gap: string, options: Option[]): ChoiceTask =>
  ({ kind: 'choice', scene, ask: '빈칸에 어울리는 말을 골라요.', gap, options });
const order = (korean: string, chunks: string[], note: string, extra?: string): OrderTask => ({ kind: 'order', korean, chunks, note, extra });
const type = (korean: string, gap: string, hint: string, answers: string[], note: string): TypeTask => ({ kind: 'type', korean, gap, hint, answers, note });
const phrase = (english: string, korean: string, example?: string, exampleKorean?: string): Phrase => ({ english, korean, example, exampleKorean });

export const basic1Time1: WordLesson[] = [
  {
    word: 'hot', forms: ['hot'], meaning: '더운, 뜨거운', emoji: '☀️',
    meet: {
      scene: '햇볕이 쨍쨍한 운동장이에요.',
      dialog: [
        { who: 'Minho', english: "Let's play soccer!", korean: '우리 축구하자!' },
        { who: 'Jisu', english: "It's too hot. Let's play inside.", korean: '너무 더워. 안에서 놀자.' },
      ],
      phrases: [
        phrase("It's hot. / I'm hot.", '날씨가 더워요. / 내가 더워요.'),
        phrase('boiling hot', '푹푹 찌게 더운', "It's boiling hot today.", '오늘은 푹푹 쪄요.'),
        phrase('hot and sticky', '덥고 끈적끈적한', "It's hot and sticky in summer.", '여름에는 덥고 끈적끈적해요.'),
        phrase('too hot to …', '…하기에는 너무 더운', "It's too hot to run.", '달리기에는 너무 더워요.'),
        phrase('hot soup', '뜨거운 국', 'I like hot soup.', '나는 뜨거운 국을 좋아해요.'),
      ],
    },
    understand: {
      task: choice('햇볕이 쨍쨍한 운동장이에요.', 'Jisu의 말은 무슨 뜻일까요?', [
        ok('너무 더워.', "It's hot.은 날씨가 덥다는 말이에요. too는 '너무'라는 뜻이에요."),
        no('너무 매워.', "hot은 음식이 맵다는 뜻도 있어요. 하지만 여기는 햇볕이 쨍쨍한 운동장이에요."),
        no('너무 멋져.', "멋지다고 할 때는 That's cool!이라고 해요."),
      ], "It's too hot."),
      again: choice('그릇에서 김이 모락모락 나요.', '무슨 뜻일까요?', [
        ok('국이 뜨거워요.', '영어의 hot은 날씨가 더울 때도, 음식이 뜨거울 때도 써요.'),
        no('국이 식었어요.', '식었다는 말은 cold를 써요. 김이 나니까 뜨거운 국이에요.'),
        no('날씨가 더워요.', "The soup이 주인공이에요. 날씨는 It's hot.이라고 해요."),
      ], 'Be careful! The soup is hot.'),
    },
    natural: {
      task: choice('밖에 나왔더니 땀이 나요. 오늘 날씨를 말해요.', '자연스러운 문장을 골라요.', [
        ok("It's hot today.", "날씨를 말할 때는 보통 It's로 시작해요."),
        no('Today is weather hot.', "단어를 한국어 순서대로 놓았어요. It's를 먼저 쓰고 hot을 붙여요."),
        no('Hot is today.', "hot은 문장의 주인공이 될 수 없어요. It's hot으로 시작해요."),
      ]),
      again: choice('교실에서 나만 더워요. 창문을 열고 싶어요.', '자연스러운 문장을 골라요.', [
        ok("I'm hot. Can I open the window?", "내가 덥다고 느낄 때는 I'm hot.이라고 해요."),
        no('I hot. Can I open the window?', "I 다음에 am이 빠졌어요. I'm hot.이라고 해요."),
        no('My hot. Can I open the window?', "My는 '나의'라는 뜻이에요. '나는'은 I예요."),
      ]),
    },
    expression: {
      task: fill('가만히 있어도 땀이 줄줄 흘러요.', "It's ___ hot today.", [
          ok('boiling', 'boiling hot은 물이 펄펄 끓을 만큼 아주 덥다는 표현이에요.'),
          no('freezing', "freezing은 '꽁꽁 어는'이라는 뜻이라 cold와 함께 써요."),
          no('heavy', 'heavy는 heavy rain(많이 오는 비)처럼 비나 눈과 함께 써요.'),
        ]),
      again: fill('여름 장마철이에요. 덥고 옷이 몸에 달라붙어요.', "It's hot and ___.", [
          ok('sticky', 'hot and sticky는 덥고 끈적끈적한 날씨를 말할 때 함께 써요.'),
          no('icy', "icy는 '얼음으로 덮인'이라는 뜻이에요. 더운 날에는 안 어울려요."),
          no('clean', "clean은 '깨끗한'이라는 뜻이에요. 날씨를 말할 때 쓰지 않아요."),
        ]),
    },
    build: [
      {
        task: order('밖에서 놀기에는 너무 더워요.', ["It's", 'too hot', 'to play', 'outside'], "too hot to play는 '놀기에는 너무 더운'이라는 뜻이에요."),
        again: order('축구 연습을 하고 나니 너무 더워요.', ["I'm", 'so hot', 'after', 'soccer practice'], "내가 더우니까 I'm으로 시작해요."),
      },
      {
        task: order('오늘은 푹푹 찌게 더워요.', ["It's", 'boiling hot', 'today'], 'today 앞에는 in을 쓰지 않아요.', 'in'),
        again: order('덥고 끈적끈적한 여름날이에요.', ["It's", 'a hot and sticky', 'summer', 'day'], 'a가 있으니까 하루를 뜻하는 day를 써요.', 'days'),
      },
      {
        task: order('오늘은 푹푹 쪄서 수영하러 가고 싶어요.', ["It's boiling hot today,", 'so', 'I want', 'to go swimming'], "'그래서'는 so예요. because 뒤에는 이유가 와요.", 'because'),
        again: order('국이 너무 뜨거워서 먹을 수 없어요.', ['The soup', 'is', 'too hot', 'to eat'], "too hot to eat은 '너무 뜨거워서 먹을 수 없는'이라는 뜻이에요.", 'eating'),
      },
    ],
    recall: {
      task: type('오늘은 푹푹 찌게 더워요.', "It's ___ today.", 'b______ h__', ['boiling hot'], 'boiling hot은 아주 더울 때 쓰는 표현이에요.'),
      again: type('축구하기에는 너무 더워요.', "It's ___ to play soccer.", 't__ h__', ['too hot'], "too … to는 '…하기에는 너무'라는 뜻이에요."),
    },
    write: [
      {
        scene: '한여름 낮이에요. 친구가 "Let\'s go outside!"라고 해요. 뭐라고 대답할까요?',
        hint: "It's … 또는 I'm …으로 시작해 보세요.",
        models: ["It's too hot outside.", "It's hot, so let's go swimming.", "I'm hot. Let's stay inside."],
      },
      {
        scene: '할머니께서 전화로 "How is the weather?"라고 물으셨어요. 아주 더운 날이에요.',
        hint: 'boiling hot이나 hot and sticky를 써 보세요.',
        models: ["It's boiling hot today, Grandma!", "It's hot and sticky, so I'm drinking cold water."],
      },
    ],
  },
  {
    word: 'cold', forms: ['cold'], meaning: '추운, 차가운', emoji: '❄️',
    meet: {
      scene: '교실 안인데 Jisu가 외투를 입고 있어요.',
      dialog: [
        { who: 'Minho', english: 'Why are you wearing a coat?', korean: '왜 외투를 입고 있어?' },
        { who: 'Jisu', english: "I'm cold.", korean: '나 추워.' },
      ],
      phrases: [
        phrase("It's cold. / I'm cold.", '날씨가 추워요. / 내가 추워요.'),
        phrase('freezing cold', '꽁꽁 얼 만큼 추운', "It's freezing cold outside.", '밖이 꽁꽁 얼 만큼 추워요.'),
        phrase('a cold wind', '찬 바람', 'A cold wind is blowing.', '찬 바람이 불고 있어요.'),
        phrase('catch a cold', '감기에 걸리다', "Don't catch a cold.", '감기 걸리지 마세요.'),
        phrase('have a cold', '감기에 걸려 있다', 'I have a cold.', '나는 감기에 걸렸어요.'),
      ],
    },
    understand: {
      task: choice('Jisu가 교실에서 외투를 입고 있어요.', 'Jisu의 말은 무슨 뜻일까요?', [
        ok('나 추워.', "내가 춥다고 느낄 때 I'm cold.라고 해요."),
        no('나 감기에 걸렸어.', '감기에 걸렸을 때는 I have a cold.라고 해요.'),
        no('나는 얼음이야.', "얼음은 ice예요. cold는 '추운'이라는 뜻이에요."),
      ], "I'm cold."),
      again: choice('Mina가 기침을 하고 콧물도 나요.', 'Mina의 말은 무슨 뜻일까요?', [
        ok('감기에 걸렸어.', "have a cold는 '감기에 걸리다'라는 뜻이에요."),
        no('추워.', "춥다고 할 때는 I'm cold.라고 해요."),
        no('차가운 물이 있어.', '차가운 물은 cold water예요.'),
      ], 'I have a cold.'),
    },
    natural: {
      task: choice('아침에 창문을 열었더니 찬 바람이 불어요. 날씨를 말해요.', '자연스러운 문장을 골라요.', [
        ok("It's cold this morning.", "날씨를 말할 때는 보통 It's로 시작해요."),
        no('It colds this morning.', "cold는 움직임을 나타내는 말이 아니라서 s를 붙일 수 없어요. It's cold라고 해요."),
        no('There is cold this morning.', "There is는 '무엇이 있다'는 말이에요. 날씨는 It's를 써요."),
      ]),
      again: choice('눈 속에서 몸이 덜덜 떨려요. 내가 춥다고 말해요.', '자연스러운 문장을 골라요.', [
        ok("I'm cold.", "내가 추울 때는 I'm cold.예요."),
        no("I'm a cold.", "a를 넣으면 '나는 감기예요'처럼 들려요. a를 빼요."),
        no('My cold.', "My cold는 '나의 감기'라는 뜻이 돼요. I'm cold.라고 해요."),
      ]),
    },
    expression: {
      task: fill('호수가 꽁꽁 얼었어요.', "It's ___ cold today.", [
          ok('freezing', 'freezing cold는 꽁꽁 얼 만큼 춥다는 표현이에요.'),
          no('boiling', "boiling은 '끓는'이라는 뜻이라 hot과 함께 써요."),
          no('heavy', 'heavy는 heavy snow(많이 오는 눈)처럼 비나 눈과 함께 써요.'),
        ]),
      again: fill('동생의 머리가 비에 젖었어요.', "Dry your hair, or you'll ___ a cold.", [
          ok('catch', "catch a cold는 '감기에 걸리다'라는 뜻이에요."),
          no('hold', "hold는 '손에 쥐다'예요. 감기는 catch를 써요."),
          no('make', "make는 '만들다'예요. 감기는 catch를 써요."),
        ]),
    },
    build: [
      {
        task: order('오늘 아침은 아주 추워요.', ["It's", 'very cold', 'this morning'], "날씨를 먼저 말하고, '언제'는 뒤에 붙여요."),
        again: order('추우니까 외투를 입으세요.', ['Put on', 'your coat', 'because', "it's cold"], "because 뒤에 이유인 it's cold가 와요."),
      },
      {
        task: order('찬 바람이 불고 있어요.', ['A cold wind', 'is', 'blowing'], "지금 불고 있으니까 is blowing을 써요.", 'blows'),
        again: order('겨울에는 꽁꽁 얼 만큼 추워요.', ["It's", 'freezing cold', 'in winter'], '계절 앞에는 at이 아니라 in을 써요.', 'at winter'),
      },
      {
        task: order('꽁꽁 얼 만큼 추워서 따뜻한 외투를 입어요.', ["It's freezing cold,", 'so', 'I wear', 'a warm coat'], "'그래서'는 so예요. because 뒤에는 이유가 와요.", 'because'),
        again: order('감기에 걸려서 학교에 못 가요.', ['I have a cold,', 'so', "I can't go", 'to school'], "'그래서'는 so예요. but은 '하지만'이에요.", 'but'),
      },
    ],
    recall: {
      task: type('모자를 쓰세요. 안 그러면 감기에 걸려요.', "Wear a hat, or you'll ___.", 'c____ a c___', ['catch a cold', 'catch cold'], "catch a cold는 '감기에 걸리다'라는 뜻이에요."),
      again: type('호수가 얼었어요. 꽁꽁 얼 만큼 추워요!', "The lake is frozen. It's ___!", 'f_______ c___', ['freezing cold'], 'freezing cold는 아주 추울 때 쓰는 표현이에요.'),
    },
    write: [
      {
        scene: '눈 오는 아침, 학교 가는 길에 친구를 만났어요. 친구에게 한마디 해 보세요.',
        hint: "It's … 또는 I'm …으로 시작해 보세요.",
        models: ["It's so cold this morning!", "I'm cold. Let's walk fast.", "It's cold, so I'm wearing a hat."],
      },
      {
        scene: '동생이 외투도 없이 눈 속으로 나가려고 해요. 동생에게 말해 보세요.',
        hint: 'freezing cold나 catch a cold를 써 보세요.',
        models: ["Don't catch a cold!", "It's freezing cold outside. Put on your coat!", "Wear your coat, or you'll catch a cold."],
      },
    ],
  },
  {
    word: 'cool', forms: ['cool'], meaning: '시원한', emoji: '🍂',
    meet: {
      scene: '바람이 솔솔 부는 가을 저녁이에요.',
      dialog: [
        { who: 'Mom', english: 'Do you need a fan?', korean: '선풍기 필요하니?' },
        { who: 'Jisu', english: "No, thanks. It's cool this evening.", korean: '아니요, 괜찮아요. 오늘 저녁은 시원해요.' },
      ],
      phrases: [
        phrase('nice and cool', '기분 좋게 시원한', "It's nice and cool today.", '오늘은 기분 좋게 시원해요.'),
        phrase('a cool breeze', '시원한 산들바람', 'A cool breeze is blowing.', '시원한 산들바람이 불어요.'),
        phrase('cool off', '더위를 식히다', "Let's cool off in the pool.", '수영장에서 더위를 식히자.'),
        phrase('cool water', '시원한 물', 'I want some cool water.', '시원한 물을 마시고 싶어요.'),
        phrase("That's cool!", '멋지다!', "Wow, that's cool!", '와, 멋지다!'),
      ],
    },
    understand: {
      task: choice('엄마가 선풍기가 필요한지 물었어요.', 'Jisu의 말은 무슨 뜻일까요?', [
        ok('오늘 저녁은 시원해요.', '선풍기가 필요 없을 만큼 기분 좋게 시원하다는 말이에요.'),
        no('오늘 저녁은 꽁꽁 얼 만큼 추워요.', '아주 추울 때는 very cold나 freezing을 써요. cool은 기분 좋게 시원한 느낌이에요.'),
        no('오늘 저녁은 멋져요.', "That's cool!은 '멋지다!'이지만, 여기서는 선풍기 이야기를 하고 있어요."),
      ], "It's cool this evening."),
      again: choice('친구가 새 자전거를 보여 줘요.', '무슨 뜻일까요?', [
        ok('와, 멋지다!', "멋진 것을 보았을 때도 cool을 써요."),
        no('와, 시원하다!', '자전거를 보고 하는 말이니까 날씨 이야기가 아니에요.'),
        no('와, 비싸다!', '비싸다는 말은 expensive예요.'),
      ], "Wow, that's cool!"),
    },
    natural: {
      task: choice('더운 여름이 지나고 바람이 기분 좋게 불어요.', '자연스러운 문장을 골라요.', [
        ok("It's nice and cool today.", "nice and cool은 '기분 좋게 시원한'이라는 뜻으로 자주 함께 써요."),
        no("It's coolly today.", "날씨를 말할 때는 coolly가 아니라 cool을 써요."),
        no('Today has cool.', "날씨는 have로 말하지 않아요. It's cool today.라고 해요."),
      ]),
      again: choice('햇볕을 피해 그늘에 들어왔더니 시원해요.', '자연스러운 문장을 골라요.', [
        ok("It's cool in the shade.", '그늘 안에 있으니까 in the shade라고 해요.'),
        no("It's cool at the shade.", '그늘은 그 안에 들어가는 곳이라 in을 써요.'),
        no('Cool is in the shade.', "cool은 문장의 주인공이 될 수 없어요. It's로 시작해요."),
      ]),
    },
    expression: {
      task: fill('창문을 열었더니 시원한 바람이 솔솔 들어와요.', 'A cool ___ is blowing.', [
          ok('breeze', "breeze는 '산들바람'이에요. a cool breeze라고 자주 말해요."),
          no('water', '물은 blow(불다)와 함께 쓰지 않아요. 바람이 불 때 blow를 써요.'),
          no('shade', "shade는 '그늘'이에요. 그늘은 불지 않아요."),
        ]),
      again: fill('너무 더워서 수영장에 들어가고 싶어요.', "Let's cool ___ in the pool.", [
          ok('off', "cool off는 '더위를 식히다'라는 뜻이에요."),
          no('on', '더위를 식힌다고 할 때는 cool on이라고 하지 않아요.'),
          no('up', "반대로 몸을 따뜻하게 하는 것은 warm up이에요. 더위를 식힐 때는 cool off예요."),
        ]),
    },
    build: [
      {
        task: order('나무 아래는 기분 좋게 시원해요.', ["It's", 'nice and cool', 'under the tree'], "어떤지를 먼저 말하고, '어디'는 뒤에 붙여요."),
        again: order('우리는 산책한 뒤에 시원한 물을 마셔요.', ['We', 'drink', 'cool water', 'after a walk'], '누가 → 무엇을 하다 → 무엇을 → 언제 순서예요.'),
      },
      {
        task: order('저녁에는 시원한 산들바람이 불어요.', ['A cool breeze', 'blows', 'in the evening'], "'저녁에'는 in the evening이에요.", 'at the evening'),
        again: order('그늘은 기분 좋게 시원해요.', ["It's", 'nice and cool', 'in the shade'], '그늘은 그 안에 들어가는 곳이라 in을 써요.', 'on the shade'),
      },
      {
        task: order('시원한 바람이 부니까 산책하자.', ['A cool breeze is blowing,', 'so', "let's", 'take a walk'], "let's 다음에는 take처럼 원래 모양을 써요.", 'taking a walk'),
        again: order('수영장에서 더위를 식히자.', ["Let's", 'cool off', 'in the pool'], "let's 다음에는 to를 쓰지 않아요.", 'to cool off'),
      },
    ],
    recall: {
      task: type('그늘은 기분 좋게 시원해요.', "It's ___ in the shade.", 'n___ a__ c___', ['nice and cool'], "nice and cool은 '기분 좋게 시원한'이라는 뜻이에요."),
      again: type('시원한 산들바람이 불고 있어요.', 'A ___ is blowing.', 'c___ b_____', ['cool breeze'], "breeze는 '산들바람'이에요."),
    },
    write: [
      {
        scene: '더운 낮이 지나고 저녁 바람이 시원해요. 엄마에게 산책을 가자고 말해 보세요.',
        hint: "It's …으로 날씨를 말하고, Let's …로 이어 보세요.",
        models: ["It's cool this evening. Let's take a walk.", "It's cool outside, so let's go for a walk.", "Mom, it's nice and cool now!"],
      },
      {
        scene: '친구가 직접 만든 로봇을 보여 줘요. 칭찬해 보세요.',
        hint: "That's cool! 또는 Your robot …으로 시작해 보세요.",
        models: ["Wow, that's cool!", 'Your robot looks so cool!', "That's a cool robot. Can I try it?"],
      },
    ],
  },
  {
    word: 'foggy', forms: ['foggy', 'fog'], meaning: '안개가 낀', emoji: '🌫️',
    meet: {
      scene: '자동차 창밖이 온통 뿌예요.',
      dialog: [
        { who: 'Dad', english: "I can't see the road well.", korean: '길이 잘 안 보이네.' },
        { who: 'Jisu', english: "It's foggy. Please drive slowly.", korean: '안개가 꼈어요. 천천히 운전해 주세요.' },
      ],
      phrases: [
        phrase('a foggy morning', '안개 낀 아침', 'It was a foggy morning.', '안개 낀 아침이었어요.'),
        phrase('thick fog', '짙은 안개', "I can't see in the thick fog.", '짙은 안개 속에서는 안 보여요.'),
        phrase('in the fog', '안개 속에서', 'Drive slowly in the fog.', '안개 속에서는 천천히 운전하세요.'),
        phrase('hard to see', '보기 어려운', "It's hard to see the road.", '길이 잘 안 보여요.'),
        phrase('The fog clears.', '안개가 걷혀요.', 'The fog will clear soon.', '안개가 곧 걷힐 거예요.'),
      ],
    },
    understand: {
      task: choice('자동차 창밖이 온통 뿌예요.', 'Jisu의 말은 무슨 뜻일까요?', [
        ok('안개가 꼈어요.', "foggy는 '안개가 낀'이라는 뜻이에요."),
        no('비가 와요.', "비가 올 때는 It's rainy.나 It's raining.이라고 해요."),
        no('길이 막혀요.', '길이 막힌다는 말은 traffic(교통)을 써서 말해요.'),
      ], "It's foggy."),
      again: choice('산이 있는 쪽을 보고 있어요.', '무슨 뜻일까요?', [
        ok('안개 낀 날에는 산이 안 보여요.', "on foggy days는 '안개 낀 날에는'이라는 뜻이에요."),
        no('비 오는 날에는 산이 안 보여요.', '비 오는 날은 rainy days예요.'),
        no('안개 낀 날에는 산에 못 가요.', "can't see는 '볼 수 없다'예요. '갈 수 없다'는 can't go예요."),
      ], "We can't see the mountain on foggy days."),
    },
    natural: {
      task: choice('창밖이 안개로 뿌예요. 날씨를 말해요.', '자연스러운 문장을 골라요.', [
        ok("It's foggy outside.", "날씨가 어떤지 말하니까 foggy를 써요."),
        no("It's fog outside.", "fog는 '안개'예요. '안개가 낀'은 foggy예요."),
        no('Outside is fog.', "날씨는 It's로 시작하고, fog 대신 foggy를 써요."),
      ]),
      again: choice('어제 아침에 안개가 꼈어요.', '자연스러운 문장을 골라요.', [
        ok('It was foggy yesterday morning.', "지난 일이니까 It was를 써요."),
        no("It's foggy yesterday morning.", "yesterday는 지난 일이에요. It's 대신 It was를 써요."),
        no('It was fog yesterday morning.', "fog는 '안개'예요. '안개가 낀'은 foggy예요."),
      ]),
    },
    expression: {
      task: fill('안개가 짙어서 바로 앞도 안 보여요.', "I can't see in the ___ fog.", [
          ok('thick', "thick fog는 '짙은 안개'예요. thick은 원래 '두꺼운'이라는 뜻이에요."),
          no('fat', 'fat은 사람이나 동물이 뚱뚱할 때 써요. 안개에는 쓰지 않아요.'),
          no('tall', 'tall은 키가 클 때 써요. 안개에는 쓰지 않아요.'),
        ]),
      again: fill('해가 나오고 있어요. 안개가 곧 사라질 거예요.', 'The fog will ___ soon.', [
          ok('clear', "안개가 '걷히다'라고 할 때 clear를 써요."),
          no('clean', "clean은 '청소하다'예요. 안개가 걷힐 때는 clear를 써요."),
          no('close', "close는 '닫다'예요. 안개가 걷힐 때는 clear를 써요."),
        ]),
    },
    build: [
      {
        task: order('안개가 꼈으니까 천천히 운전해 주세요.', ['Please', 'drive slowly', 'because', "it's foggy"], "because 뒤에 이유인 it's foggy가 와요."),
        again: order('안개 속에서 버스가 안 보여요.', ["I can't see", 'the bus', 'in the fog'], "무엇이 안 보이는지 말하고, '어디'는 뒤에 붙여요."),
      },
      {
        task: order('짙은 안개 속에서는 앞을 보기 어려워요.', ["It's hard", 'to see', 'in the thick fog'], "'안개'는 fog, '안개가 낀'은 foggy예요.", 'in the thick foggy'),
        again: order('안개가 곧 걷힐 거예요.', ['The fog', 'will clear', 'soon'], 'will 다음에는 clear처럼 원래 모양을 써요.', 'will clears'),
      },
      {
        task: order('오늘 아침은 안개가 껴서 학교가 안 보여요.', ["It's foggy this morning,", 'so', "I can't see", 'the school'], "'그래서'는 so예요. because 뒤에는 이유가 와요.", 'because'),
        again: order('안개가 짙어서 버스가 늦었어요.', ['The fog was thick,', 'so', 'the bus', 'was late'], '지난 일이니까 is가 아니라 was를 써요.', 'is late'),
      },
    ],
    recall: {
      task: type('짙은 안개 속에서는 길이 안 보여요.', "We can't see the road in the ___.", 't____ f__', ['thick fog'], "'짙은 안개'는 thick fog예요."),
      again: type('안개 낀 아침이었어요.', 'It was a ___.', 'f____ m______', ['foggy morning'], "morning을 꾸미니까 fog가 아니라 foggy를 써요."),
    },
    write: [
      {
        scene: '안개 낀 아침이에요. 자전거를 타려는 친구에게 조심하라고 말해 보세요.',
        hint: "It's …으로 날씨를 말하고, Be careful. 또는 Please …로 이어 보세요.",
        models: ["It's foggy. Be careful!", "It's foggy this morning, so please ride slowly.", "I can't see well because it's foggy."],
      },
      {
        scene: '안개 때문에 버스가 늦어서 지각했어요. 선생님께 말씀드려 보세요.',
        hint: "I'm late because … 또는 The fog was …로 시작해 보세요.",
        models: ["I'm late because it was foggy.", 'The fog was thick, so the bus was late.'],
      },
    ],
  },
];
