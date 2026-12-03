import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, STUDENT_SESSION_COOKIE, verifyTicket } from '@/lib/practice-bridge/auth';
import { createPurchaseRequest, PurchaseRequestError, reviewPurchaseRequest } from '@/lib/purchase-requests';
import type { PurchaseRequest } from '@/lib/types';

export const runtime = 'nodejs';
const databaseUrl = 'https://gongteo--lms-default-rtdb.firebaseio.com/lms.json';

function identity(request: NextRequest) {
  const admin = verifyTicket(request.cookies.get(ADMIN_SESSION_COOKIE)?.value, 'admin-session');
  const student = verifyTicket(request.cookies.get(STUDENT_SESSION_COOKIE)?.value, 'student-session');
  return { admin: !!admin, studentId: student?.studentId || null };
}

export async function GET(request: NextRequest) {
  const who = identity(request);
  const adminView = request.nextUrl.searchParams.get('view') === 'admin';
  if (adminView ? !who.admin : !who.studentId) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  if (!adminView && request.nextUrl.searchParams.get('studentId') !== who.studentId)
    return NextResponse.json({ error: '본인의 신청만 볼 수 있습니다.' }, { status: 403 });
  try {
    const response = await fetch('https://gongteo--lms-default-rtdb.firebaseio.com/lms/purchaseRequests.json', { cache: 'no-store' });
    if (!response.ok) throw new Error('Database read failed');
    const all = Object.values((await response.json() || {}) as Record<string, PurchaseRequest>);
    const requests = (adminView ? all : all.filter(item => item.studentId === who.studentId))
      .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
    return NextResponse.json({ requests });
  } catch {
    return NextResponse.json({ error: '요청 목록을 불러오지 못했습니다.' }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const who = identity(request);
  const input = await request.json().catch(() => ({})) as Record<string, unknown>;
  const action = input.action;
  if (!['request', 'approve', 'reject', 'cancel', 'revoke'].includes(String(action)))
    return NextResponse.json({ error: '요청 내용이 올바르지 않습니다.' }, { status: 400 });
  if (action === 'request' || action === 'cancel' ? !who.studentId : !who.admin)
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
  if ((action === 'request' || action === 'cancel') && input.studentId !== who.studentId)
    return NextResponse.json({ error: '본인의 신청만 처리할 수 있습니다.' }, { status: 403 });
  const id = action === 'request' ? randomUUID() : input.id;
  if (typeof id !== 'string' || !/^[\w-]{1,80}$/.test(id)) return NextResponse.json({ error: '요청 번호가 올바르지 않습니다.' }, { status: 400 });
  try {
    for (let attempt = 0; attempt < 6; attempt++) {
      const read = await fetch(databaseUrl, { cache: 'no-store', headers: { 'X-Firebase-ETag': 'true' } });
      if (!read.ok) throw new Error('Database read failed');
      const data = await read.json() as Record<string, unknown> | null;
      if (!data?.students) throw new Error('Missing student data');
      const now = new Date().toISOString();
      const updated = action === 'request'
        ? createPurchaseRequest(data, who.studentId!, input, id, now)
        : reviewPurchaseRequest(data, id, action as 'approve' | 'reject' | 'cancel' | 'revoke', who.studentId, input.approvedCost, now);
      const etag = read.headers.get('etag');
      if (!etag) throw new Error('Database concurrency token unavailable');
      const write = await fetch(databaseUrl, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'If-Match': etag }, body: JSON.stringify(updated) });
      if (write.status === 412) continue;
      if (!write.ok) throw new Error('Database write failed');
      const item = (updated.purchaseRequests as Record<string, PurchaseRequest>)[id];
      return NextResponse.json({ ok: true, request: item });
    }
    return NextResponse.json({ error: '다른 변경이 진행 중입니다. 다시 시도해 주세요.' }, { status: 409 });
  } catch (error) {
    if (error instanceof PurchaseRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    return NextResponse.json({ error: '요청을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.' }, { status: 503 });
  }
}
