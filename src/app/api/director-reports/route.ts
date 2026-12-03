import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, verifyTicket } from '@/lib/practice-bridge/auth';
import { buildDirectorReport, parseReportInput, type DirectorReport } from '@/lib/director-report';
import { getSubmittedReport, listSubmittedReports, previewProof, readReportSource, saveSubmittedReport, validReportId, verifyPreview } from '@/lib/director-report-server';
import { withWorklog } from '@/lib/director-worklog';
import { listWorklogEntries } from '@/lib/director-worklog-server';

export const runtime = 'nodejs';
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const authorized = (request: NextRequest) => !!verifyTicket(request.cookies.get(ADMIN_SESSION_COOKIE)?.value, 'admin-session');

export async function GET(request: NextRequest) {
  try {
    if (!authorized(request)) return json({ error: '관리자 로그인이 필요합니다.' }, 401);
    const id = request.nextUrl.searchParams.get('id');
    if (id) {
      if (!validReportId(id)) return json({ error: '잘못된 보고서 번호입니다.' }, 400);
      const report = await getSubmittedReport(id);
      return report ? json({ report }) : json({ error: '제출본을 찾을 수 없습니다.' }, 404);
    }
    return json({ reports: await listSubmittedReports() });
  } catch { return json({ error: '제출함을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.' }, 503); }
}

export async function POST(request: NextRequest) {
  try {
    if (!authorized(request)) return json({ error: '관리자 로그인이 필요합니다.' }, 401);
    const origin = request.headers.get('origin');
    if (origin && origin !== request.nextUrl.origin) return json({ error: '요청 출처를 확인해 주세요.' }, 403);
    const raw = await request.text();
    if (raw.length > 500_000) return json({ error: '보고서가 너무 큽니다. 반별로 나누어 제출해 주세요.' }, 413);
    let body;
    try { body = JSON.parse(raw); } catch { return json({ error: '입력 형식을 확인해 주세요.' }, 400); }
    if (!body || typeof body !== 'object') return json({ error: '입력 형식을 확인해 주세요.' }, 400);
    if (body.action === 'preview') {
      let input;
      try { input = parseReportInput(body.input); } catch (error) { return json({ error: (error as Error).message }, 400); }
      const source = await readReportSource();
      let report;
      try { report = buildDirectorReport(source, input, `r-${Date.now()}-${randomUUID()}`); } catch (error) { return json({ error: (error as Error).message }, 400); }
      if (input.includeWorklog !== false) report = withWorklog(report, await listWorklogEntries());
      return json({ report, proof: previewProof(report) });
    }
    if (body.action === 'submit') {
      const report = body.report as DirectorReport;
      if (!verifyPreview(report, body.proof)) return json({ error: '미리보기를 다시 만든 후 제출해 주세요.' }, 400);
      return json({ report: await saveSubmittedReport(report) });
    }
    return json({ error: '지원하지 않는 요청입니다.' }, 400);
  } catch { return json({ error: '처리하지 못했습니다. 잠시 후 다시 시도해 주세요.' }, 503); }
}
