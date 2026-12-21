import { NextResponse } from 'next/server';
import { getWeekKey, koreanDateStr } from '@/lib/utils';
import type { TestRecord } from '@/lib/types';
import { verifyTicket } from '@/lib/practice-bridge/auth';
import { readPracticeLesson, readPracticeRecord, readStudent, writePracticeRecord } from '@/lib/practice-bridge/database';
import { legacyQuizLesson } from '@/lib/practice-bridge/quiz';
import { gradePracticeSubmission } from '@/lib/practice-bridge/grade';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const ticket = verifyTicket(new URL(request.url).searchParams.get('ticket') || undefined, 'practice-launch');
    if (!ticket) return NextResponse.json({ error: '퀴즈 연결 시간이 지났어요.' }, { status: 401 });
    const lesson = ticket.lessonVersion ? await readPracticeLesson(ticket.lessonVersion) : legacyQuizLesson;
    if (!lesson) return NextResponse.json({ error: '문제를 찾을 수 없어요.' }, { status: 404 });
    return NextResponse.json({ lesson }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return NextResponse.json({ error: '문제를 불러오지 못했어요.' }, { status: 503 }); }
}

export async function POST(request: Request) {
  try {
    const raw = await request.text();
    if (raw.length > 20_000) return new Response(null, { status: 413 });
    const input = JSON.parse(raw) as { ticket?: string; submission?: unknown };
    const ticket = verifyTicket(input.ticket, 'practice-launch');
    if (!ticket) return NextResponse.json({ error: '연결 시간이 지났어요. LMS에서 다시 열어 주세요.' }, { status: 401 });
    const now = new Date();
    const lesson = ticket.lessonVersion ? await readPracticeLesson(ticket.lessonVersion) : legacyQuizLesson;
    if (!lesson) return NextResponse.json({ error: '문제를 찾을 수 없어요.' }, { status: 404 });
    const result = gradePracticeSubmission(input.submission, now, lesson);
    const student = await readStudent(ticket.studentId);
    if (!student) return NextResponse.json({ error: '학생을 찾을 수 없어요.' }, { status: 404 });
    const recordId = `quiz-${result.submission.id}`;
    const existing = await readPracticeRecord(recordId);
    if (existing) {
      if (existing.kind !== 'quiz-practice' || existing.studentId !== student.id ||
        existing.quizStartedAt !== result.submission.startedAt ||
        JSON.stringify(existing.quizReview?.map(item => item.selected)) !== JSON.stringify(result.review.map(item => item.selected)))
        return NextResponse.json({ error: '이미 사용한 풀이 번호예요.' }, { status: 409 });
      return NextResponse.json({ record: existing, returnUrl: new URL(`/student/${student.id}/practice`, request.url).toString() });
    }
    const record: TestRecord = {
      id: recordId, studentId: student.id, studentName: student.name,
      subject: `${lesson.course_id} ${lesson.lesson_id} 연습 퀴즈`, score: result.score, maxScore: 100,
      submittedByStudent: true, status: 'confirmed', confirmedAt: now.toISOString(),
      week: getWeekKey(now), date: koreanDateStr(now), submittedAt: now.toISOString(),
      kind: 'quiz-practice', quizVersion: lesson.version, quizStartedAt: result.submission.startedAt,
      quizCorrectCount: result.correctCount, quizDurationSeconds: result.durationSeconds,
      quizReview: result.review,
    };
    await writePracticeRecord(record);
    return NextResponse.json({ record, returnUrl: new URL(`/student/${student.id}/practice`, request.url).toString() });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '결과를 저장하지 못했어요.' }, { status: 400 });
  }
}
