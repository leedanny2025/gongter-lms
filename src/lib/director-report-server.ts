import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { AppData } from './types';
import type { DirectorReport, ReportSummary } from './director-report';
import { initialData } from './mockData';

const FB_URL = 'https://gongteo--lms-default-rtdb.firebaseio.com';
const mock = () => process.env.NODE_ENV !== 'production' && process.env.LMS_MOCK_MODE === '1';
const mockDir = () => join(tmpdir(), 'gongter-director-report-preview');
export const validReportId = (id: string) => /^r-\d{13}-[a-f0-9-]{36}$/.test(id);
type Encrypted = { iv: string; tag: string; body: string };

function key(context: string) {
  // Keep this secret stable; rotate stored ciphertext before rotating the key.
  const secret = process.env.PRACTICE_SIGNING_SECRET;
  if (!secret || secret.length < 32) throw new Error('보고서 저장 설정을 확인해 주세요.');
  return createHmac('sha256', secret).update(`director-reports-v1:${context}`).digest();
}
export function previewProof(report: DirectorReport) {
  return createHmac('sha256', key('preview')).update(JSON.stringify(report)).digest('hex');
}
export function verifyPreview(report: DirectorReport, proof: string) {
  if (!report || !validReportId(report.id || '') || report.submittedAt || !/^[a-f0-9]{64}$/.test(proof || '')) return false;
  const age = Date.now() - Date.parse(report.generatedAt);
  return Number.isFinite(age) && age >= -60000 && age < 24 * 60 * 60 * 1000 &&
    timingSafeEqual(Buffer.from(previewProof(report), 'hex'), Buffer.from(proof, 'hex'));
}
export function encryptReport(report: DirectorReport): Encrypted {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key('storage'), iv);
  cipher.setAAD(Buffer.from(report.id));
  const body = Buffer.concat([cipher.update(JSON.stringify(report), 'utf8'), cipher.final()]);
  return { iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), body: body.toString('base64') };
}
export function decryptReport(id: string, value: Encrypted): DirectorReport {
  const decipher = createDecipheriv('aes-256-gcm', key('storage'), Buffer.from(value.iv, 'base64'));
  decipher.setAAD(Buffer.from(id));
  decipher.setAuthTag(Buffer.from(value.tag, 'base64'));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(value.body, 'base64')), decipher.final()]).toString('utf8'));
}
async function readStored(id?: string): Promise<Encrypted | Record<string, Encrypted> | null> {
  if (mock()) {
    await mkdir(mockDir(), { recursive: true });
    if (id) return readFile(join(mockDir(), `${id}.json`), 'utf8').then(JSON.parse).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
    const entries = await Promise.all((await readdir(mockDir())).filter(name => validReportId(name.slice(0, -5))).map(async name => [name.slice(0, -5), JSON.parse(await readFile(join(mockDir(), name), 'utf8'))]));
    return Object.fromEntries(entries);
  }
  const response = await fetch(`${FB_URL}/directorReports${id ? `/${id}` : ''}.json`, { cache: 'no-store' });
  if (!response.ok) throw new Error('제출함을 불러오지 못했습니다. 다시 시도해 주세요.');
  return response.json();
}
export async function getSubmittedReport(id: string) {
  const value = await readStored(id) as Encrypted | null;
  return value ? decryptReport(id, value) : null;
}
export async function listSubmittedReports(): Promise<ReportSummary[]> {
  const values = await readStored() as Record<string, Encrypted> | null;
  return Object.entries(values || {}).map(([id, value]) => {
    const report = decryptReport(id, value);
    return { id, type: report.type, period: report.period, group: report.group, author: report.author, start: report.start, end: report.end, submittedAt: report.submittedAt, studentCount: report.students.length };
  }).sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
}
export async function saveSubmittedReport(draft: DirectorReport) {
  const report = { ...draft, submittedAt: new Date().toISOString() };
  const value = encryptReport(report);
  if (mock()) {
    await mkdir(mockDir(), { recursive: true });
    try { await writeFile(join(mockDir(), `${report.id}.json`), JSON.stringify(value), { flag: 'wx' }); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'EEXIST') return (await getSubmittedReport(report.id))!; throw error; }
  } else {
    const response = await fetch(`${FB_URL}/directorReports/${report.id}.json`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json', 'if-match': 'null_etag' }, body: JSON.stringify(value),
    });
    if (response.status === 412) return (await getSubmittedReport(report.id))!;
    if (!response.ok) throw new Error('제출되지 않았습니다. 같은 미리보기에서 다시 시도해 주세요.');
  }
  return report;
}

export async function readReportSource(): Promise<AppData> {
  if (mock()) return initialData;
  const response = await fetch(`${FB_URL}/lms.json`, { cache: 'no-store' });
  if (!response.ok) throw new Error('학습 기록을 불러오지 못했습니다.');
  const data = await response.json() as Record<string, unknown>;
  if (!data || !data.students) throw new Error('학생 기록을 확인할 수 없습니다.');
  const sbUrl = process.env.SUPABASE_URL;
  const sbKey = process.env.SUPABASE_KEY;
  if (sbUrl && sbKey) {
    await Promise.all(['students', 'attendance', 'homework', 'tests', 'attitude', 'makeup'].map(async table => {
      const allRows: { id: string; data: unknown }[] = [];
      for (let offset = 0; ; offset += 1000) {
        const result = await fetch(`${sbUrl}/rest/v1/${table}?select=id,data&order=id&offset=${offset}&limit=1000`, { headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` }, cache: 'no-store' }).catch(() => null);
        if (!result?.ok) return;
        const rows = await result.json() as { id: string; data: unknown }[];
        if (!Array.isArray(rows)) return;
        allRows.push(...rows);
        if (rows.length < 1000) break;
      }
      data[table] = Object.fromEntries(allRows.map(row => [row.id, row.data]));
    }));
  }
  const array = <T,>(value: unknown) => Object.values((value || {}) as Record<string, T>).filter(Boolean);
  const attendance = array<AppData['attendanceRecords'][number]>(data.attendance);
  const homework = array<AppData['dayHomeworks'][number]>(data.homework);
  return { ...initialData, students: array(data.students),
    attendanceRecords: [...new Map(attendance.map(row => [`${row.studentId}/${row.date}`, row])).values()],
    dayHomeworks: [...new Map(homework.map(row => [`${row.studentId}/${row.week}/${row.day}`, row])).values()],
    testRecords: array(data.tests), attitudeRecords: array(data.attitude), makeupRequests: array(data.makeup), reports: array(data.reports) };
}
