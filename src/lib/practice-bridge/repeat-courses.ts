// Books that follow the same topics TIME by TIME and share the most words at the same TIME.
const pairs: [string, string][] = [
  ['BASIC1', 'GK003'], ['BASIC2', 'GK004'], ['BASIC3', 'GK005'], ['PK001', 'GK001'], ['PK002', 'GK002'],
  ['INTERMEDIATE1', 'GR101'], ['INTERMEDIATE2', 'GR102'], ['INTERMEDIATE3', 'GR103'], ['INTERMEDIATE4', 'GR104'],
];

export function repeatPartner(courseId: string) {
  const pair = pairs.find(item => item.includes(courseId));
  return pair?.find(item => item !== courseId);
}

export const repeatStages = [
  { name: '단어 만나기', size: 4 },
  { name: '단어 다시 보기', size: 6 },
  { name: '문장 뜻 이해', size: 4 },
  { name: '문장 속 단어', size: 4 },
  { name: '문장 만들기', size: 4 },
];
export const repeatQuestionCount = repeatStages.reduce((total, stage) => total + stage.size, 0);
