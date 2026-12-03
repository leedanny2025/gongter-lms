import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, signTicket, verifyTicket } from '@/lib/practice-bridge/auth';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const session = verifyTicket(request.cookies.get(ADMIN_SESSION_COOKIE)?.value, 'admin-session');
  return NextResponse.json({ authenticated: !!session });
}

export async function POST(request: NextRequest) {
  const { pin } = await request.json().catch(() => ({})) as { pin?: string };
  const expected = Buffer.from(process.env.LMS_ADMIN_PIN || '8552');
  const supplied = Buffer.from(typeof pin === 'string' ? pin : '');
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    return NextResponse.json({ error: '암호를 확인해 주세요.' }, { status: 401 });
  }
  const response = NextResponse.json({ authenticated: true });
  response.cookies.set(ADMIN_SESSION_COOKIE, signTicket({ purpose: 'admin-session', studentId: 'sadmin', expiresAt: Date.now() + 12 * 60 * 60 * 1000 }), {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 12 * 60 * 60,
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.delete(ADMIN_SESSION_COOKIE);
  return response;
}
