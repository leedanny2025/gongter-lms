import { textbookQuestionCount } from '@/lib/practice-bridge/textbook-stages';
import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, verifyTicket } from '@/lib/practice-bridge/auth';
import { textbookQuizCoverage } from '@/lib/practice-bridge/textbook';
import { readTextbookDifficulties, validTextbookDifficulties, writeTextbookDifficulties } from '@/lib/practice-bridge/textbook-settings';

export async function GET(request: NextRequest) {
  if (!verifyTicket(request.cookies.get(ADMIN_SESSION_COOKIE)?.value, 'admin-session'))
    return NextResponse.json({ error: '관리자 로그인이 필요해요.' }, { status: 401 });
  const coverage = textbookQuizCoverage();
  const settings = Object.fromEntries(await Promise.all(Object.keys(coverage).map(async course =>
    [course, await readTextbookDifficulties(course)] as const)));
  return NextResponse.json({ coverage, settings, lessonCount: Object.values(coverage).reduce((sum, times) => sum + times.length, 0),
    questionCount: Object.values(coverage).reduce((sum, times) => sum + times.length * textbookQuestionCount, 0) },
    { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  if (!verifyTicket(request.cookies.get(ADMIN_SESSION_COOKIE)?.value, 'admin-session'))
    return NextResponse.json({ error: '관리자 로그인이 필요해요.' }, { status: 401 });
  const input = await request.json().catch(() => ({})) as { courseId?: string; difficulties?: unknown };
  if (!input.courseId || !textbookQuizCoverage()[input.courseId] || !validTextbookDifficulties(input.difficulties))
    return NextResponse.json({ error: '교재 과정과 여섯 단계 난이도를 확인해 주세요.' }, { status: 400 });
  try {
    await writeTextbookDifficulties(input.courseId, input.difficulties);
    return NextResponse.json({ courseId: input.courseId, difficulties: input.difficulties },
      { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: '난이도 설정을 저장하지 못했어요.' }, { status: 503 });
  }
}
