import type { VocabRecord } from './record';

const FB_URL = 'https://gongteo--lms-default-rtdb.firebaseio.com/lms/vocabRecords';
type Records = Record<string, Record<string, VocabRecord>>;

/** 로컬 모의 모드에서는 실제 데이터베이스에 접속하지 않고 메모리에만 둔다. */
function mockRecords(): Records | null {
  if (process.env.NODE_ENV === 'production' || process.env.LMS_MOCK_MODE !== '1') return null;
  const store = globalThis as typeof globalThis & { vocabMockRecords?: Records };
  return store.vocabMockRecords ??= {};
}

async function request(path: string, init?: RequestInit) {
  const response = await fetch(`${FB_URL}${path}.json`, { cache: 'no-store', ...init });
  if (!response.ok) throw new Error('Vocabulary record request failed');
  return response.json();
}

const newestFirst = (records: VocabRecord[]) => records.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

export async function readVocabRecords(studentId?: string): Promise<VocabRecord[]> {
  const mock = mockRecords();
  if (studentId) {
    const own = mock ? mock[studentId] : await request(`/${encodeURIComponent(studentId)}`) as Records[string] | null;
    return newestFirst(Object.values(own || {}));
  }
  const all = mock ?? await request('') as Records | null;
  return newestFirst(Object.values(all || {}).flatMap(own => Object.values(own)));
}

/** 같은 학습을 다시 보내면 처음 저장한 기록을 그대로 돌려준다. */
export async function saveVocabRecord(record: VocabRecord): Promise<VocabRecord> {
  const mock = mockRecords();
  if (mock) return (mock[record.studentId] ??= {})[record.id] ??= record;
  const path = `/${encodeURIComponent(record.studentId)}/${encodeURIComponent(record.id)}`;
  const existing = await request(path) as VocabRecord | null;
  if (existing) return existing;
  await request(path, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(record) });
  return record;
}
