import { NextRequest, NextResponse } from 'next/server';
import { STUDENT_SESSION_COOKIE, verifyTicket } from '@/lib/practice-bridge/auth';
import { submitOralAnswer } from '@/lib/pronunciation/server';

export const runtime='nodejs';
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(request:NextRequest){
  try {
    const session=verifyTicket(request.cookies.get(STUDENT_SESSION_COOKIE)?.value,'student-session');
    if(!session) return json({error:'학생 로그인이 필요합니다.'},401);
    const body=await request.formData();
    const assessmentId=body.get('assessmentId'),questionId=body.get('questionId'),optionId=body.get('optionId'),file=body.get('audio');
    if(typeof assessmentId!=='string'||!/^[a-f0-9]{64}$/.test(assessmentId)||typeof questionId!=='string'||!/^[a-z0-9-]{1,40}$/.test(questionId)||typeof optionId!=='string'||!/^[a-z0-9-]{1,40}$/.test(optionId)||!(file instanceof File)||file.size<44||file.size>850000)
      return json({error:'질문, 보기, 음성 파일을 확인해 주세요.'},400);
    const row=await submitOralAnswer(session.studentId,assessmentId,questionId,optionId,Buffer.from(await file.arrayBuffer()));
    return json({answer:row.answers?.[questionId]});
  } catch(error) {const message=error instanceof Error?error.message:'답변 저장 실패';return json({error:message},message.includes('찾을 수')?404:message.includes('이미 제출')?409:message.includes('먼저 완료')?403:503);}
}
