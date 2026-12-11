import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, verifyTicket } from '@/lib/practice-bridge/auth';
import { textbookQuizCoverage } from '@/lib/practice-bridge/textbook';

export async function GET(request: NextRequest) {
  if (!verifyTicket(request.cookies.get(ADMIN_SESSION_COOKIE)?.value, 'admin-session'))
    return NextResponse.json({ error: '관리자 로그인이 필요해요.' }, { status: 401 });
  const coverage = textbookQuizCoverage();
  return NextResponse.json({ coverage, lessonCount: Object.values(coverage).reduce((sum, times) => sum + times.length, 0),
    questionCount: Object.values(coverage).reduce((sum, times) => sum + times.length * 15, 0) },
    { headers: { 'Cache-Control': 'no-store' } });
}
