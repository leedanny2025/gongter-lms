import type { Student, TestRecord } from '@/lib/types';

const FB_URL = 'https://gongteo--lms-default-rtdb.firebaseio.com';
const SB_URL = process.env.SUPABASE_URL || '';
const SB_KEY = process.env.SUPABASE_KEY || '';

function headers(extra: Record<string, string> = {}) {
  return { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json', ...extra };
}

export async function readStudent(studentId: string): Promise<Student | null> {
  if (process.env.NODE_ENV !== 'production' && process.env.LMS_MOCK_MODE === '1') {
    const { initialData } = await import('../mockData');
    return initialData.students.find(student => student.id === studentId) || null;
  }
  if (SB_URL && SB_KEY) {
    const response = await fetch(`${SB_URL}/rest/v1/students?id=eq.${encodeURIComponent(studentId)}&select=data&limit=1`,
      { headers: headers(), cache: 'no-store' }).catch(() => null);
    if (response?.ok) {
      const rows = await response.json() as { data: Student }[];
      if (rows[0]?.data?.id === studentId) return rows[0].data;
    }
  }
  const response = await fetch(`${FB_URL}/lms/students/${encodeURIComponent(studentId)}.json`, { cache: 'no-store' });
  if (!response.ok) throw new Error('Student lookup failed');
  const student = await response.json() as Student | null;
  return student?.id === studentId ? student : null;
}

export async function readPracticeRecord(id: string): Promise<TestRecord | null> {
  if (SB_URL && SB_KEY) {
    const response = await fetch(`${SB_URL}/rest/v1/tests?id=eq.${encodeURIComponent(id)}&select=data&limit=1`,
      { headers: headers(), cache: 'no-store' }).catch(() => null);
    if (response?.ok) {
      const rows = await response.json() as { data: TestRecord }[];
      if (rows[0]?.data?.id === id) return rows[0].data;
    }
  }
  const response = await fetch(`${FB_URL}/lms/tests/${encodeURIComponent(id)}.json`, { cache: 'no-store' });
  if (!response.ok) throw new Error('Practice record lookup failed');
  return await response.json() as TestRecord | null;
}

export async function writePracticeRecord(record: TestRecord): Promise<void> {
  if (SB_URL && SB_KEY) {
    const response = await fetch(`${SB_URL}/rest/v1/tests`, {
      method: 'POST', headers: headers({ Prefer: 'resolution=merge-duplicates' }),
      body: JSON.stringify({ id: record.id, data: record }),
    }).catch(() => null);
    if (response?.ok) return;
  }
  const response = await fetch(`${FB_URL}/lms/tests/${encodeURIComponent(record.id)}.json`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(record),
  });
  if (!response.ok) throw new Error('Practice record save failed');
}

export async function readPracticeQuestions(): Promise<Record<string, import('./quiz').PracticeQuestion>> {
  const response = await fetch(`${FB_URL}/lms/practiceQuestions.json`, { cache: 'no-store' });
  if (!response.ok) throw new Error('Practice questions unavailable');
  return (await response.json()) || {};
}

export async function readStudentPracticeQuestions(): Promise<Record<string, import('./quiz').PracticeQuestion>> {
  const response = await fetch(`${FB_URL}/lms/studentPracticeQuestions.json`, { cache: 'no-store' });
  if (!response.ok) throw new Error('Student practice questions unavailable');
  return (await response.json()) || {};
}

export async function readProgressRecords(): Promise<TestRecord[]> {
  const response = await fetch(`${FB_URL}/lms/tests.json`, { cache: 'no-store' });
  if (!response.ok) throw new Error('Progress records unavailable');
  return Object.values((await response.json()) || {}) as TestRecord[];
}

export async function savePracticeLesson(value: import('./quiz').QuizLesson): Promise<void> {
  const response = await fetch(`${FB_URL}/lms/practiceLessons/${encodeURIComponent(value.version)}.json`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value),
  });
  if (!response.ok) throw new Error('Practice lesson save failed');
}

export async function readPracticeLesson(version: string): Promise<import('./quiz').QuizLesson | null> {
  if (!/^(practice-[a-f0-9]{20}|gk003-time03-notes-v2-15)$/.test(version)) return null;
  const response = await fetch(`${FB_URL}/lms/practiceLessons/${encodeURIComponent(version)}.json`, { cache: 'no-store' });
  if (!response.ok) throw new Error('Practice lesson lookup failed');
  return await response.json() as import('./quiz').QuizLesson | null;
}
