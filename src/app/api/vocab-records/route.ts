import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, STUDENT_SESSION_COOKIE, verifyTicket } from '@/lib/practice-bridge/auth';
import { readStudent } from '@/lib/practice-bridge/database';
import { readVocabRecords, saveVocabRecord } from '@/lib/vocab-sentences/database';
import { buildVocabRecord, SubmissionError } from '@/lib/vocab-sentences/record';

export const runtime = 'nodejs';

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

/** 학생은 자기 기록만, 선생님은 모든 기록을 본다. */
export async function GET(request: NextRequest) {
  try {
    const studentId = request.nextUrl.searchParams.get('studentId') || undefined;
    const admin = verifyTicket(request.cookies.get(ADMIN_SESSION_COOKIE)?.value, 'admin-session');
    const student = verifyTicket(request.cookies.get(STUDENT_SESSION_COOKIE)?.value, 'student-session');
    if (!admin && !(student && studentId && student.studentId === studentId)) return fail('다시 로그인해 주세요.', 401);
    return NextResponse.json({ records: await readVocabRecords(studentId) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return fail('어휘 학습 기록을 불러오지 못했어요.', 503); }
}

export async function POST(request: NextRequest) {
  try {
    const session = verifyTicket(request.cookies.get(STUDENT_SESSION_COOKIE)?.value, 'student-session');
    if (!session) return fail('로그인 시간이 지났어요.', 401);
    const raw = await request.text();
    if (raw.length > 20_000) return fail('기록이 너무 길어요.', 413);
    const student = await readStudent(session.studentId);
    if (!student) return fail('학생을 찾을 수 없어요.', 404);
    const record = await saveVocabRecord(buildVocabRecord(JSON.parse(raw), student, new Date()));
    return NextResponse.json({ record });
  } catch (error) {
    if (error instanceof SubmissionError || error instanceof SyntaxError)
      return fail(error instanceof SubmissionError ? error.message : '학습 기록 형식이 올바르지 않아요.', 400);
    return fail('기록을 저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.', 503);
  }
}
