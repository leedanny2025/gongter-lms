import { NextRequest, NextResponse } from 'next/server';
import { verifyTicket, STUDENT_SESSION_COOKIE } from '@/lib/practice-bridge/auth';
import { readPracticeQuestions, readStudentPracticeQuestions, readProgressRecords } from '@/lib/practice-bridge/database';
import { availableQuestionCount, assignedQuestionCount, selectedPracticeProgress } from '@/lib/practice-bridge/quiz';

export const runtime = 'nodejs';
export async function GET(request: NextRequest) {
  try {
    const session = verifyTicket(request.cookies.get(STUDENT_SESSION_COOKIE)?.value, 'student-session');
    if (!session) return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 });
    const [records, bank, assigned] = await Promise.all([readProgressRecords(), readPracticeQuestions(), readStudentPracticeQuestions()]);
    const progress = selectedPracticeProgress(records, session.studentId);
    const count = availableQuestionCount(progress.courseId, progress.time, bank, assigned, session.studentId);
    const assignedCount = assignedQuestionCount(progress.courseId, progress.time, assigned, session.studentId);
    return NextResponse.json({ ready: count >= 15, courseId: progress.courseId, time: progress.time, count, assignedCount, fallback: progress.fallback }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return NextResponse.json({ error: '퀴즈 준비 상태를 확인하지 못했어요.' }, { status: 503 }); }
}
