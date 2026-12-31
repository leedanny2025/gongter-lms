export type Option = { text: string; ok?: true; note: string };

/** gap이 있으면 ___ 자리에 들어갈 말을 고른다. */
export type ChoiceTask = { kind: 'choice'; scene: string; line?: string; ask: string; gap?: string; options: Option[] };
/** extra는 문장에 필요 없는 카드다. */
export type OrderTask = { kind: 'order'; korean: string; chunks: string[]; extra?: string; note: string };
/** ___ 자리에 배운 표현을 직접 쓴다. answers의 첫 번째가 대표 정답이다. */
export type TypeTask = { kind: 'type'; korean: string; gap: string; hint: string; answers: string[]; note: string };
export type Task = ChoiceTask | OrderTask | TypeTask;

/** again은 틀렸을 때 마지막에 다시 나오는, 상황을 바꾼 문제다. */
export type Step = { task: Task; again: Task };

export type Phrase = { english: string; korean: string; example?: string; exampleKorean?: string };

export type WordLesson = {
  word: string;
  /** 자유 문장에서 배운 단어를 쓴 것으로 인정하는 모양 */
  forms: string[];
  meaning: string;
  emoji: string;
  meet: { scene: string; dialog: { who: string; english: string; korean: string }[]; phrases: Phrase[] };
  understand: Step;
  natural: Step;
  expression: Step;
  build: Step[];
  recall: Step;
  write: { scene: string; hint: string; models: string[] }[];
};
