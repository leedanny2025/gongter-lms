import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

export const STUDENT_SESSION_COOKIE = 'gongter_student_session';
export const ADMIN_SESSION_COOKIE = 'gongter_admin_session';

type Ticket = {
  purpose: 'student-session' | 'practice-launch' | 'admin-session';
  studentId: string;
  studentName?: string;
  lessonVersion?: string;
  expiresAt: number;
  nonce: string;
};

function secret(): string {
  const value = process.env.PRACTICE_SIGNING_SECRET;
  if (!value || value.length < 32) throw new Error('Practice signing secret is not configured');
  return createHmac('sha256', value).update('gongter-practice-bridge-v1').digest('hex');
}

export function signTicket(payload: Omit<Ticket, 'nonce'>): string {
  const body = Buffer.from(JSON.stringify({ ...payload, nonce: randomUUID() })).toString('base64url');
  const signature = createHmac('sha256', secret()).update(body).digest('base64url');
  return `${body}.${signature}`;
}

export function verifyTicket(value: string | undefined, purpose: Ticket['purpose']): Ticket | null {
  if (!value || value.length > 2000) return null;
  const [body, signature, extra] = value.split('.');
  if (!body || !signature || extra) return null;
  const expected = createHmac('sha256', secret()).update(body).digest();
  let provided: Buffer;
  try { provided = Buffer.from(signature, 'base64url'); } catch { return null; }
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Ticket;
    if (payload.purpose !== purpose || typeof payload.studentId !== 'string' ||
      !/^s[\w-]{4,80}$/.test(payload.studentId) || !Number.isFinite(payload.expiresAt) ||
      payload.expiresAt <= Date.now() || typeof payload.nonce !== 'string') return null;
    return payload;
  } catch { return null; }
}
