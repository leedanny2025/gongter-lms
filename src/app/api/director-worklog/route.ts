import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, verifyTicket } from '@/lib/practice-bridge/auth';
import { linkWorklogStudent, parseWorklogInput, validWorklogDate, validWorklogId, worklogCategories, worklogForStudent, worklogOverlaps } from '@/lib/director-worklog';
import { createWorklogEntry, listWorklogEntries, parseReceiptImage, readWorklogStudents, updateWorklogEntry, WorklogError } from '@/lib/director-worklog-server';

export const runtime = 'nodejs';
const json = (value: unknown, status = 200) => NextResponse.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
const authorized = (request: NextRequest) => !!verifyTicket(request.cookies.get(ADMIN_SESSION_COOKIE)?.value, 'admin-session');

export async function GET(request: NextRequest) {
  try {
    if (!authorized(request)) return json({ error: '관리자 로그인이 필요합니다.' }, 401);
    const query = request.nextUrl.searchParams;
    const start = query.get('start') || '', end = query.get('end') || '', category = query.get('category') || '', search = (query.get('search') || '').trim().slice(0, 100);
    if ((start && !validWorklogDate(start)) || (end && !validWorklogDate(end)) || (start && end && start > end) || (category && !worklogCategories.some(item => item.key === category))) return json({ error: '조회 조건을 확인해 주세요.' }, 400);
    const page = Number(query.get('page') || 0);
    if (!Number.isSafeInteger(page) || page < 0 || page > 100000) return json({ error: '조회 페이지를 확인해 주세요.' }, 400);
    const archived = query.get('archived') === 'true';
    const studentId = query.get('studentId') || '';
    if (studentId && !/^[a-zA-Z0-9_-]{1,100}$/.test(studentId)) return json({ error: '학생을 다시 선택해 주세요.' }, 400);
    let allEntries = await listWorklogEntries();
    if (studentId) {
      const students = await readWorklogStudents();
      if (!students.some(student => student.id === studentId)) return json({ error: '학생을 찾을 수 없습니다.' }, 404);
      allEntries = worklogForStudent(allEntries, studentId, students);
    }
    if (query.get('studentOnly') === 'true') allEntries = allEntries.filter(entry => entry.category !== 'receipt' && (entry.studentId || entry.studentName || entry.audience === 'all-students'));
    const active = allEntries.filter(entry => !entry.archived);
    const entries = allEntries.filter(entry => entry.archived === archived && worklogOverlaps(entry, start, end) && (!category || entry.category === category) && (!search || `${entry.title} ${entry.content} ${entry.studentName} ${entry.author} ${entry.group}`.includes(search)));
    const currentPage = Math.min(page, Math.max(0, Math.ceil(entries.length / 20) - 1));
    const receipts = entries.filter(entry => entry.category === 'receipt');
    return json({ entries: entries.slice(currentPage * 20, currentPage * 20 + 20), total: entries.length, page: currentPage, activeTotal: active.length, latestDate: active[0]?.date || null, receiptCount: receipts.length, receiptTotal: receipts.reduce((sum, entry) => sum + (entry.amount ?? 0), 0) });
  } catch { return json({ error: '누적 업무 기록을 불러오지 못했습니다. 다시 시도해 주세요.' }, 503); }
}

export async function POST(request: NextRequest) {
  try {
    if (!authorized(request)) return json({ error: '관리자 로그인이 필요합니다.' }, 401);
    const origin = request.headers.get('origin');
    if (origin && origin !== request.nextUrl.origin) return json({ error: '요청 출처를 확인해 주세요.' }, 403);
    if (Number(request.headers.get('content-length') || 0) > 1_100_000) return json({ error: '사진 용량이 너무 큽니다.' }, 413);
    const text = await request.text();
    if (Buffer.byteLength(text, 'utf8') > 1_100_000) return json({ error: '사진 용량이 너무 큽니다.' }, 413);
    let body;
    try { body = JSON.parse(text); } catch { return json({ error: '입력 형식을 확인해 주세요.' }, 400); }
    if (!body || !validWorklogId(body.id || '')) return json({ error: '기록 번호를 확인해 주세요.' }, 400);
    if (body.action === 'create' || body.action === 'update') {
      let input;
      try { input = parseWorklogInput(body.input); } catch (error) { return json({ error: (error as Error).message }, 400); }
      if (input.studentId || input.studentName) {
        const students = await readWorklogStudents();
        try { input = linkWorklogStudent(input, students); } catch (error) { return json({ error: (error as Error).message }, 400); }
      }
      if (body.action === 'create') {
        const image = body.image !== undefined ? parseReceiptImage(body.image, body.fileName) : undefined;
        return json({ entry: await createWorklogEntry(body.id, input, image) });
      }
      if (!Number.isSafeInteger(body.revision) || body.revision < 1) return json({ error: '수정할 기록을 다시 열어 주세요.' }, 400);
      return json({ entry: await updateWorklogEntry(body.id, body.revision, input) });
    }
    if (body.action === 'archive' || body.action === 'restore') {
      if (!Number.isSafeInteger(body.revision) || body.revision < 1) return json({ error: '기록을 다시 열어 주세요.' }, 400);
      return json({ entry: await updateWorklogEntry(body.id, body.revision, body.action) });
    }
    return json({ error: '지원하지 않는 요청입니다.' }, 400);
  } catch (error) { return json({ error: error instanceof WorklogError ? error.message : '기록을 저장하지 못했습니다. 다시 시도해 주세요.' }, error instanceof WorklogError ? error.status : 503); }
}
