import type { Student } from './types';

const nameCollator = new Intl.Collator('ko-KR', { numeric: true });

export function normalizeStudentGrade(value?: string): string | null {
  const grade = (value || '').trim().replace(/\s+/g, '');
  const match = /^(초등학교|초등|초|중학교|중등|중|고등학교|고등|고)([1-6])(?:학년)?$/.exec(grade);
  if (!match) return null;
  const stage = match[1].startsWith('초') ? '초' : match[1].startsWith('중') ? '중' : '고';
  const year = Number(match[2]);
  if (stage !== '초' && year > 3) return null;
  return `${stage}${year}`;
}

function gradeSortKey(student: Pick<Student, 'grade'>): string {
  const grade = normalizeStudentGrade(student.grade);
  if (!grade) return '9';
  const group = grade.startsWith('초') ? '0' : grade.startsWith('중') ? '1' : '2';
  return `${group}${grade.slice(1)}`;
}

export function compareStudentsByGrade(a: Pick<Student, 'id' | 'name' | 'grade'>, b: Pick<Student, 'id' | 'name' | 'grade'>): number {
  return gradeSortKey(a).localeCompare(gradeSortKey(b))
    || nameCollator.compare(a.name, b.name)
    || a.id.localeCompare(b.id);
}

export function studentGradeNumbers(students: Pick<Student, 'id' | 'name' | 'grade'>[]): Map<string, string> {
  const counts = new Map<string, number>();
  const numbers = new Map<string, string>();
  for (const student of [...students].sort(compareStudentsByGrade)) {
    const grade = normalizeStudentGrade(student.grade);
    if (!grade) continue;
    const number = (counts.get(grade) || 0) + 1;
    counts.set(grade, number);
    numbers.set(student.id, `${grade}-${String(number).padStart(2, '0')}`);
  }
  return numbers;
}
