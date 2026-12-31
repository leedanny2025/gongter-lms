import { basic1Time1 } from './basic1-time1';

export type VocabPart = 1 | 2;
export const vocabTitle = 'Basic 1 · TIME 01';
export const vocabLessons = (part: VocabPart) => part === 1 ? basic1Time1.slice(0, 2) : basic1Time1.slice(2);
