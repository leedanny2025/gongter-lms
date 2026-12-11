import { NextRequest, NextResponse } from 'next/server';
import { STUDENT_SESSION_COOKIE, verifyTicket } from '@/lib/practice-bridge/auth';
import { textbookQuizCoverage } from '@/lib/practice-bridge/textbook';

export async function GET(request: NextRequest) {
  if (!verifyTicket(request.cookies.get(STUDENT_SESSION_COOKIE)?.value, 'student-session'))
    return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 });
  return NextResponse.json({ coverage: textbookQuizCoverage() }, { headers: { 'Cache-Control': 'no-store' } });
}
