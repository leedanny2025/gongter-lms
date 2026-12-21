import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, verifyTicket } from '@/lib/practice-bridge/auth';
import { ensureAdvanced, getAssessment, saveAssessment } from '@/lib/pronunciation/server';

export const runtime='nodejs';
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request:NextRequest){
  try {if(!verifyTicket(request.cookies.get(ADMIN_SESSION_COOKIE)?.value,'admin-session'))return json({error:'관리자 권한이 필요합니다.'},401);
    const {assessmentId}=await request.json();if(typeof assessmentId!=='string'||!/^[a-f0-9]{64}$/.test(assessmentId))return json({error:'잘못된 평가 ID'},400);
    const row=await getAssessment(assessmentId);if(!row)return json({error:'평가 없음'},404);
    await ensureAdvanced(row);return json({report:row.reports.advanced});
  }catch(error){return json({error:error instanceof Error?error.message:'리포트 생성 실패'},503);}
}
export async function PATCH(request:NextRequest){
  try {if(!verifyTicket(request.cookies.get(ADMIN_SESSION_COOKIE)?.value,'admin-session'))return json({error:'관리자 권한이 필요합니다.'},401);
    const {assessmentId,publish,approve}=await request.json();if(typeof assessmentId!=='string'||!/^[a-f0-9]{64}$/.test(assessmentId)||typeof publish!=='boolean'||typeof approve!=='boolean')return json({error:'잘못된 요청'},400);
    const row=await getAssessment(assessmentId);if(!row)return json({error:'평가 없음'},404);
    if(publish&&!row.reports.advanced)return json({error:'먼저 심층 리포트를 생성해 주세요.'},409);
    if(approve){const now=new Date().toISOString();for(const report of Object.values(row.reports))if(report&&!report.teacher_approved_at)report.teacher_approved_at=now;}
    row.advancedVisibleToStudent=publish;await saveAssessment(row);return json({ok:true,approvedAt:row.reports.simple?.teacher_approved_at||null,advancedVisibleToStudent:publish});
  }catch(error){return json({error:error instanceof Error?error.message:'설정 실패'},503);}
}
