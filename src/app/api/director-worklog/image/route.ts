import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, verifyTicket } from '@/lib/practice-bridge/auth';
import { validWorklogId } from '@/lib/director-worklog';
import { readWorklogImage, WorklogError } from '@/lib/director-worklog-server';

export const runtime = 'nodejs';
export async function GET(request: NextRequest) {
  try {
    if (!verifyTicket(request.cookies.get(ADMIN_SESSION_COOKIE)?.value, 'admin-session')) return NextResponse.json({ error: '관리자 로그인이 필요합니다.' }, { status: 401 });
    const id = request.nextUrl.searchParams.get('id') || '';
    if (!validWorklogId(id)) return new NextResponse(null, { status: 400 });
    const bytes = await readWorklogImage(id);
    return new NextResponse(new Uint8Array(bytes), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': 'inline; filename="receipt.jpg"' } });
  } catch (error) { return NextResponse.json({ error: '영수증 사진을 불러오지 못했습니다.' }, { status: error instanceof WorklogError ? error.status : 503, headers: { 'Cache-Control': 'no-store' } }); }
}
