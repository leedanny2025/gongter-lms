export const samplePassage = {
  id: 'gk003-time03-original-sample-v1', courseId: 'GK003', volume: 1, time: 3,
  title: 'GK003 TIME 03 원본 샘플 지문',
  text: 'It is sunny today. I can see a red bird in the tree. We can play outside.',
  notice: '실제 교재 내용이 아닌 평가 기능 확인용 원본 샘플입니다.',
};

export const sampleQuestions = [
  { id: 'weather', prompt: 'What is the weather like today?', hint: '오늘 날씨는 어떤가요?', options: [
    { id: 'sunny', text: 'It is sunny.' }, { id: 'rainy', text: 'It is rainy.' }, { id: 'snowy', text: 'It is snowy.' },
  ], correctOptionId: 'sunny' },
  { id: 'bird', prompt: 'What can the speaker see in the tree?', hint: '나무에서 무엇을 볼 수 있나요?', options: [
    { id: 'bird', text: 'A red bird.' }, { id: 'cat', text: 'A black cat.' }, { id: 'ball', text: 'A blue ball.' },
  ], correctOptionId: 'bird' },
] as const;

export const publicQuestions = sampleQuestions.map(({id,prompt,hint,options}) => ({id,prompt,hint,options}));
