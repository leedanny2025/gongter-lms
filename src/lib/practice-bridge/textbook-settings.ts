export type TextbookDifficulty = 'easy' | 'standard' | 'challenge';
export const DEFAULT_TEXTBOOK_DIFFICULTIES: TextbookDifficulty[] = ['easy', 'standard', 'standard', 'easy', 'standard', 'challenge'];

const textbookCourseId = /^(?:PK\d{3}|GK\d{3}|GR\d{3}|BASIC[1-3]|INTERMEDIATE[1-4]|ADVANCED[1-4])$/;
const FB_URL = 'https://gongteo--lms-default-rtdb.firebaseio.com';

export function validTextbookDifficulties(value: unknown): value is TextbookDifficulty[] {
  return Array.isArray(value) && value.length === 6
    && value.every(level => level === 'easy' || level === 'standard' || level === 'challenge');
}

export async function readTextbookDifficulties(courseId: string): Promise<TextbookDifficulty[]> {
  if (!textbookCourseId.test(courseId)) throw new Error('교재 과정이 올바르지 않아요.');
  const response = await fetch(`${FB_URL}/lms/textbookDifficulty/${courseId}.json`, { cache: 'no-store' });
  if (!response.ok) throw new Error('교재 난이도를 불러오지 못했어요.');
  const value = await response.json() as unknown;
  if (validTextbookDifficulties(value)) return value;
  if (Array.isArray(value) && value.length === 4) {
    const [word, sentence, story, review] = value;
    const migrated = [word, sentence, story, sentence, sentence, review];
    if (validTextbookDifficulties(migrated)) return migrated;
  }
  return [...DEFAULT_TEXTBOOK_DIFFICULTIES];
}

export async function writeTextbookDifficulties(courseId: string, value: TextbookDifficulty[]): Promise<void> {
  if (!textbookCourseId.test(courseId) || !validTextbookDifficulties(value)) throw new Error('난이도 설정을 확인해 주세요.');
  const response = await fetch(`${FB_URL}/lms/textbookDifficulty/${courseId}.json`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value),
  });
  if (!response.ok) throw new Error('교재 난이도를 저장하지 못했어요.');
}
