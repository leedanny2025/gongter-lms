import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { readStudent } from '@/lib/practice-bridge/database';
import { signTicket, STUDENT_SESSION_COOKIE } from '@/lib/practice-bridge/auth';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const { studentId, pin } = await request.json() as { studentId?: string; pin?: string };
    if (!studentId || !/^s[\w-]{4,80}$/.test(studentId) || !/^\d{4}$/.test(pin || ''))
      return NextResponse.json({ error: '학생 정보가 올바르지 않아요.' }, { status: 400 });
    const student = await readStudent(studentId);
    const expected = Buffer.from(student?.pin || '1111');
    const entered = Buffer.from(pin!);
    if (!student || expected.length !== entered.length || !timingSafeEqual(expected, entered))
      return NextResponse.json({ error: '비밀번호를 확인해 주세요.' }, { status: 401 });
    const expiresAt = Date.now() + 24 * 60 * 60 * 1000;
    const response = NextResponse.json({ ok: true });
    response.cookies.set(STUDENT_SESSION_COOKIE, signTicket({ purpose: 'student-session', studentId, expiresAt }), {
      httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax',
      path: '/', maxAge: 24 * 60 * 60,
    });
    return response;
  } catch {
    return NextResponse.json({ error: '학생 로그인을 완료하지 못했어요.' }, { status: 503 });
  }
}
