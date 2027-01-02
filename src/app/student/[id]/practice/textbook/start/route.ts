import { NextRequest, NextResponse } from 'next/server';
import { readStudent, savePracticeLesson } from '@/lib/practice-bridge/database';
import { buildTextbookLesson, textbookQuizCoverage } from '@/lib/practice-bridge/textbook';
import { buildRepeatLesson } from '@/lib/practice-bridge/repeat-lesson';
import { readTextbookDifficulties, type TextbookDifficulty } from '@/lib/practice-bridge/textbook-settings';
import { quizLevelOf } from '@/lib/practice-bridge/stars';
import { signTicket, STUDENT_SESSION_COOKIE, verifyTicket } from '@/lib/practice-bridge/auth';

export const runtime = 'nodejs';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const session = verifyTicket(request.cookies.get(STUDENT_SESSION_COOKIE)?.value, 'student-session');
    if (!session || session.studentId !== id) return NextResponse.redirect(new URL('/student', request.url));
    const student = await readStudent(id);
    if (!student) return NextResponse.redirect(new URL('/student', request.url));
    const query = new URL(request.url).searchParams;
    const courseId = query.get('courseId') || '';
    const timeRaw = query.get('time') || '';
    const time = /^\d{1,2}$/.test(timeRaw) ? Number(timeRaw) : NaN;
    if (!textbookQuizCoverage()[courseId]?.includes(time))
      return NextResponse.redirect(new URL(`/student/${id}/practice?textbookUnavailable=1`, request.url));
    const repeat = query.get('repeat');
    const level = repeat ? 'normal' : quizLevelOf(query.get('level'))?.id ?? 'normal';
    // Normal keeps the mix the admin set for the course; the other two are the same all the way through.
    const difficulties = repeat ? [] : level === 'normal' ? await readTextbookDifficulties(courseId)
      : Array<TextbookDifficulty>(6).fill(level === 'easy' ? 'easy' : 'challenge');
    const lesson = repeat ? buildRepeatLesson(courseId, time, /^\d{1,5}$/.test(repeat) ? Number(repeat) : 0) : buildTextbookLesson(courseId, time, difficulties);
    if (!lesson) return NextResponse.redirect(new URL(`/student/${id}/practice?textbookUnavailable=1`, request.url));
    await savePracticeLesson(lesson);
    const ticket = signTicket({ purpose: 'practice-launch', studentId: id, studentName: student.name, lessonVersion: lesson.version,
      level, ...(query.get('mode') === 'practice' && { practiceOnly: true }),
      expiresAt: Date.now() + 2 * 60 * 60 * 1000 });
    const destination = new URL(`/student/${id}/practice/textbook/play`, request.url);
    destination.searchParams.set('ticket', ticket);
    const response = NextResponse.redirect(destination);
    response.headers.set('Referrer-Policy', 'no-referrer');
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch {
    return NextResponse.json({ error: '교재 퀴즈를 준비하지 못했어요.' }, { status: 503 });
  }
}
