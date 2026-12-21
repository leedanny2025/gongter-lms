export const textbookStages = [
  { name: '어휘 1 · 단어 뜻', size: 6 },
  { name: '어휘 2 · 어울리는 표현', size: 5 },
  { name: '어휘 3 · 이야기 속 단어', size: 3 },
  { name: '문장 1 · 뜻 이해', size: 4 },
  { name: '문장 2 · 단어 배열', size: 4 },
  { name: '문장 3 · 이야기 이해', size: 3 },
];

export const textbookQuestionCount = textbookStages.reduce((total, stage) => total + stage.size, 0);

export function stageAt(index: number, sizes?: number[]) {
  if (!sizes) return Math.floor(index / 5);
  let end = 0;
  return sizes.findIndex(size => index < (end += size));
}
