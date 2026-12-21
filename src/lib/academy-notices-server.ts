import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { decryptWorklog, encryptWorklog } from './director-worklog-server';
import { NOTICE_IMAGE_COUNT, NOTICE_IMAGE_LIMIT, validNoticeId, type AcademyNotice, type AcademyNoticeInput, type NoticeImage } from './academy-notices';

const firebase = 'https://gongteo--lms-default-rtdb.firebaseio.com';
const mock = () => process.env.NODE_ENV !== 'production' && process.env.LMS_MOCK_MODE === '1';
const directory = () => process.env.LMS_NOTICES_MOCK_DIR || join(tmpdir(), 'gongter-notices-preview');
export class NoticeError extends Error { constructor(message: string, public status = 503) { super(message); } }
type StoredImage = { metadata: NoticeImage; data: string };
type Encrypted = ReturnType<typeof encryptWorklog>;

export function parseNoticeImage(raw: unknown): StoredImage {
  if (!raw || typeof raw !== 'object') throw new NoticeError('사진을 확인해 주세요.', 400);
  const value = raw as { data?: unknown; fileName?: unknown };
  const match = typeof value.data === 'string' && /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value.data);
  if (!match) throw new NoticeError('JPG 또는 PNG 사진을 다시 선택해 주세요.', 400);
  const bytes = Buffer.from(match[1], 'base64');
  if (bytes.length < 4 || bytes.length > NOTICE_IMAGE_LIMIT || bytes.toString('base64') !== match[1] || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) throw new NoticeError('사진 형식 또는 용량을 확인해 주세요.', 400);
  return { metadata: { digest: createHash('sha256').update(bytes).digest('hex'), size: bytes.length, mime: 'image/jpeg', fileName: typeof value.fileName === 'string' ? value.fileName.slice(0, 120) : '공지사진.jpg' }, data: match[1] };
}
export async function readAcademyNotice(id: string): Promise<{ entry: AcademyNotice | null; etag: string | null }> {
  if (mock()) {
    const stored = await readFile(join(directory(), `${id}.json`), 'utf8').then(JSON.parse).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
    return { entry: stored ? decryptWorklog<AcademyNotice>(stored, `notice:${id}`) : null, etag: null };
  }
  const response = await fetch(`${firebase}/academyNoticeEntries/${id}.json`, { headers: { 'X-Firebase-ETag': 'true' }, cache: 'no-store' });
  if (!response.ok) throw new NoticeError('공지를 불러오지 못했습니다.');
  const stored = await response.json();
  return { entry: stored ? decryptWorklog<AcademyNotice>(stored, `notice:${id}`) : null, etag: response.headers.get('etag') };
}
export async function listAcademyNotices(): Promise<AcademyNotice[]> {
  let values: Record<string, Encrypted>;
  if (mock()) {
    await mkdir(directory(), { recursive: true });
    const names = (await readdir(directory())).filter(name => name.endsWith('.json') && validNoticeId(name.slice(0, -5)));
    values = Object.fromEntries(await Promise.all(names.map(async name => [name.slice(0, -5), JSON.parse(await readFile(join(directory(), name), 'utf8'))])));
  } else {
    const response = await fetch(`${firebase}/academyNoticeEntries.json`, { cache: 'no-store' });
    if (!response.ok) throw new NoticeError('일정과 공지를 불러오지 못했습니다.');
    values = (await response.json()) || {};
  }
  return Object.entries(values).map(([id, value]) => decryptWorklog<AcademyNotice>(value, `notice:${id}`));
}
const locks = new Map<string, Promise<void>>();
async function localLock<T>(id: string, operation: () => Promise<T>) {
  if (!mock()) return operation();
  const previous = locks.get(id) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>(resolve => { release = resolve; }); locks.set(id, current);
  await previous;
  try { return await operation(); } finally { release(); if (locks.get(id) === current) locks.delete(id); }
}
async function store(entry: AcademyNotice, etag: string | null) {
  const encrypted = encryptWorklog(entry, `notice:${entry.id}`);
  if (mock()) { await mkdir(directory(), { recursive: true }); await writeFile(join(directory(), `${entry.id}.json`), JSON.stringify(encrypted)); return; }
  const response = await fetch(`${firebase}/academyNoticeEntries/${entry.id}.json`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'if-match': etag || 'null_etag' }, body: JSON.stringify(encrypted) });
  if (response.status === 412) throw new NoticeError('다른 화면에서 수정한 공지입니다. 새로고침 후 다시 열어 주세요.', 409);
  if (!response.ok) throw new NoticeError('저장하지 못했습니다. 입력 내용은 유지되니 다시 시도해 주세요.');
}
async function storeImages(id: string, images: StoredImage[]) {
  await Promise.all(images.map(async image => {
    const context = `notice-image:${id}:${image.metadata.digest}`;
    const encrypted = encryptWorklog({ data: image.data }, context);
    if (mock()) { await mkdir(join(directory(), 'images'), { recursive: true }); await writeFile(join(directory(), 'images', `${id}-${image.metadata.digest}.json`), JSON.stringify(encrypted)); return; }
    const response = await fetch(`${firebase}/academyNoticeImages/${id}/${image.metadata.digest}.json`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(encrypted) });
    if (!response.ok) throw new NoticeError('사진이 저장되지 않았습니다. 다시 시도해 주세요.');
  }));
}
export async function saveAcademyNotice(id: string, input: AcademyNoticeInput, revision: number | null, keepImages: string[], newImages: StoredImage[]) {
  return localLock(id, async () => {
    const { entry, etag } = await readAcademyNotice(id);
    if (entry && revision === null) return entry;
    if (revision !== null && (!entry || entry.revision !== revision)) throw new NoticeError('다른 화면에서 수정한 공지입니다. 새로고침 후 다시 열어 주세요.', 409);
    if (entry?.archived) throw new NoticeError('내린 공지를 복원한 뒤 수정해 주세요.', 400);
    const retained = (entry?.images || []).filter(image => keepImages.includes(image.digest));
    if (keepImages.some(digest => !retained.some(image => image.digest === digest))) throw new NoticeError('첨부 사진을 다시 확인해 주세요.', 400);
    const images = [...new Map([...retained, ...newImages.map(image => image.metadata)].map(image => [image.digest, image])).values()];
    if (images.length > NOTICE_IMAGE_COUNT) throw new NoticeError('사진은 최대 3장까지 올릴 수 있습니다.', 400);
    if (input.kind !== 'schedule' && !input.content && !images.length) throw new NoticeError('공지 내용이나 사진을 넣어 주세요.', 400);
    await storeImages(id, newImages);
    const now = new Date().toISOString();
    const updated: AcademyNotice = { ...input, id, images, archived: false, createdAt: entry?.createdAt || now, updatedAt: now, revision: (entry?.revision || 0) + 1 };
    try { await store(updated, etag); } catch (error) {
      if (revision === null && error instanceof NoticeError && error.status === 409) { const existing = await readAcademyNotice(id); if (existing.entry) return existing.entry; }
      throw error;
    }
    return updated;
  });
}
export async function archiveAcademyNotice(id: string, revision: number, archived: boolean) {
  return localLock(id, async () => {
    const { entry, etag } = await readAcademyNotice(id);
    if (!entry) throw new NoticeError('공지를 찾을 수 없습니다.', 404);
    if (entry.revision !== revision) throw new NoticeError('다른 화면에서 수정한 공지입니다. 새로고침 후 다시 열어 주세요.', 409);
    const updated = { ...entry, archived, revision: revision + 1, updatedAt: new Date().toISOString() };
    await store(updated, etag); return updated;
  });
}
export async function readNoticeImage(id: string, digest: string) {
  let encrypted: Encrypted;
  if (mock()) encrypted = JSON.parse(await readFile(join(directory(), 'images', `${id}-${digest}.json`), 'utf8'));
  else {
    const response = await fetch(`${firebase}/academyNoticeImages/${id}/${digest}.json`, { cache: 'no-store' });
    if (!response.ok) throw new NoticeError('사진을 불러오지 못했습니다.');
    encrypted = await response.json();
  }
  if (!encrypted) throw new NoticeError('사진을 찾을 수 없습니다.', 404);
  return Buffer.from(decryptWorklog<{ data: string }>(encrypted, `notice-image:${id}:${digest}`).data, 'base64');
}
