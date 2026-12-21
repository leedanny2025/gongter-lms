import { NextRequest, NextResponse } from 'next/server';
import { readStudent, readProgressRecords, readPracticeQuestions, readStudentPracticeQuestions, savePracticeLesson } from '@/lib/practice-bridge/database';
import { selectedPracticeProgress, buildPracticeLesson } from '@/lib/practice-bridge/quiz';
import { signTicket, STUDENT_SESSION_COOKIE, verifyTicket } from '@/lib/practice-bridge/auth';

export const runtime = 'nodejs';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const session = verifyTicket(request.cookies.get(STUDENT_SESSION_COOKIE)?.value, 'student-session');
    if (!session || session.studentId !== id) return NextResponse.redirect(new URL('/student', request.url));
    const student = await readStudent(id);
    if (!student) return NextResponse.redirect(new URL('/student', request.url));
    const [records, bank, assigned] = await Promise.all([readProgressRecords(), readPracticeQuestions(), readStudentPracticeQuestions()]);
    const progress = selectedPracticeProgress(records, id);
    const lesson = buildPracticeLesson(progress.courseId, progress.time, bank, assigned, id);
    if (!lesson) return NextResponse.redirect(new URL(`/student/${id}/practice?unavailable=1`, request.url));
    await savePracticeLesson(lesson);
    const ticket = signTicket({ purpose: 'practice-launch', studentId: id, studentName: student.name, lessonVersion: lesson.version,
      expiresAt: Date.now() + 2 * 60 * 60 * 1000 });
    const destination = new URL(process.env.QUIZ_SITE_URL || 'https://gongter-homework-site.vercel.app/');
    destination.searchParams.set('ticket', ticket);
    const response = NextResponse.redirect(destination);
    response.headers.set('Referrer-Policy', 'no-referrer');
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch {
    return NextResponse.json({ error: '퀴즈 연결을 준비하지 못했어요.' }, { status: 503 });
  }
}
