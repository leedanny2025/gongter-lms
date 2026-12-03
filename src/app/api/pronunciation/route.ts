import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_SESSION_COOKIE, STUDENT_SESSION_COOKIE, verifyTicket } from '@/lib/practice-bridge/auth';
import { assess, eligibleStudent, getAssessment, listAssessments } from '@/lib/pronunciation/server';
import { samplePassage, publicQuestions } from '@/lib/pronunciation/lesson';
import type { Assessment } from '@/lib/pronunciation/types';

export const runtime='nodejs';
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'private, no-store'}});
const safe=(row:Assessment,admin:boolean)=>({id:row.id,studentId:row.studentId,studentName:row.studentName,courseId:row.courseId,volume:row.volume,time:row.time,passageTitle:row.passageTitle,assessedAt:row.assessedAt,status:row.status,source:row.source,error:row.error,
  simple:row.reports.simple||null,advanced:admin||row.advancedVisibleToStudent?row.reports.advanced||null:null,answers:row.answers||{},advancedVisibleToStudent:admin?row.advancedVisibleToStudent:undefined});
function access(request:NextRequest){const admin=!!verifyTicket(request.cookies.get(ADMIN_SESSION_COOKIE)?.value,'admin-session');const student=verifyTicket(request.cookies.get(STUDENT_SESSION_COOKIE)?.value,'student-session');return {admin,studentId:student?.studentId};}

export async function GET(request:NextRequest){
  try {const {admin,studentId}=access(request);if(!admin&&!studentId)return json({error:'로그인이 필요합니다.'},401);
    const id=request.nextUrl.searchParams.get('id');
    if(id){if(!/^[a-f0-9]{64}$/.test(id))return json({error:'잘못된 평가 ID'},400);const row=await getAssessment(id);if(!row||(!admin&&row.studentId!==studentId))return json({error:'평가를 찾을 수 없습니다.'},404);return json({assessment:safe(row,admin)});}
    if(admin){const rows=await listAssessments();return json({assessments:rows.map(row=>safe(row,true))});}
    const eligible=await eligibleStudent(studentId!);const rows=await listAssessments(studentId!);
    return json({lesson:eligible?{...samplePassage,questions:publicQuestions}:null,assessments:rows.map(row=>safe(row,false))});
  }catch(error){return json({error:error instanceof Error?error.message:'조회 실패'},503);}
}
export async function POST(request:NextRequest){
  try {const {studentId}=access(request);if(!studentId)return json({error:'학생 로그인이 필요합니다.'},401);
    const body=await request.formData();const file=body.get('audio');
    if(!(file instanceof File)||file.size<44||file.size>850000)return json({error:'25초 이하 WAV 녹음을 올려 주세요.'},400);
    const row=await assess(studentId,Buffer.from(await file.arrayBuffer()));
    return json({assessment:safe(row,false)},row.status==='pending'?202:row.status==='failed'?503:200);
  }catch(error){const message=error instanceof Error?error.message:'평가 실패';return json({error:message},message.includes('승인된 GK003')?403:503);}
}
