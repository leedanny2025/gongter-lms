'use client';

import { useEffect,useRef,useState } from 'react';
import { useParams } from 'next/navigation';
import PronunciationReport from '@/components/PronunciationReport';
import PronunciationQuestions, { type StudentQuestion } from '@/components/PronunciationQuestions';
import { audioBlobToWav } from '@/lib/pronunciation/wav-client';
import type { ReportRecord, SimpleReport, AdvancedReport, OralAnswer } from '@/lib/pronunciation/types';
import styles from './pronunciation.module.css';

type Row={id:string;studentId:string;studentName:string;assessedAt:string;status:string;source:string;error?:string;simple:ReportRecord|null;advanced:ReportRecord|null;answers:Record<string,OralAnswer>};
type Lesson={title:string;text:string;notice:string;questions:StudentQuestion[]};
export default function StudentPronunciationPage(){
  const id=useParams().id as string;
  const [lesson,setLesson]=useState<Lesson|null>(null),[rows,setRows]=useState<Row[]>([]),[selected,setSelected]=useState<Row|null>(null);
  const [mode,setMode]=useState<'simple'|'advanced'>('simple'),[recording,setRecording]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const recorder=useRef<MediaRecorder|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  useEffect(()=>{fetch('/api/pronunciation',{cache:'no-store'}).then(r=>r.json().then(data=>({ok:r.ok,data}))).then(({ok,data})=>{
    if(!ok){setError(data.error||'로그인이 필요합니다.');return;}setLesson(data.lesson);const mine=(data.assessments||[]).filter((row:Row)=>row.studentId===id);setRows(mine);setSelected(mine[0]||null);
  }).catch(()=>setError('평가를 불러오지 못했습니다.'));return()=>{recorder.current?.stream.getTracks().forEach(track=>track.stop());if(timer.current)clearTimeout(timer.current);};},[id]);
  const submit=async(blob:Blob)=>{setBusy(true);setError('');try{const wav=await audioBlobToWav(blob);const form=new FormData();form.set('audio',wav,'reading.wav');
    const response=await fetch('/api/pronunciation',{method:'POST',body:form});const data=await response.json();if(!response.ok)throw new Error(data.error||data.assessment?.error||'평가 실패');
    const row=data.assessment as Row;if(row.status==='pending')throw new Error('같은 녹음의 평가가 진행 중입니다. 잠시 후 새로고침해 주세요.');
    setRows(current=>[row,...current.filter(item=>item.id!==row.id)]);setSelected(row);setMode('simple');
  }catch(e){setError(e instanceof Error?e.message:'평가 실패');}finally{setBusy(false);}};
  const start=async()=>{setError('');try{if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw new Error('이 브라우저에서 녹음할 수 없습니다. 지원되는 브라우저를 사용해 주세요.');
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});const chunks:Blob[]=[];const media=new MediaRecorder(stream);recorder.current=media;
    media.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};media.onstop=()=>{stream.getTracks().forEach(track=>track.stop());setRecording(false);if(timer.current)clearTimeout(timer.current);if(chunks.length)void submit(new Blob(chunks,{type:media.mimeType}));};
    media.start();setRecording(true);timer.current=setTimeout(()=>media.state==='recording'&&media.stop(),24000);
  }catch(e){setError(e instanceof Error?e.message:'마이크를 사용할 수 없습니다.');}};
  const stop=()=>{if(recorder.current?.state==='recording')recorder.current.stop();};
  const simple=selected?.simple?.structured_report_json as SimpleReport|undefined;const advanced=selected?.advanced?.structured_report_json as AdvancedReport|undefined;
  const onAnswer=(answer:OralAnswer)=>{if(!selected)return;const updated={...selected,answers:{...selected.answers,[answer.questionId]:answer}};setSelected(updated);setRows(current=>current.map(row=>row.id===updated.id?updated:row));};
  return <main className={styles.page}><div className={styles.card}><h1>영어 읽기 발음 평가</h1><p className={styles.sub}>GK003 · VOL 1 · TIME 03</p>
    {!lesson&&<p className={styles.notice}>현재 승인된 GK003 TIME 03 진도가 있는 학생만 평가할 수 있습니다.</p>}
    {lesson&&<><p className={styles.notice}>{lesson.notice}</p><h2>1단계 · 지문 읽기</h2><h3>{lesson.title}</h3><blockquote>{lesson.text}</blockquote>
      <p>조용한 곳에서 지문을 또박또박 읽어 주세요. 25초 이내입니다.</p>
      <div className={styles.actions}><button disabled={busy} onClick={recording?stop:start}>{recording?'■ 녹음 마치기':busy?'분석 중…':'🎙 녹음 시작'}</button></div>
      {recording&&<p role="status">녹음 중 · 최대 24초 후 자동 종료</p>}
    </>}{error&&<p className={styles.error} role="alert">{error}</p>}</div>
    {rows.length>0&&<div className={styles.card}><h2>내 평가 기록</h2><select aria-label="평가 선택" value={selected?.id||''} onChange={event=>{setSelected(rows.find(row=>row.id===event.target.value)||null);setMode('simple');}}>{rows.map(row=><option key={row.id} value={row.id}>{new Date(row.assessedAt).toLocaleString('ko-KR')} · {row.status==='complete'?'완료':row.status==='failed'?'실패':'진행 중'}</option>)}</select></div>}
    {selected?.source==='mock'&&<p className={styles.mock}>MOCK · 이 결과는 실제 Azure 발음 분석이 아닙니다.</p>}
    {selected?.status==='complete'&&lesson&&<PronunciationQuestions key={selected.id} assessmentId={selected.id} questions={lesson.questions} answers={selected.answers||{}} onAnswer={onAnswer}/>}
    {simple&&<><div className={styles.tabs} role="tablist" aria-label="분석 종류"><button role="tab" aria-selected={mode==='simple'} onClick={()=>setMode('simple')}>심플 분석</button>{advanced&&<button role="tab" aria-selected={mode==='advanced'} onClick={()=>setMode('advanced')}>심층 분석</button>}</div><PronunciationReport simple={simple} advanced={advanced} mode={mode}/></>}
  </main>;
}
