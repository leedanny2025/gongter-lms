import 'server-only';
import { createHash } from 'node:crypto';
import { readProgressRecords, readStudent } from '@/lib/practice-bridge/database';
import { initialData } from '@/lib/mockData';
import { samplePassage, sampleQuestions } from './lesson';
import { mockAzureResult } from './fixture';
import type { Assessment, ReportRecord, ReportType } from './types';
import type { TestRecord } from '@/lib/types';
import { makeAdvanced, makeSimple } from './reports';

const mock = () => process.env.NODE_ENV !== 'production' && process.env.LMS_MOCK_MODE === '1';
const supabase = () => ({ url:process.env.SUPABASE_URL || '', key:process.env.PRONUNCIATION_DB_KEY || '' });
const dbHeaders = (key:string, extra:Record<string,string>={}) => ({apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json',...extra});
function configured() { const {url,key}=supabase(); if(!url || !key) throw new Error('발음 평가 저장소가 설정되지 않았습니다.'); return {url,key}; }

// Local mock persists across development restarts; this path is ignored by Git.
async function localRows():Promise<Assessment[]> {
  const {readFile}=await import('node:fs/promises');
  try { return JSON.parse(await readFile(`${process.cwd()}/.local/pronunciation-assessments.json`,'utf8')) as Assessment[]; } catch { return []; }
}
async function localSave(rows:Assessment[]) {
  const {mkdir,writeFile}=await import('node:fs/promises'); const base=`${process.cwd()}/.local`;
  await mkdir(base,{recursive:true}); await writeFile(`${base}/pronunciation-assessments.json`,JSON.stringify(rows,null,2));
}
export async function getAssessment(id:string):Promise<Assessment|null> {
  if(mock()) return (await localRows()).find(row=>row.id===id)||null;
  const {url,key}=configured(); const res=await fetch(`${url}/rest/v1/pronunciation_assessments?id=eq.${encodeURIComponent(id)}&select=data&limit=1`,{headers:dbHeaders(key),cache:'no-store'});
  if(!res.ok) throw new Error('발음 평가 조회 실패'); return ((await res.json()) as {data:Assessment}[])[0]?.data || null;
}
export async function listAssessments(studentId?:string):Promise<Assessment[]> {
  if(mock()) return (await localRows()).filter(row=>!studentId||row.studentId===studentId).sort((a,b)=>b.assessedAt.localeCompare(a.assessedAt));
  const {url,key}=configured();
  const filter=studentId?`&student_id=eq.${encodeURIComponent(studentId)}`:'';
  const res=await fetch(`${url}/rest/v1/pronunciation_assessments?select=data&order=created_at.desc&limit=100${filter}`,{headers:dbHeaders(key),cache:'no-store'});
  if(!res.ok) throw new Error('발음 평가 목록 조회 실패'); return ((await res.json()) as {data:Assessment}[]).map(row=>row.data);
}
async function reserve(row:Assessment):Promise<boolean> {
  if(mock()) { const rows=await localRows(); if(rows.some(r=>r.id===row.id)) return false; rows.push(row); await localSave(rows); return true; }
  const {url,key}=configured(); const res=await fetch(`${url}/rest/v1/pronunciation_assessments`,{method:'POST',headers:dbHeaders(key,{Prefer:'resolution=ignore-duplicates,return=representation'}),body:JSON.stringify({id:row.id,student_id:row.studentId,data:row})});
  if(!res.ok) throw new Error('발음 평가 저장 예약 실패'); return ((await res.json()) as unknown[]).length===1;
}
export async function saveAssessment(row:Assessment):Promise<void> {
  if(mock()) { const rows=await localRows(); const index=rows.findIndex(r=>r.id===row.id); if(index<0) throw new Error('평가 기록 없음'); rows[index]=row; await localSave(rows); return; }
  const {url,key}=configured(); const res=await fetch(`${url}/rest/v1/pronunciation_assessments?id=eq.${encodeURIComponent(row.id)}`,{method:'PATCH',headers:dbHeaders(key),body:JSON.stringify({data:row})});
  if(!res.ok) throw new Error('발음 평가 저장 실패');
}
async function progressRecords():Promise<TestRecord[]> {
  if(mock()) return initialData.testRecords;
  const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_KEY;
  if(url&&key){
    const response=await fetch(`${url}/rest/v1/tests?select=data`,{headers:dbHeaders(key),cache:'no-store'}).catch(()=>null);
    if(response?.ok) return ((await response.json()) as {data:TestRecord}[]).map(row=>row.data);
  }
  return readProgressRecords();
}
export async function eligibleStudent(studentId:string) {
  const student=await readStudent(studentId);
  if(!student) return null;
  const records=await progressRecords();
  const approved=records.filter(r=>r.studentId===studentId && r.kind==='course-progress' && r.status==='confirmed')
    .sort((a,b)=>(b.confirmedAt||b.date).localeCompare(a.confirmedAt||a.date))[0];
  if(approved?.courseId?.toUpperCase()===samplePassage.courseId && approved.time===samplePassage.time) return student;
  return null;
}
export function reportRecord(assessmentId:string,type:ReportType,body:ReportRecord['structured_report_json']):ReportRecord {
  return {assessment_id:assessmentId,report_type:type,report_version:1,structured_report_json:body,generated_at:new Date().toISOString(),teacher_approved_at:null,model_name:'azure-rules-v1',prompt_version:'evidence-template-v1'};
}
export function wavDuration(buffer:Buffer) {
  if(buffer.length<44 || buffer.toString('ascii',0,4)!=='RIFF' || buffer.toString('ascii',8,12)!=='WAVE') throw new Error('16 kHz mono PCM WAV 파일만 사용할 수 있습니다.');
  const channels=buffer.readUInt16LE(22), rate=buffer.readUInt32LE(24), bits=buffer.readUInt16LE(34);
  if(channels!==1 || rate!==16000 || bits!==16) throw new Error('16 kHz mono 16-bit PCM WAV가 필요합니다.');
  const seconds=(buffer.length-44)/(rate*2); if(seconds<1 || seconds>25) throw new Error('녹음 길이는 1~25초여야 합니다.');
  return seconds;
}
const answerLocks = new Map<string, Promise<Assessment>>();
export async function submitOralAnswer(studentId:string,assessmentId:string,questionId:string,selectedOptionId:string,audio:Buffer):Promise<Assessment> {
  wavDuration(audio);
  const question=sampleQuestions.find(item=>item.id===questionId);
  if(!question||!question.options.some(option=>option.id===selectedOptionId)) throw new Error('질문이나 보기를 확인해 주세요.');
  const lockKey=`${assessmentId}:${questionId}:${studentId}`;
  const active=answerLocks.get(lockKey);
  if(active) return active;
  const work=(async()=>{
    const row=await getAssessment(assessmentId);
    if(!row||row.studentId!==studentId) throw new Error('답변할 평가를 찾을 수 없습니다.');
    if(row.status!=='complete'||row.passageId!==samplePassage.id) throw new Error('지문 읽기 평가를 먼저 완료해 주세요.');
    const audioHash=createHash('sha256').update(audio).digest('hex');
    const prior=row.answers?.[questionId];
    if(prior){if(prior.audioHash===audioHash&&prior.selectedOptionId===selectedOptionId)return row;throw new Error('이미 제출한 질문입니다.');}
    const transcript=await transcribeAnswer(audio);
    row.answers={...row.answers,[questionId]:{questionId,selectedOptionId,optionCorrect:selectedOptionId===question.correctOptionId,transcript,recognition:mock()?'mock':'azure',submittedAt:new Date().toISOString(),audioHash,status:'complete'}};
    await saveAssessment(row);
    return row;
  })();
  answerLocks.set(lockKey,work);
  try{return await work;}finally{answerLocks.delete(lockKey);}
}
async function transcribeAnswer(audio:Buffer):Promise<string|null> {
  if(mock()) return null;
  const key=process.env.AZURE_SPEECH_KEY,endpoint=process.env.AZURE_SPEECH_ENDPOINT;
  if(!key||!endpoint) throw new Error('Azure Speech 연결이 설정되지 않았습니다.');
  const origin=new URL(endpoint);
  if(origin.protocol!=='https:'||!origin.hostname.endsWith('.cognitiveservices.azure.com')) throw new Error('Azure Speech 주소가 올바르지 않습니다.');
  const url=`${origin.origin}/stt/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed`;
  const response=await fetch(url,{method:'POST',headers:{'Ocp-Apim-Subscription-Key':key,'Content-Type':'audio/wav; codecs=audio/pcm; samplerate=16000',Accept:'application/json'},body:new Uint8Array(audio),signal:AbortSignal.timeout(30000)});
  if(!response.ok) throw new Error(`질문 답변 음성 인식 실패 (${response.status})`);
  const result=await response.json();
  const transcript=String(result?.NBest?.[0]?.Display||result?.DisplayText||'').trim();
  if(result?.RecognitionStatus!=='Success'||!transcript) throw new Error('말한 내용을 인식하지 못했어요. 다시 녹음해 주세요.');
  return transcript.slice(0,500);
}
async function analyzeAzure(buffer:Buffer):Promise<{raw:unknown;source:'azure'|'mock'}> {
  if(mock()) return {raw:mockAzureResult,source:'mock'};
  const key=process.env.AZURE_SPEECH_KEY, endpoint=process.env.AZURE_SPEECH_ENDPOINT;
  if(!key||!endpoint) throw new Error('Azure Speech 연결이 설정되지 않았습니다.');
  const origin=new URL(endpoint);
  if(origin.protocol!=='https:'||!origin.hostname.endsWith('.cognitiveservices.azure.com')) throw new Error('Azure Speech 주소가 올바르지 않습니다.');
  const config={ReferenceText:samplePassage.text,GradingSystem:'HundredMark',Granularity:'Phoneme',EnableProsodyAssessment:true,PhonemeAlphabet:'IPA',EnableMiscue:true};
  const url=`${origin.origin}/stt/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed`;
  const res=await fetch(url,{method:'POST',headers:{'Ocp-Apim-Subscription-Key':key,'Pronunciation-Assessment':Buffer.from(JSON.stringify(config)).toString('base64'),'Content-Type':'audio/wav; codecs=audio/pcm; samplerate=16000',Accept:'application/json'},body:new Uint8Array(buffer),signal:AbortSignal.timeout(30000)});
  if(!res.ok) throw new Error(`Azure 발음 분석 실패 (${res.status})`);
  const raw=await res.json(); if(raw?.RecognitionStatus!=='Success'||!raw?.NBest?.[0]) throw new Error('Azure에서 평가 가능한 음성을 인식하지 못했습니다.');
  return {raw,source:'azure'};
}
export async function assess(studentId:string,audio:Buffer):Promise<Assessment> {
  wavDuration(audio);
  const student=await eligibleStudent(studentId); if(!student) throw new Error('승인된 GK003 TIME 03 진도가 없어 평가할 수 없습니다.');
  const digest=createHash('sha256').update(audio).digest('hex');
  const id=createHash('sha256').update(`${studentId}:${samplePassage.id}:${digest}`).digest('hex');
  const existing=await getAssessment(id); if(existing) return existing;
  const row:Assessment={id,studentId,studentName:student.name,courseId:samplePassage.courseId,volume:samplePassage.volume,time:samplePassage.time,passageId:samplePassage.id,passageTitle:samplePassage.title,passageText:samplePassage.text,assessedAt:new Date().toISOString(),status:'pending',source:mock()?'mock':'azure',azureRawResult:null,reports:{},advancedVisibleToStudent:false};
  if(!await reserve(row)) return (await getAssessment(id))!;
  try {
    const result=await analyzeAzure(audio); row.azureRawResult=result.raw; row.source=result.source; row.status='complete';
    const previous=(await listAssessments(studentId)).find(r=>r.id!==id && r.status==='complete');
    row.reports.simple=reportRecord(id,'simple',makeSimple(row,previous)); await saveAssessment(row);
  } catch(error) {row.status='failed';row.error=error instanceof Error?error.message:'분석 실패';await saveAssessment(row);}
  return row;
}
export async function ensureAdvanced(row:Assessment):Promise<Assessment> {
  if(row.status!=='complete'||!row.azureRawResult) throw new Error('완료된 Azure 원본 결과가 없습니다.');
  if(row.reports.advanced) return row;
  const previous=(await listAssessments(row.studentId)).find(r=>r.id!==row.id&&r.status==='complete');
  row.reports.advanced=reportRecord(row.id,'advanced',makeAdvanced(row,previous)); await saveAssessment(row); return row;
}
