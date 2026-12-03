import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, STUDENT_SESSION_COOKIE, verifyTicket } from '@/lib/practice-bridge/auth';
import { studentNoticeVisible, validNoticeId } from '@/lib/academy-notices';
import { NoticeError, readAcademyNotice, readNoticeImage } from '@/lib/academy-notices-server';

export const runtime = 'nodejs';
export async function GET(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get('id') || '', digest = request.nextUrl.searchParams.get('image') || '';
    if (!validNoticeId(id) || !/^[a-f0-9]{64}$/.test(digest)) return new NextResponse(null, { status: 400 });
    const admin = !!verifyTicket(request.cookies.get(ADMIN_SESSION_COOKIE)?.value, 'admin-session');
    if (!admin && !verifyTicket(request.cookies.get(STUDENT_SESSION_COOKIE)?.value, 'student-session')) return new NextResponse(null, { status: 401, headers: { 'Cache-Control': 'no-store' } });
    const { entry } = await readAcademyNotice(id);
    if (!entry || !entry.images.some(image => image.digest === digest) || (!admin && !studentNoticeVisible(entry))) return new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    const bytes = await readNoticeImage(id, digest);
    return new NextResponse(new Uint8Array(bytes), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline; filename="academy-notice.jpg"' } });
  } catch (error) { return NextResponse.json({ error: '사진을 불러오지 못했습니다.' }, { status: error instanceof NoticeError ? error.status : 503, headers: { 'Cache-Control': 'no-store' } }); }
}
