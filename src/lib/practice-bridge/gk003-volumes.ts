import type { SourceQuestion } from './textbook-extra';

type Choice = [prompt: string, answer: string, wrong: string, wrong2: string];
type Line = [english: string, korean: string];
type Time = { words: Line[]; grammar: Choice[]; lines: [Line, Line, Line, Line] };
type Unit = {
  pages: [string, string, string];
  speaking: { text: string; questions: [Choice, Choice, Choice, Choice] };
  reading: { text: string; questions: [Choice, Choice, Choice, Choice, Choice, Choice] };
  times: [Time, Time, Time];
};

// Exercises and short scenes adapted from the GK003 Unit/Time study guide.
// Each unit follows the guide's Speaking, Reading Step 1, and Step 2/Project sequence.
const units: Unit[] = [
  {
    pages: ['7–12', '13–16', '17–22'],
    speaking: {
      text: 'Mia points to her mouth. Then she points to both ears. Ben points to one eye.',
      questions: [
        ['Mia가 가장 먼저 가리킨 곳은?', '입', '코', '눈'],
        ['Mia가 두 개를 함께 가리킨 신체 부위는?', '귀', '눈', '손'],
        ['Ben은 무엇을 가리켰나요?', '눈', '입', '코'],
        ['Ben이 가리킨 것은 몇 개인가요?', '한 개', '두 개', '세 개'],
      ],
    },
    reading: {
      text: 'I have two eyes and two ears. I have a nose and a mouth. A rabbit has two eyes and two ears, too. Look at its big teeth!',
      questions: [
        ['“I”의 눈은 몇 개인가요?', '두 개', '한 개', '세 개'],
        ['토끼의 어느 부분이 크다고 했나요?', '이빨', '눈', '코'],
        ['사람과 토끼가 모두 두 개씩 가진 것은?', '눈과 귀', '코와 입', '입과 귀'],
        ['“I”가 하나씩 가지고 있다고 말한 것은?', '코와 입', '눈과 귀', '눈과 코'],
        ['마지막에 보라고 한 것은 누구의 이빨인가요?', '토끼', '말하는 아이', '강아지'],
        ['이 글의 제목으로 가장 알맞은 것은?', '나와 토끼의 얼굴', '토끼가 좋아하는 음식', '토끼의 하루'],
      ],
    },
    times: [
      { words: [['mouth', '입'], ['ear', '귀'], ['eye', '눈'], ['nose', '코']],
        grammar: [['한 개를 가리켜요. What ___ this?', 'is', 'are', 'am'],
          ['귀 두 개를 가리켜요. What are ___?', 'these', 'this', 'it'],
          ['They ___ ears.', 'are', 'is', 'am']],
        lines: [['What is this?', '이것은 무엇인가요?'], ['They are ears.', '그것들은 귀예요.'],
          ['It is a mouth.', '그건 입이에요.'], ['What are these?', '이것들은 무엇인가요?']] },
      { words: [['big', '큰'], ['small', '작은'], ['face', '얼굴'], ['teeth', '이빨들']],
        grammar: [['I ___ two eyes.', 'have', 'has', 'having'],
          ['A rabbit ___ two ears.', 'has', 'have', 'having'],
          ['두 개라는 뜻을 살려요. two ___', 'ears', 'ear', 'an ear']],
        lines: [['I have two eyes.', '눈이 두 개 있어요.'], ['It has big teeth.', '그 동물은 큰 이빨이 있어요.'],
          ['It has a nose.', '그 동물은 코가 있어요.'], ['I have two ears.', '귀가 두 개 있어요.']] },
      { words: [['hair', '머리카락'], ['his', '그의'], ['color', '색깔'], ['have', '가지고 있다']],
        grammar: [['___ his mouth big?', 'Is', 'Are', 'Am'],
          ['___ his ears small?', 'Are', 'Is', 'Am'],
          ['한 개를 가리켜요. It is ___ nose.', 'a', 'an', 'two']],
        lines: [['Is his mouth big?', '그의 입은 큰가요?'], ['Are his ears small?', '그의 귀는 작은가요?'],
          ['It has big teeth.', '그 동물은 큰 이빨이 있어요.'], ['I have a nose and a mouth.', '코와 입이 있어요.']] },
    ],
  },
  {
    pages: ['23–28', '29–32', '33–38'],
    speaking: {
      text: 'Jin and Mia play a senses game. Jin sees a yellow card. Mia hears a bell. Then they touch a soft toy.',
      questions: [
        ['Jin은 무엇을 보았나요?', '노란 카드', '종', '인형'],
        ['Mia는 어떤 소리를 들었나요?', '종 소리', '박수 소리', '피아노 소리'],
        ['둘은 마지막에 무엇을 만졌나요?', '부드러운 인형', '종', '노란 카드'],
        ['이 놀이는 무엇을 써 보는 놀이인가요?', '감각', '시간 읽기', '숫자 세기'],
      ],
    },
    reading: {
      text: 'It is spring. A little frog wakes up and looks around. It sees green grass, small buds, bees and yellow butterflies. Then it jumps into a pond. Splash!',
      questions: [
        ['어느 계절인가요?', '봄', '겨울', '가을'],
        ['잠에서 깬 동물은?', '개구리', '토끼', '새'],
        ['나비의 색은?', '노란색', '파란색', '빨간색'],
        ['개구리는 어디에 뛰어들었나요?', '연못', '바다', '상자'],
        ['“Splash!”와 어울리는 장면은?', '물에 뛰어드는 장면', '꽃을 냄새 맡는 장면', '새가 하늘을 나는 장면'],
        ['개구리는 풀을 보기 전에 무엇을 했나요?', '주위를 둘러봤어요.', '연못에 뛰어들었어요.', '다시 잠들었어요.'],
      ],
    },
    times: [
      { words: [['see', '보다'], ['hear', '듣다'], ['smell', '냄새를 맡다'], ['touch', '만지다']],
        grammar: [['Can you ___ like me?', 'see', 'sees', 'seeing'],
          ['Can you hear me? — Yes, I ___.', 'can', 'am', 'do'],
          ['능력을 물어요. ___ you smell it?', 'Can', 'Are', 'Is']],
        lines: [['Can you see like me?', '나처럼 볼 수 있나요?'], ['Can you hear like me?', '나처럼 들을 수 있나요?'],
          ['Yes, I can.', '네, 할 수 있어요.'], ['Can you smell like me?', '나처럼 냄새를 맡을 수 있나요?']] },
      { words: [['grass', '풀'], ['bud', '꽃봉오리'], ['bee', '벌'], ['butterfly', '나비']],
        grammar: [['A little frog ___ up.', 'wakes', 'wake', 'waking'],
          ['It ___ around.', 'looks', 'look', 'looking'],
          ['It ___ green grass.', 'sees', 'see', 'seeing']],
        lines: [['A little frog wakes up.', '작은 개구리가 잠에서 깨요.'], ['It sees green grass.', '그 개구리는 초록색 풀을 봐요.'],
          ['It looks around.', '그 개구리는 주위를 둘러봐요.'], ['Spring is coming.', '봄이 오고 있어요.']] },
      { words: [['pond', '연못'], ['spring', '봄'], ['look around', '주위를 둘러보다'], ['wake up', '잠에서 깨다']],
        grammar: [['연못 안으로 뛰어들어요. It jumps ___ the pond.', 'into', 'from', 'over'],
          ['노란 나비를 골라요.', 'yellow butterflies', 'butterflies yellow', 'yellow butterflys'],
          ['잎이나 꽃의 작은 싹이 여러 개예요.', 'small buds', 'buds small', 'smalls bud']],
        lines: [['It jumps into the pond.', '그 개구리가 연못으로 뛰어들어요.'], ['It sees yellow butterflies.', '그 개구리는 노란 나비들을 봐요.'],
          ['It sees small buds.', '그 개구리는 작은 꽃봉오리들을 봐요.'], ['It sees busy bees.', '그 개구리는 바삐 움직이는 벌들을 봐요.']] },
    ],
  },
  {
    pages: ['39–44', '45–48', '49–53'],
    speaking: {
      text: 'At snack time, the salt tastes salty. The lemon tastes sour. The cookie tastes sweet. Mia chooses the cookie.',
      questions: [
        ['레몬은 어떤 맛인가요?', '신맛', '단맛', '짠맛'],
        ['단맛이 나는 것은?', '쿠키', '소금', '레몬'],
        ['Mia가 고른 간식은?', '쿠키', '레몬', '소금'],
        ['짠맛은 무엇의 맛인가요?', '소금', '레몬', '쿠키'],
      ],
    },
    reading: {
      text: 'Mom drinks coffee, but it is too bitter for me. Dad has green tea, but it is too hot. My milk is cold and just right. I ask for some more.',
      questions: [
        ['엄마가 마시는 것은?', '커피', '우유', '녹차'],
        ['아빠의 녹차는 아이에게 어떤가요?', '너무 뜨거워요.', '너무 차가워요.', '너무 달아요.'],
        ['아이가 더 달라고 한 것은?', '우유', '녹차', '커피'],
        ['아이가 커피를 좋아하지 않는 이유는?', '너무 써서', '너무 매워서', '너무 차가워서'],
        ['아이에게 딱 맞는 것은?', '차가운 우유', '뜨거운 녹차', '쓴 커피'],
        ['가족은 같은 음료를 마시나요?', '아니요, 모두 달라요.', '네, 모두 우유를 마셔요.', '네, 모두 녹차를 마셔요.'],
      ],
    },
    times: [
      { words: [['salty', '짠'], ['sour', '신'], ['bitter', '쓴'], ['sweet', '단']],
        grammar: [['짠맛을 말해요. It ___ salty.', 'is', 'are', 'am'],
          ['레몬 한 개예요. It is ___ lemon.', 'a', 'an', 'two'],
          ['무엇인지 물어요. What ___ it?', 'is', 'are', 'am']],
        lines: [['What is it?', '그건 무엇인가요?'], ['It is a lemon.', '그건 레몬이에요.'],
          ['It is sour.', '그건 신맛이에요.'], ['It is salty.', '그건 짠맛이에요.']] },
      { words: [['coffee', '커피'], ['green tea', '녹차'], ['milk', '우유'], ['drink', '마시다']],
        grammar: [['Mom ___ coffee.', 'drinks', 'drink', 'drinking'],
          ['I ___ milk.', 'drink', 'drinks', 'drinking'],
          ['나에게 너무 쓰다는 뜻이에요. It is ___ bitter for me.', 'too', 'two', 'to']],
        lines: [['Mom drinks coffee.', '엄마는 커피를 마셔요.'], ['I drink milk.', '나는 우유를 마셔요.'],
          ['Dad drinks green tea.', '아빠는 녹차를 마셔요.'], ['It is too bitter for me.', '내 입에는 너무 써요.']] },
      { words: [['hot', '뜨거운'], ['cold', '차가운'], ['more', '더 많은'], ['just right', '딱 알맞은']],
        grammar: [['나에게 딱 맞아요. It is just right ___ me.', 'for', 'from', 'at'],
          ['Can I ___ some more?', 'have', 'has', 'having'],
          ['뜨겁지 않고 차갑다는 뜻이에요. It is nice and ___.', 'cold', 'hot', 'warm']],
        lines: [['It is just right for me.', '나에게 딱 맞아요.'], ['Can I have some more?', '조금 더 먹어도 될까요?'],
          ['It is nice and cold.', '시원하고 좋아요.'], ['It is too hot for me.', '나에게는 너무 뜨거워요.']] },
    ],
  },
  {
    pages: ['54–55', '56–57', '58–60'],
    speaking: {
      text: 'Dad is watching TV. The child sneaks over and tickles Dad’s feet. Then the child runs away.',
      questions: [
        ['아빠가 처음에 하는 일은?', 'TV 보기', '책 읽기', '잠자기'],
        ['아이는 아빠의 어디를 간질였나요?', '발', '코', '손'],
        ['간질인 뒤 아이가 한 일은?', '달아났어요.', 'TV를 봤어요.', '잠들었어요.'],
        ['아이의 행동을 순서대로 말하면?', '다가가기 → 간질이기 → 달아나기', '달아나기 → 간질이기 → 다가가기', '간질이기 → 달아나기 → 다가가기'],
      ],
    },
    reading: {
      text: 'Dad is watching TV. I can tickle his feet, his armpit and his neck. I make silly faces and run away. “Chase me, Dad!”',
      questions: [
        ['아빠는 무엇을 보고 있나요?', 'TV', '사진', '휴대전화'],
        ['아이가 간질이지 않은 곳은?', '아빠의 코', '아빠의 발', '아빠의 목'],
        ['“Chase me!”라는 말을 듣는 사람은?', '아빠', '엄마', '친구'],
        ['아이의 표정은 어떤가요?', '장난스러워요.', '화가 났어요.', '슬퍼요.'],
        ['맨 마지막에 아이는 아빠에게 무엇을 해 달라고 하나요?', '쫓아오라고 해요.', 'TV를 끄라고 해요.', '잠자라고 해요.'],
        ['이 장면과 가장 잘 어울리는 것은?', '아빠와 장난치기', '아빠와 쇼핑하기', '아빠와 책 읽기'],
      ],
    },
    times: [
      { words: [['watch', '지켜보다, 시청하다'], ['tickle', '간질이다'], ['feet', '발 (복수)'], ['armpit', '겨드랑이']],
        grammar: [['Dad ___ watching TV.', 'is', 'are', 'am'],
          ['지금 TV를 보고 있어요. Dad is ___ TV.', 'watching', 'watches', 'watch'],
          ['아빠의 발을 말해요. ___ feet', 'his', 'he', 'him']],
        lines: [['Dad is watching TV.', '아빠는 TV를 보고 있어요.'], ['I can tickle his feet.', '나는 아빠의 발을 간질일 수 있어요.'],
          ['I can run away.', '나는 달아날 수 있어요.'], ['I can tickle his armpit.', '나는 아빠의 겨드랑이를 간질일 수 있어요.']] },
      { words: [['neck', '목'], ['run away', '달아나다'], ['make faces', '우스운 표정을 짓다'], ['chase', '쫓다']],
        grammar: [['I can ___ his neck.', 'tickle', 'tickles', 'tickling'],
          ['I can ___ faces.', 'make', 'makes', 'making'],
          ['I can ___ away.', 'run', 'runs', 'running']],
        lines: [['I can tickle his neck.', '나는 아빠의 목을 간질일 수 있어요.'], ['I can make faces.', '나는 우스운 표정을 지을 수 있어요.'],
          ['I can tickle his feet.', '나는 아빠의 발을 간질일 수 있어요.'], ['Chase me, Dad!', '아빠, 나를 쫓아와요!']] },
      { words: [['face', '얼굴'], ['run', '달리다'], ['away', '멀리, 떨어져'], ['feet', '발 (복수)']],
        grammar: [['시키는 말이에요. ___ me, Dad!', 'Chase', 'Chases', 'Chasing'],
          ['‘나를’ 쫓아오라고 말해요. Chase ___, Dad!', 'me', 'my', 'I'],
          ['무엇을 할 수 있는지 말해요. I ___ make faces.', 'can', 'am', 'is']],
        lines: [['Chase me, Dad!', '아빠, 나를 쫓아와요!'], ['I can run away.', '나는 달아날 수 있어요.'],
          ['Dad is watching TV.', '아빠는 TV를 보고 있어요.'], ['I can make faces.', '나는 우스운 표정을 지을 수 있어요.']] },
    ],
  },
  {
    pages: ['5–11', '12–16', '17–20'],
    speaking: {
      text: 'Leo shows Mia a family photo. He points to his aunt, then his uncle. The little boy next to his uncle is Leo.',
      questions: [
        ['Leo가 Mia에게 보여 준 것은?', '가족사진', '학교 지도', '숙제'],
        ['Leo가 사진에서 먼저 가리킨 사람은?', '이모나 고모', '삼촌', '할머니'],
        ['사진 속 작은 남자아이는 누구인가요?', 'Leo', 'Mia', '삼촌'],
        ['작은 남자아이는 누구 옆인가요?', '삼촌', '이모나 고모', '할아버지'],
      ],
    },
    reading: {
      text: 'My family is small. Here are my father, my mother and my brother. I do not have a sister. My family loves me, and I love them all.',
      questions: [
        ['어떤 가족을 소개하나요?', '작은 가족', '아주 큰 가족', '친구의 가족'],
        ['소개하는 아이에게 없는 가족은?', '자매', '형제', '엄마'],
        ['아이가 소개한 사람은?', '아빠, 엄마, 형제', '아빠, 엄마, 자매', '아빠, 할머니, 삼촌'],
        ['아이는 가족을 어떻게 생각하나요?', '모두 사랑해요.', '두려워해요.', '화가 났어요.'],
        ['마지막 문장의 “them”은 누구를 뜻하나요?', '아이의 가족', '친구들', '선생님들'],
        ['이야기에 어울리는 제목은?', '나는 우리 가족을 사랑해요', '우리 반의 하루', '친구와 놀기'],
      ],
    },
    times: [
      { words: [['aunt', '이모, 고모'], ['uncle', '삼촌'], ['cousin', '사촌'], ['grandmother', '할머니']],
        grammar: [['여성인 가족을 가리켜요. Who is ___?', 'she', 'he', 'they'],
          ['남성인 가족을 가리켜요. ___ is my uncle.', 'He', 'She', 'They'],
          ['___ is my aunt.', 'She', 'I', 'They']],
        lines: [['Who is she?', '그녀는 누구인가요?'], ['He is my uncle.', '그는 내 삼촌이에요.'],
          ['That is me.', '저건 나예요.'], ['She is my aunt.', '그녀는 내 이모예요.']] },
      { words: [['father', '아버지'], ['mother', '어머니'], ['brother', '형제'], ['sister', '자매']],
        grammar: [['This ___ my father.', 'is', 'are', 'am'],
          ['가족이 작다고 말해요. I have a ___ family.', 'small', 'long', 'tall'],
          ['자매가 한 명도 없어요. I have ___ sisters.', 'no', 'a', 'one']],
        lines: [['This is my father.', '이분은 내 아버지예요.'], ['I have no sisters.', '나는 자매가 없어요.'],
          ['This is my brother.', '이 사람은 내 형제예요.'], ['I have a small family.', '우리 가족은 식구가 적어요.']] },
      { words: [['family', '가족'], ['love', '사랑하다'], ['give', '주다'], ['me', '나를, 나에게']],
        grammar: [['‘그들 모두를’이라고 말해요. I love ___ all.', 'them', 'they', 'their'],
          ['가족 여러 사람에 대해 말해요. They ___ me love.', 'give', 'gives', 'giving'],
          ['여러 사람이 나를 사랑해요. ___ love me.', 'They', 'He', 'She']],
        lines: [['I love them all.', '나는 그들을 모두 사랑해요.'], ['This is my mother.', '이분은 내 어머니예요.'],
          ['This is my brother.', '이 사람은 내 형제예요.'], ['They give me love.', '그들은 나에게 사랑을 줘요.']] },
    ],
  },
  {
    pages: ['21–27', '28–32', '33–36'],
    speaking: {
      text: 'At career day, Mina meets a doctor and a firefighter. The doctor helps sick people. The firefighter shows them a helmet. Their teacher takes a photo.',
      questions: [
        ['아픈 사람을 돕는 사람은?', '의사', '소방관', '선생님'],
        ['헬멧을 보여 준 사람은?', '소방관', '의사', '경찰관'],
        ['사진은 누가 찍었나요?', '선생님', '의사', '소방관'],
        ['이날 Mina가 만난 두 사람의 직업은?', '의사와 소방관', '요리사와 경찰관', '의사와 요리사'],
      ],
    },
    reading: {
      text: 'It is eight o’clock. I walk to school. I wave first to the crossing guard, then to the police officer. I wave to the street cleaner and my teacher, Ms. Scott, too.',
      questions: [
        ['아이는 몇 시에 학교로 가나요?', '여덟 시', '일곱 시', '아홉 시'],
        ['아이는 어떻게 학교에 가나요?', '걸어서', '버스로', '자전거로'],
        ['처음으로 인사하는 사람은?', '횡단보도 안전 지도원', '경찰관', '선생님'],
        ['횡단보도 안전 지도원 다음으로 만난 사람은?', '경찰관', '선생님', '도로 청소원'],
        ['Ms. Scott은 누구인가요?', '선생님', '의사', '소방관'],
        ['이 글에 알맞은 제목은?', '학교 가는 길', '병원 가는 날', '집에서 보내는 하루'],
      ],
    },
    times: [
      { words: [['firefighter', '소방관'], ['doctor', '의사'], ['cook', '요리사'], ['police officer', '경찰관']],
        grammar: [['남성 한 사람의 직업을 물어요. What ___ he?', 'is', 'are', 'am'],
          ['She is ___ doctor.', 'a', 'an', 'two'],
          ['‘그는’이라고 말해요. ___ is a firefighter.', 'He', 'She', 'They']],
        lines: [['He is a firefighter.', '그는 소방관이에요.'], ['She is a doctor.', '그녀는 의사예요.'],
          ['What is he?', '그의 직업은 무엇인가요?'], ['What is she?', '그녀의 직업은 무엇인가요?']] },
      { words: [['walk', '걸어가다'], ['wave', '손을 흔들다'], ['crossing guard', '횡단보도 안전 지도원'], ['street cleaner', '도로 청소원']],
        grammar: [['학교로 가는 방향을 나타내요. I walk ___ school.', 'to', 'at', 'on'],
          ['경찰관에게 손을 흔들어요. I wave ___ the police officer.', 'to', 'from', 'with'],
          ['매일 하는 일을 말해요. I ___ to school every morning.', 'walk', 'walks', 'walking']],
        lines: [['I walk to school.', '나는 학교에 걸어가요.'], ['I wave to the police officer.', '나는 경찰관에게 손을 흔들어요.'],
          ['I wave to the street cleaner.', '나는 도로 청소원에게 손을 흔들어요.'], ['I wave to the crossing guard.', '나는 횡단보도 안전 지도원에게 손을 흔들어요.']] },
      { words: [['school', '학교'], ['morning', '아침'], ['eight o’clock', '여덟 시'], ['teacher', '선생님']],
        grammar: [['___ is eight o’clock.', 'It', 'I', 'They'],
          ['‘좋은 아침이에요!’라고 인사해요.', 'Good morning!', 'Good night!', 'See you tomorrow!'],
          ['‘내 선생님’이라고 말해요. ___ teacher', 'my', 'me', 'I']],
        lines: [['It is eight o’clock.', '여덟 시예요.'], ['I wave to my teacher.', '나는 내 선생님께 손을 흔들어요.'],
          ['Good morning!', '좋은 아침이에요!'], ['I walk to school.', '나는 학교에 걸어가요.']] },
    ],
  },
  {
    pages: ['37–43', '44–48', '49–52'],
    speaking: {
      text: 'At the supermarket, Dad asks what everyone wants. Hana wants bread. Ben wants cheese. Dad picks up some cookies for everyone.',
      questions: [
        ['가족은 어디에 있나요?', '슈퍼마켓', '도서관', '공원'],
        ['Hana가 원하는 것은?', '빵', '치즈', '쿠키'],
        ['Ben이 원하는 것은?', '치즈', '빵', '우유'],
        ['아빠는 모두를 위해 무엇을 골랐나요?', '쿠키', '빵', '치즈'],
      ],
    },
    reading: {
      text: 'Welcome to my town! I visit the park and the library. There is a pet shop and a bookstore, too. My favorite place is the ice cream shop.',
      questions: [
        ['아이가 소개하는 곳은?', '자기 동네', '자기 교실', '자기 집'],
        ['글에 나온 책을 빌릴 수 있는 곳은?', '도서관', '아이스크림 가게', '반려동물 가게'],
        ['아이가 가장 좋아하는 곳은?', '아이스크림 가게', '서점', '공원'],
        ['글에 나오지 않는 장소는?', '병원', '공원', '서점'],
        ['“My favorite place”는 무엇을 뜻하나요?', '내가 가장 좋아하는 곳', '내가 처음 간 곳', '우리 집에서 가장 먼 곳'],
        ['이 글에 어울리는 제목은?', '우리 동네에 놀러 오세요', '아이스크림 만드는 법', '학교에서 만난 친구'],
      ],
    },
    times: [
      { words: [['bread', '빵'], ['cheese', '치즈'], ['cookies', '쿠키 (복수)'], ['supermarket', '슈퍼마켓']],
        grammar: [['무엇을 원하는지 물어요. What ___ you want?', 'do', 'does', 'are'],
          ['I ___ some bread.', 'want', 'wants', 'wanting'],
          ['몇 개라는 뜻으로 복수에 어울리는 말을 골라요. I want ___ cookies.', 'some', 'a', 'an']],
        lines: [['What do you want?', '무엇을 원하나요?'], ['I want some cheese.', '나는 치즈를 조금 원해요.'],
          ['I want some cookies.', '나는 쿠키를 좀 원해요.'], ['I want some bread.', '나는 빵을 좀 원해요.']] },
      { words: [['town', '동네'], ['park', '공원'], ['library', '도서관'], ['pet shop', '반려동물 가게']],
        grammar: [['I ___ to the library.', 'go', 'goes', 'going'],
          ['‘공원에 가요.’ I go ___ the park.', 'to', 'from', 'at'],
          ['도서관을 말해요. I go to the ___.', 'library', 'park', 'pet shop']],
        lines: [['I go to the library.', '나는 도서관에 가요.'], ['I go to the park.', '나는 공원에 가요.'],
          ['I go to the pet shop.', '나는 반려동물 가게에 가요.'], ['Welcome to my town!', '우리 동네에 오신 걸 환영해요!']] },
      { words: [['bookstore', '서점'], ['ice cream shop', '아이스크림 가게'], ['favorite', '가장 좋아하는'], ['place', '장소']],
        grammar: [['There ___ many places to go.', 'are', 'is', 'am'],
          ['‘내가 가장 좋아하는 곳’이에요. my ___ place', 'favorite', 'many', 'some'],
          ['The ice cream shop ___ my favorite place.', 'is', 'are', 'am']],
        lines: [['The ice cream shop is my favorite place.', '아이스크림 가게는 내가 가장 좋아하는 곳이에요.'], ['I go to the bookstore.', '나는 서점에 가요.'],
          ['There are many places to go.', '갈 만한 곳이 많이 있어요.'], ['I go to the pet shop.', '나는 반려동물 가게에 가요.']] },
    ],
  },
  {
    pages: ['53–55', '56–57', '58–60'],
    speaking: {
      text: 'When my finger hurts, Mom kisses it. When my tummy hurts, Mom rubs it gently. I tell her I feel better.',
      questions: [
        ['엄마가 입을 맞추는 곳은?', '손가락', '배', '무릎'],
        ['배가 아프면 엄마는 무엇을 하나요?', '살살 문질러 줘요.', '물로 씻어요.', '붕대를 감아요.'],
        ['아이는 마지막에 기분이 어떤가요?', '좀 나아졌어요.', '더 아파요.', '몹시 화가 나요.'],
        ['손가락이 아픈 사람은 누구인가요?', '이야기하는 아이', '엄마', '친구'],
      ],
    },
    reading: {
      text: 'My finger hurts. Mom kisses it, and I feel better. Later, my tummy hurts, so she rubs it. I am sad, and Mom gives me a hug. To me, she is the best doctor in the world!',
      questions: [
        ['처음에 아픈 곳은?', '손가락', '발가락', '어깨'],
        ['나중에 또 아픈 곳은?', '배', '머리', '등'],
        ['아이가 슬플 때 엄마는 무엇을 하나요?', '안아 줘요.', '책을 읽어요.', '노래를 불러요.'],
        ['아이는 엄마를 어떤 사람에 비유하나요?', '세상에서 가장 좋은 의사', '세상에서 가장 좋은 요리사', '세상에서 가장 좋은 선생님'],
        ['첫 장면에서 엄마가 입을 맞춘 뒤 아이는?', '좀 나아졌어요.', '더 아파졌어요.', '배고파졌어요.'],
        ['이야기에 어울리는 제목은?', '나를 돌봐 주는 엄마', '친구와 달리기', '새 의사 만나기'],
      ],
    },
    times: [
      { words: [['finger', '손가락'], ['tummy', '배'], ['hurt', '아프다'], ['kiss', '입을 맞추다']],
        grammar: [['My finger ___.', 'hurts', 'hurt', 'hurting'],
          ['‘내 배’라고 말해요. ___ tummy', 'My', 'Me', 'I'],
          ['오늘 배가 아파요. My ___ hurts.', 'tummy', 'finger', 'foot']],
        lines: [['My finger hurts.', '내 손가락이 아파요.'], ['My tummy hurts.', '내 배가 아파요.'],
          ['Mom kisses my finger.', '엄마가 내 손가락에 입을 맞춰요.'], ['Now I feel better.', '이제 좀 나아졌어요.']] },
      { words: [['rub', '문지르다'], ['hug', '포옹'], ['sad', '슬픈'], ['feel better', '좀 나아지다']],
        grammar: [['Mom ___ my tummy.', 'rubs', 'rub', 'rubbing'],
          ['She ___ me a hug.', 'gives', 'give', 'giving'],
          ['Mom ___ my finger.', 'kisses', 'kiss', 'kissing']],
        lines: [['Mom rubs my tummy.', '엄마가 내 배를 문질러 줘요.'], ['She gives me a hug.', '그녀가 나를 안아 줘요.'],
          ['I am sad.', '나는 슬퍼요.'], ['Mom kisses my finger.', '엄마가 내 손가락에 입을 맞춰요.']] },
      { words: [['best', '가장 좋은'], ['doctor', '의사'], ['world', '세상'], ['hug', '포옹']],
        grammar: [['‘가장 좋은 의사’라는 표현을 완성해요. the ___ doctor', 'best', 'better', 'good'],
          ['세상에서 최고라는 표현을 완성해요. the best doctor ___ the world', 'in', 'on', 'from'],
          ['‘내가 나아졌어요.’라고 말해요. Now I ___ better.', 'feel', 'feels', 'feeling']],
        lines: [['Mom is the best doctor in the world!', '엄마는 세상에서 가장 좋은 의사예요!'], ['Now I feel better.', '이제 좀 나아졌어요.'],
          ['She gives me a hug.', '그녀가 나를 안아 줘요.'], ['Mom rubs my tummy.', '엄마가 내 배를 문질러 줘요.']] },
    ],
  },
];

