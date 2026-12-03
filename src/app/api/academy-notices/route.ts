import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, STUDENT_SESSION_COOKIE, verifyTicket } from '@/lib/practice-bridge/auth';
import { koreanDateStr } from '@/lib/utils';
import { noticeMonthRange, noticeOverlaps, parseAcademyNotice, studentNotices, validNoticeId } from '@/lib/academy-notices';
import { archiveAcademyNotice, listAcademyNotices, NoticeError, parseNoticeImage, saveAcademyNotice } from '@/lib/academy-notices-server';

export const runtime = 'nodejs';
const json = (value: unknown, status = 200) => NextResponse.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
const authorized = (request: NextRequest) => !!verifyTicket(request.cookies.get(ADMIN_SESSION_COOKIE)?.value, 'admin-session');

export async function GET(request: NextRequest) {
  try {
    const today = koreanDateStr();
    if (request.nextUrl.searchParams.get('view') === 'student') {
      if (!authorized(request) && !verifyTicket(request.cookies.get(STUDENT_SESSION_COOKIE)?.value, 'student-session')) return json({ error: '학생 로그인 후 학원 공지를 확인해 주세요.' }, 401);
      return json({ entries: studentNotices(await listAcademyNotices(), today), today });
    }
    if (!authorized(request)) return json({ error: '관리자 로그인이 필요합니다.' }, 401);
    let range;
    try { range = noticeMonthRange(request.nextUrl.searchParams.get('month') || today.slice(0, 7)); } catch (error) { return json({ error: (error as Error).message }, 400); }
    const archived = request.nextUrl.searchParams.get('archived') === 'true';
    const entries = (await listAcademyNotices()).filter(entry => entry.archived === archived && noticeOverlaps(entry, range.start, range.end))
      .sort((a, b) => a.startDate.localeCompare(b.startDate) || a.startTime.localeCompare(b.startTime) || b.updatedAt.localeCompare(a.updatedAt));
    return json({ entries, today });
  } catch { return json({ error: '일정과 공지를 불러오지 못했습니다. 다시 시도해 주세요.' }, 503); }
}
export async function POST(request: NextRequest) {
  try {
    if (!authorized(request)) return json({ error: '관리자 로그인이 필요합니다.' }, 401);
    const origin = request.headers.get('origin');
    if (origin && origin !== request.nextUrl.origin) return json({ error: '요청 출처를 확인해 주세요.' }, 403);
    if (Number(request.headers.get('content-length') || 0) > 2_600_000) return json({ error: '사진 용량을 줄여 다시 올려 주세요.' }, 413);
    const text = await request.text();
    if (Buffer.byteLength(text) > 2_600_000) return json({ error: '사진 용량을 줄여 다시 올려 주세요.' }, 413);
    let body;
    try { body = JSON.parse(text); } catch { return json({ error: '입력 형식을 확인해 주세요.' }, 400); }
    if (!body || !validNoticeId(body.id || '')) return json({ error: '공지 번호를 확인해 주세요.' }, 400);
    if (body.action === 'save') {
      if (body.revision !== null && (!Number.isSafeInteger(body.revision) || body.revision < 1)) return json({ error: '수정할 공지를 다시 열어 주세요.' }, 400);
      if (!Array.isArray(body.keepImages) || !Array.isArray(body.newImages) || body.keepImages.length + body.newImages.length > 3 || body.keepImages.some((digest: unknown) => typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest))) return json({ error: '사진은 최대 3장까지 올릴 수 있습니다.' }, 400);
      let input;
      try { input = parseAcademyNotice(body.input, body.keepImages.length + body.newImages.length); } catch (error) { return json({ error: (error as Error).message }, 400); }
      return json({ entry: await saveAcademyNotice(body.id, input, body.revision, body.keepImages, body.newImages.map(parseNoticeImage)) });
    }
    if (body.action === 'archive' || body.action === 'restore') {
      if (!Number.isSafeInteger(body.revision) || body.revision < 1) return json({ error: '공지를 다시 열어 주세요.' }, 400);
      return json({ entry: await archiveAcademyNotice(body.id, body.revision, body.action === 'archive') });
    }
    return json({ error: '지원하지 않는 요청입니다.' }, 400);
  } catch (error) { return json({ error: error instanceof NoticeError ? error.message : '저장하지 못했습니다. 입력 내용은 유지되니 다시 시도해 주세요.' }, error instanceof NoticeError ? error.status : 503); }
}
