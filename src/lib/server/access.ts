export type Session = { role: 'admin' } | { role: 'student'; studentId: string };

const SHARED_KEYS = ['conditions', 'settings', 'shopItems'] as const;
const OWNED_KEYS = ['homework', 'attendance', 'tests', 'attitude', 'makeup', 'reports', 'purchases', 'awardRecords'] as const;
const RECORD_COLLECTIONS = new Set([
  'students', 'homework', 'attendance', 'tests', 'attitude', 'conditions',
  'makeup', 'settings', 'reports', 'shopItems', 'purchases', 'awardRecords',
]);
const STUDENT_WRITE_COLLECTIONS = new Set(['homework', 'attendance', 'tests', 'makeup']);
const STUDENT_HOMEWORK_STATUS = new Set(['pending', 'submitted', 'rejected', 'agreed']);
const KEY = /^[A-Za-z0-9_.:@+-]{1,200}$/;
const SECRET_STUDENT_KEYS = /^(pin|parentphone|parent_phone|phone|password|secret)$/i;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function collectionEntries(value: unknown): [string, Record<string, unknown>][] {
  if (Array.isArray(value)) {
    return value.flatMap((row, index) => isRecord(row) ? [[String(row.id ?? index), row] as [string, Record<string, unknown>]] : []);
  }
  if (!isRecord(value)) return [];
  return Object.entries(value).flatMap(([key, row]) => isRecord(row) ? [[key, row] as [string, Record<string, unknown>]] : []);
}

function safeKey(value: string): boolean {
  return KEY.test(value) && value !== 'constructor' && value !== 'prototype' && value !== '__proto__';
}

export function redactStudent(value: unknown): Record<string, unknown> | null {
  if (!isRecord(value)) return null;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (SECRET_STUDENT_KEYS.test(key)) continue;
    out[key] = child;
  }
  return out;
}

function filterOwned(value: unknown, studentId: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, row] of collectionEntries(value)) {
    if (row.studentId === studentId) out[key] = row;
  }
  return out;
}

export function scopeLmsData(data: unknown, session: Session): Record<string, unknown> {
  const root = isRecord(data) ? data : {};
  if (session.role === 'admin') return root;
  const students = collectionEntries(root.students);
  const mine = students.find(([key, row]) => key === session.studentId || row.id === session.studentId);
  const redacted = mine ? redactStudent(mine[1]) : null;
  const scoped: Record<string, unknown> = {
    students: redacted ? { [session.studentId]: { ...redacted, id: session.studentId } } : {},
  };
  for (const key of SHARED_KEYS) scoped[key] = root[key] ?? null;
  for (const key of OWNED_KEYS) scoped[key] = filterOwned(root[key], session.studentId);
  return scoped;
}

export type AuthorizedWrite =
  | { ok: true; op: 'put'; collection: string; id: string; data: unknown }
  | { ok: true; op: 'delete'; collection: string; id: string }
  | { ok: true; op: 'reset'; collection: 'attendance' | 'attitude' }
  | { ok: false; status: number; error: string };

function deny(status: number, error: string): AuthorizedWrite {
  return { ok: false, status, error };
}

function studentMayWriteHomework(next: unknown, existing: unknown): boolean {
  if (typeof next !== 'string' || !STUDENT_HOMEWORK_STATUS.has(next)) return false;
  const prev = isRecord(existing) && typeof existing.status === 'string' ? existing.status : null;
  if (!prev) return next === 'pending';
  if (prev === 'pending') return next === 'pending';
  if (prev === 'rejected') return next === 'rejected' || next === 'pending';
  if (prev === 'agreed') return next === 'agreed' || next === 'submitted';
  if (prev === 'submitted') return next === 'submitted';
  return false;
}

export function authorizeWrite(
  session: Session,
  input: { path?: unknown; method?: unknown; data?: unknown },
  existing: unknown,
): AuthorizedWrite {
  if (typeof input.path !== 'string' || (input.method !== 'PUT' && input.method !== 'DELETE')) {
    return deny(400, 'bad_request');
  }
  const parts = input.path.split('/').filter(Boolean);
  if (parts.some(part => part === '.' || part === '..' || part.includes('\\'))) return deny(400, 'bad_path');
  if (parts[0] !== 'lms' || parts.length < 2 || parts.length > 3) return deny(400, 'bad_path');
  const collection = parts[1];
  if (!RECORD_COLLECTIONS.has(collection) || !safeKey(collection)) return deny(400, 'bad_path');

  if (parts.length === 2) {
    if (session.role !== 'admin' || input.method !== 'PUT' || input.data !== null) return deny(403, 'forbidden');
    if (collection !== 'attendance' && collection !== 'attitude') return deny(403, 'forbidden');
    return { ok: true, op: 'reset', collection };
  }

  const id = parts[2];
  if (!safeKey(id)) return deny(400, 'bad_path');
  if (collection === 'settings' && id !== 'attitudeDollar') return deny(400, 'bad_path');

  if (input.method === 'DELETE') {
    if (session.role !== 'admin') return deny(403, 'forbidden');
    return { ok: true, op: 'delete', collection, id };
  }

  if (!isRecord(input.data)) return deny(400, 'bad_request');
  if (typeof input.data.id === 'string' && input.data.id !== id) return deny(400, 'bad_request');

  if (session.role === 'admin') return { ok: true, op: 'put', collection, id, data: input.data };
  if (!STUDENT_WRITE_COLLECTIONS.has(collection)) return deny(403, 'forbidden');
  if (input.data.studentId !== session.studentId) return deny(403, 'forbidden');
  if (isRecord(existing)) {
    if (existing.studentId !== session.studentId) return deny(403, 'forbidden');
  } else if (existing != null) {
    return deny(403, 'forbidden');
  }

  if (collection === 'homework' && !studentMayWriteHomework(input.data.status, existing)) return deny(403, 'forbidden');
  if (collection === 'tests' && input.data.status !== 'pending') return deny(403, 'forbidden');
  if (collection === 'makeup' && input.data.status !== 'pending') return deny(403, 'forbidden');
  return { ok: true, op: 'put', collection, id, data: input.data };
}