const contraction = (line: string) => line
  .replace(/^I am\b/, 'I’m')
  .replace(/^(It|He|She|What|Who) is\b/, '$1’s')
  .replace(/^They are\b/, 'They’re');

export function gk003FollowupQuestions(): SourceQuestion[] {
  return units.flatMap((unit, index) => unit.times.flatMap((time, step) => {
    const textbookTime = 13 + index * 3 + step;
    const volume = index < 4 ? 2 : 3;
    const prefix = 'Q-GK003-V' + volume + '-T' + textbookTime;
    const section = step === 0 ? unit.speaking : unit.reading;
    const sourceFile = 'GK003 Unit·Time별 학습 정리 · Vol.' + volume;
    const sourcePage = '원본 가이드 p.' + unit.pages[step];
    const rows: SourceQuestion[] = [];
    const add = (kind: string, prompt: string, answer: string, distractors: string[], explanation: string, passage = '') => {
      const alternate = kind === '활용영작' ? contraction(answer) : answer;
      rows.push({ id: prefix + '-' + String(rows.length + 1).padStart(3, '0'),
        courseId: 'GK003', textbookTime, kind, prompt, answer, distractors, explanation, passage,
        acceptedAnswers: alternate !== answer ? [alternate] : [], sourceFile, sourcePage });
    };
    for (const [word, meaning] of time.words) {
      add('단어', '🌱 1단계 · “' + word + '”의 뜻은?', meaning,
        time.words.filter(([other]) => other !== word).map(([, gloss]) => gloss).slice(0, 2), word + ' → ' + meaning);
    }
    for (const [prompt, answer, wrong, wrong2] of time.grammar) {
      add('문장', '🧱 문장 만들기 · ' + prompt, answer, [wrong, wrong2], prompt.includes('___') ? prompt.replace('___', answer) : answer);
    }
    const selections = step === 2 ? [2, 3, 4, 5] : [0, 1, 2, 3];
    for (const questionIndex of selections) {
      const [prompt, answer, wrong, wrong2] = section.questions[questionIndex];
      add('문장', '🔎 이야기 단서 · ' + prompt, answer, [wrong, wrong2], answer, section.text);
    }
    for (const [english, korean] of time.lines.slice(0, 2)) {
      add('활용영작', '✍️ 내가 말해 보기 · 다음을 영어로 쓰세요: ' + korean, english, [], english + ' → ' + korean);
    }
    const [thirdEnglish, thirdKorean] = time.lines[2];
    add('문장', '🧱 문장 만들기 · 이 문장은 무슨 뜻일까요?\n' + thirdEnglish, thirdKorean,
      time.lines.slice(0, 2).map(([, korean]) => korean), thirdEnglish + ' → ' + thirdKorean);
    const [fourthEnglish, fourthKorean] = time.lines[3];
    add('문장', '🧱 문장 만들기 · 뜻에 맞는 영어 문장을 골라요.\n' + fourthKorean, fourthEnglish,
      time.lines.slice(0, 2).map(([english]) => english), fourthEnglish + ' → ' + fourthKorean);
    return rows;
  }));
}
