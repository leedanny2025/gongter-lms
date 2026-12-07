import { createHmac, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'lms_session';
const SESSION_MS = 14 * 60 * 60 * 1000;

export type Session =
  | { role: 'admin'; exp: number }
  | { role: 'student'; studentId: string; exp: number };

export function sessionSecret(): string | null {
  const secret = process.env.LMS_SESSION_SECRET?.trim();
  return secret || null;
}

function sign(body: string, secret: string): string {
  return createHmac('sha256', secret).update(body).digest('base64url');
}

export function issueSessionToken(session: { role: 'admin'; exp?: number } | { role: 'student'; studentId: string; exp?: number }, now = Date.now()): string | null {
  const secret = sessionSecret();
  if (!secret) return null;
  const payload: Session = session.role === 'admin'
    ? { role: 'admin', exp: session.exp ?? now + SESSION_MS }
    : { role: 'student', studentId: session.studentId, exp: session.exp ?? now + SESSION_MS };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(body, secret)}`;
}

export function readSessionToken(token: string | undefined | null, now = Date.now()): Session | null {
  const secret = sessionSecret();
  if (!secret || !token) return null;
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const mac = token.slice(dot + 1);
  const expected = sign(body, secret);
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<Session>;
    if (typeof payload.exp !== 'number' || payload.exp <= now) return null;
    if (payload.role === 'admin') return { role: 'admin', exp: payload.exp };
    if (payload.role === 'student' && typeof payload.studentId === 'string' && payload.studentId) {
      return { role: 'student', studentId: payload.studentId, exp: payload.exp };
    }
    return null;
  } catch {
    return null;
  }
}

export function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
