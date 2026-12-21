import type { Student } from './types';

const nameCollator = new Intl.Collator('ko-KR', { numeric: true });
type LevelStudent = Pick<Student, 'id' | 'name' | 'level' | 'levelNumber'>;

export function normalizeStudentLevel(value?: string): string | null {
  const level = (value || '').trim().replace(/\s+/g, '').toUpperCase();
  return /^(?:PK|GK|GR)\d{3}$/.test(level) ? level : null;
}

function levelSortKey(student: Pick<Student, 'level'>): string {
  const level = normalizeStudentLevel(student.level);
  if (!level) return '9';
  const group = level.startsWith('PK') ? '0' : level.startsWith('GK') ? '1' : '2';
  return `${group}${level.slice(2)}`;
}

function savedNumber(student: LevelStudent): number | null {
  const level = normalizeStudentLevel(student.level);
  const match = level && new RegExp(`^${level}-(\\d{2,})$`).exec(student.levelNumber || '');
  const number = match ? Number(match[1]) : 0;
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

export function compareStudentsByLevel(a: LevelStudent, b: LevelStudent): number {
  const levelOrder = levelSortKey(a).localeCompare(levelSortKey(b));
  if (levelOrder) return levelOrder;
  const aNumber = savedNumber(a);
  const bNumber = savedNumber(b);
  if (aNumber !== null && bNumber !== null && aNumber !== bNumber) return aNumber - bNumber;
  if (aNumber !== null && bNumber === null) return -1;
  if (aNumber === null && bNumber !== null) return 1;
  return nameCollator.compare(a.name, b.name) || a.id.localeCompare(b.id);
}

// Only persisted numbers appear on a student's own page.
export function studentLevelNumbers(students: LevelStudent[]): Map<string, string> {
  const numbers = new Map<string, string>();
  for (const student of students) {
    const level = normalizeStudentLevel(student.level);
    const number = savedNumber(student);
    if (level && number !== null) numbers.set(student.id, `${level}-${String(number).padStart(2, '0')}`);
  }
  return numbers;
}

// Existing saved numbers are never renumbered. Unassigned students receive
// suggested numbers above the current maximum for their level.
export function proposedStudentLevelNumbers(students: LevelStudent[]): Map<string, string> {
  const numbers = studentLevelNumbers(students);
  const maximum = new Map<string, number>();
  for (const student of students) {
    const level = normalizeStudentLevel(student.level);
    const number = savedNumber(student);
    if (level && number !== null) maximum.set(level, Math.max(maximum.get(level) || 0, number));
  }
  for (const student of [...students].sort(compareStudentsByLevel)) {
    const level = normalizeStudentLevel(student.level);
    if (!level || numbers.has(student.id)) continue;
    const number = (maximum.get(level) || 0) + 1;
    maximum.set(level, number);
    numbers.set(student.id, `${level}-${String(number).padStart(2, '0')}`);
  }
  return numbers;
}
