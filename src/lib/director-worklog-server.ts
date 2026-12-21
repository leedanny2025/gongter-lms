import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { MAX_RECEIPT_BYTES, validWorklogId, type ReceiptAttachment, type WorklogEntry, type WorklogInput, type WorklogStudent } from './director-worklog';
import { initialData } from './mockData';

const firebase = 'https://gongteo--lms-default-rtdb.firebaseio.com';
const mock = () => process.env.NODE_ENV !== 'production' && process.env.LMS_MOCK_MODE === '1';
const directory = () => process.env.LMS_WORKLOG_MOCK_DIR || join(tmpdir(), 'gongter-worklog-preview');
type Encrypted = { iv: string; tag: string; body: string };
export class WorklogError extends Error { constructor(message: string, public status = 503) { super(message); } }

export async function readWorklogStudents(): Promise<WorklogStudent[]> {
  if (mock()) return initialData.students;
  const sbUrl = process.env.SUPABASE_URL, sbKey = process.env.SUPABASE_KEY;
  if (sbUrl && sbKey) {
    const students: WorklogStudent[] = [];
    for (let offset = 0; ; offset += 1000) {
      const response = await fetch(`${sbUrl}/rest/v1/students?select=id,data&order=id&offset=${offset}&limit=1000`, {
        headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` }, cache: 'no-store',
      }).catch(() => null);
      if (!response?.ok) break;
      const rows = await response.json() as { id: string; data: WorklogStudent }[];
      if (!Array.isArray(rows)) break;
      students.push(...rows.map(row => row.data).filter(Boolean));
      if (rows.length < 1000) return students;
    }
  }
  const response = await fetch(`${firebase}/lms/students.json`, { cache: 'no-store' });
  if (!response.ok) throw new WorklogError('학생 목록을 불러오지 못했습니다.');
  const data = await response.json();
  if (!data || typeof data !== 'object') throw new WorklogError('학생 목록을 확인해 주세요.');
  return Object.values(data).filter(Boolean) as WorklogStudent[];
}

function key() {
  const secret = process.env.PRACTICE_SIGNING_SECRET;
  if (!secret || secret.length < 32) throw new WorklogError('업무 기록 저장 설정을 확인해 주세요.');
  return createHmac('sha256', secret).update('director-worklog-v1:storage').digest();
}
export function encryptWorklog(value: unknown, context: string): Encrypted {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from(context));
  const body = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), body: body.toString('base64') };
}
export function decryptWorklog<T>(value: Encrypted, context: string): T {
  const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(value.iv, 'base64'));
  decipher.setAAD(Buffer.from(context)); decipher.setAuthTag(Buffer.from(value.tag, 'base64'));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(value.body, 'base64')), decipher.final()]).toString('utf8'));
}

export function parseReceiptImage(raw: unknown, fileName: unknown) {
  if (typeof raw !== 'string') throw new WorklogError('영수증 사진을 확인해 주세요.', 400);
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(raw);
  if (!match) throw new WorklogError('JPG 사진으로 다시 업로드해 주세요.', 400);
  const bytes = Buffer.from(match[1], 'base64');
  if (bytes.length < 4 || bytes.length > MAX_RECEIPT_BYTES || bytes.toString('base64') !== match[1] || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) throw new WorklogError('사진 형식 또는 용량을 확인해 주세요.', 400);
  const attachment: ReceiptAttachment = { digest: createHash('sha256').update(bytes).digest('hex'), size: bytes.length, mime: 'image/jpeg', fileName: typeof fileName === 'string' ? fileName.slice(0, 120) : '영수증.jpg' };
  return { attachment, data: match[1] };
}

async function readEntry(id: string): Promise<{ entry: WorklogEntry | null; etag: string | null }> {
  if (mock()) {
    const value = await readFile(join(directory(), `${id}.json`), 'utf8').then(JSON.parse).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
    return { entry: value ? decryptWorklog<WorklogEntry>(value, id) : null, etag: null };
  }
  const response = await fetch(`${firebase}/directorWorklogEntries/${id}.json`, { headers: { 'X-Firebase-ETag': 'true' }, cache: 'no-store' });
  if (!response.ok) throw new WorklogError('업무 기록을 불러오지 못했습니다.');
  const value = await response.json();
  return { entry: value ? decryptWorklog<WorklogEntry>(value, id) : null, etag: response.headers.get('etag') };
}
export async function listWorklogEntries(): Promise<WorklogEntry[]> {
  let values: Record<string, Encrypted>;
  if (mock()) {
    await mkdir(directory(), { recursive: true });
    const names = (await readdir(directory())).filter(name => name.endsWith('.json') && validWorklogId(name.slice(0, -5)));
    values = Object.fromEntries(await Promise.all(names.map(async name => [name.slice(0, -5), JSON.parse(await readFile(join(directory(), name), 'utf8'))])));
  } else {
    const response = await fetch(`${firebase}/directorWorklogEntries.json`, { cache: 'no-store' });
    if (!response.ok) throw new WorklogError('업무 기록을 불러오지 못했습니다.');
    values = (await response.json()) || {};
  }
  return Object.entries(values).map(([id, value]) => decryptWorklog<WorklogEntry>(value, id))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

const localLocks = new Map<string, Promise<void>>();
async function serializeLocal<T>(id: string, operation: () => Promise<T>): Promise<T> {
  if (!mock()) return operation();
  const previous = localLocks.get(id) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>(resolve => { release = resolve; });
  localLocks.set(id, current);
  await previous;
  try { return await operation(); } finally { release(); if (localLocks.get(id) === current) localLocks.delete(id); }
}

async function storeEntry(entry: WorklogEntry, etag?: string | null) {
  const value = encryptWorklog(entry, entry.id);
  if (mock()) {
    await mkdir(directory(), { recursive: true });
    await writeFile(join(directory(), `${entry.id}.json`), JSON.stringify(value), { flag: etag === 'null_etag' ? 'wx' : 'w' });
    return;
  }
  const response = await fetch(`${firebase}/directorWorklogEntries/${entry.id}.json`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'if-match': etag || 'null_etag' }, body: JSON.stringify(value) });
  if (response.status === 412) throw new WorklogError('다른 화면에서 수정한 기록입니다. 새로고침 후 다시 열어 주세요.', 409);
  if (!response.ok) throw new WorklogError('기록이 저장되지 않았습니다. 다시 시도해 주세요.');
}

async function storeImage(id: string, image: ReturnType<typeof parseReceiptImage>) {
  const context = `image:${id}:${image.attachment.digest}`;
  const value = encryptWorklog({ data: image.data }, context);
  if (mock()) {
    await mkdir(join(directory(), 'images'), { recursive: true });
    await writeFile(join(directory(), 'images', `${id}-${image.attachment.digest}.json`), JSON.stringify(value), { flag: 'wx' }).catch(error => { if (error.code !== 'EEXIST') throw error; });
    return;
  }
  const response = await fetch(`${firebase}/directorWorklogImages/${id}/${image.attachment.digest}.json`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'if-match': 'null_etag' }, body: JSON.stringify(value) });
  if (!response.ok && response.status !== 412) throw new WorklogError('사진이 저장되지 않았습니다. 같은 사진으로 다시 시도해 주세요.');
}

export async function createWorklogEntry(id: string, input: WorklogInput, image?: ReturnType<typeof parseReceiptImage>): Promise<WorklogEntry> {
  return serializeLocal(id, async () => {
    const existing = await readEntry(id);
    if (existing.entry) return existing.entry;
    if (image && input.category !== 'receipt') throw new WorklogError('영수증 기록에 사진을 첨부해 주세요.', 400);
    if (image) await storeImage(id, image);
    const now = new Date().toISOString();
    const entry: WorklogEntry = { ...input, id, createdAt: now, updatedAt: now, revision: 1, archived: false, ...(image ? { attachment: image.attachment } : {}) };
    try { await storeEntry(entry, 'null_etag'); }
    catch (error) {
      if (error instanceof WorklogError && error.status === 409) { const stored = await readEntry(id); if (stored.entry) return stored.entry; }
      throw error;
    }
    return entry;
  });
}
export async function updateWorklogEntry(id: string, revision: number, change: WorklogInput | 'archive' | 'restore'): Promise<WorklogEntry> {
  return serializeLocal(id, async () => {
    const { entry, etag } = await readEntry(id);
    if (!entry) throw new WorklogError('기록을 찾을 수 없습니다.', 404);
    if (entry.revision !== revision) throw new WorklogError('다른 화면에서 수정한 기록입니다. 새로고침 후 다시 열어 주세요.', 409);
    if (typeof change !== 'string' && entry.attachment && change.category !== 'receipt') throw new WorklogError('영수증 사진이 있는 기록의 종류는 변경할 수 없습니다.', 400);
    const updated: WorklogEntry = { ...entry, ...(typeof change === 'string' ? { archived: change === 'archive' } : change), revision: revision + 1, updatedAt: new Date().toISOString() };
    await storeEntry(updated, etag);
    return updated;
  });
}
export async function readWorklogImage(id: string) {
  const { entry } = await readEntry(id);
  if (!entry?.attachment) throw new WorklogError('영수증 사진을 찾을 수 없습니다.', 404);
  const digest = entry.attachment.digest;
  let value: Encrypted;
  if (mock()) value = JSON.parse(await readFile(join(directory(), 'images', `${id}-${digest}.json`), 'utf8'));
  else {
    const response = await fetch(`${firebase}/directorWorklogImages/${id}/${digest}.json`, { cache: 'no-store' });
    if (!response.ok) throw new WorklogError('영수증 사진을 불러오지 못했습니다.');
    value = await response.json();
    if (!value) throw new WorklogError('영수증 사진을 찾을 수 없습니다.', 404);
  }
  const payload = decryptWorklog<{ data: string }>(value, `image:${id}:${digest}`);
  const bytes = Buffer.from(payload.data, 'base64');
  if (createHash('sha256').update(bytes).digest('hex') !== digest) throw new WorklogError('사진 내용을 확인할 수 없습니다.');
  return bytes;
}
