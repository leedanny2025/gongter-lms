import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { SESSION_COOKIE, issueSessionToken, readSessionToken, type Session } from './session';
import { originAllowed } from './origin';

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

export function sameOrigin(req: NextRequest): boolean {
  const forwarded = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim() || '';
  return originAllowed({
    origin: req.headers.get('origin'),
    site: req.headers.get('sec-fetch-site'),
    hosts: [req.headers.get('host') || '', forwarded, req.nextUrl.host],
  });
}

export function clientKey(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || req.headers.get('x-real-ip') || 'local';
}

export async function currentSession(): Promise<Session | null> {
  const jar = await cookies();
  return readSessionToken(jar.get(SESSION_COOKIE)?.value);
}

export async function setSessionCookie(session: { role: 'admin' } | { role: 'student'; studentId: string }): Promise<boolean> {
  const token = issueSessionToken(session);
  if (!token) return false;
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 14 * 60 * 60,
  });
  return true;
}

export async function clearSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

const attempts = new Map<string, { count: number; resetAt: number }>();

export function pinLocked(key: string, now = Date.now()): boolean {
  const row = attempts.get(key);
  return !!row && row.resetAt > now && row.count >= 8;
}

export function recordPinFailure(key: string, now = Date.now()): void {
  const row = attempts.get(key);
  if (!row || row.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return;
  }
  row.count += 1;
}

export function clearPinFailures(key: string): void {
  attempts.delete(key);
}
