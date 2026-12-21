'use client';

import { useEffect,useState } from 'react';
import PronunciationReport from '@/components/PronunciationReport';
import { publicQuestions } from '@/lib/pronunciation/lesson';
import type { ReportRecord, SimpleReport, AdvancedReport, OralAnswer } from '@/lib/pronunciation/types';
import styles from './pronunciation.module.css';

type Row={id:string;studentId:string;studentName:string;courseId:string;volume:number;time:number;assessedAt:string;status:string;source:string;simple:ReportRecord|null;advanced:ReportRecord|null;answers:Record<string,OralAnswer>;advancedVisibleToStudent:boolean};
export default function AdminPronunciationPage(){
  const [rows,setRows]=useState<Row[]>([]),[selected,setSelected]=useState<Row|null>(null),[mode,setMode]=useState<'simple'|'advanced'>('simple'),[busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{fetch('/api/pronunciation',{cache:'no-store'}).then(r=>r.json().then(data=>({ok:r.ok,data}))).then(({ok,data})=>{if(!ok)throw new Error(data.error||'조회 실패');setRows(data.assessments||[]);}).catch(e=>setError(e instanceof Error?e.message:'조회 실패'));},[]);
  const update=(row:Row)=>{setRows(current=>current.map(item=>item.id===row.id?row:item));setSelected(row);};
  const openAdvanced=async()=>{if(!selected)return;setMode('advanced');if(selected.advanced)return;setBusy(true);setError('');try{const response=await fetch('/api/pronunciation/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({assessmentId:selected.id})});const data=await response.json();if(!response.ok)throw new Error(data.error||'생성 실패');update({...selected,advanced:data.report});}catch(e){setError(e instanceof Error?e.message:'생성 실패');}finally{setBusy(false);}};
  const saveSettings=async(publish:boolean,approve:boolean)=>{if(!selected)return;setBusy(true);setError('');try{const response=await fetch('/api/pronunciation/report',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({assessmentId:selected.id,publish,approve})});const data=await response.json();if(!response.ok)throw new Error(data.error||'저장 실패');
    const approval=data.approvedAt as string|null;const updated={...selected,advancedVisibleToStudent:publish,simple:selected.simple?{...selected.simple,teacher_approved_at:approval}:null,advanced:selected.advanced?{...selected.advanced,teacher_approved_at:approval}:null};update(updated);
  }catch(e){setError(e instanceof Error?e.message:'저장 실패');}finally{setBusy(false);}};
  const simple=selected?.simple?.structured_report_json as SimpleReport|undefined;const advanced=selected?.advanced?.structured_report_json as AdvancedReport|undefined;
  return <main className={styles.page}><header><h1>발음 평가 리포트</h1><p>학생별 평가를 확인하고 심층 분석을 생성·승인할 수 있습니다.</p></header>
    {error&&<p className={styles.error} role="alert">{error}</p>}
    <div className={styles.layout}><section className={styles.list}><h2>평가 목록</h2>{rows.length===0&&<p>평가 기록이 없습니다.</p>}{rows.map(row=><button key={row.id} className={styles.row} aria-pressed={selected?.id===row.id} onClick={()=>{setSelected(row);setMode('simple');}}><strong>{row.studentName}</strong><span>{row.courseId} VOL {row.volume} TIME {String(row.time).padStart(2,'0')}</span><small>{new Date(row.assessedAt).toLocaleString('ko-KR')} · {row.status==='complete'?'완료':row.status}</small>{row.source==='mock'&&<small>MOCK 평가</small>}</button>)}</section>
      <section className={styles.detail}>{!selected?<div className={styles.placeholder}>왼쪽에서 평가를 선택하세요.</div>:<>{selected.source==='mock'&&<p className={styles.mock}>MOCK · 실제 Azure 분석 결과가 아닙니다.</p>}
        <div className={styles.answers}><h2>지문 질문 답변</h2>{publicQuestions.map(question=>{const answer=selected.answers?.[question.id];return <div key={question.id} className={styles.answer}><strong>{question.prompt}</strong><p>선택한 보기: {question.options.find(option=>option.id===answer?.selectedOptionId)?.text||'미제출'}{answer?` · ${answer.optionCorrect?'정답':'오답'}`:''}</p><p>음성 답변: {answer?answer.recognition==='mock'?'MOCK 제출 · 실제 음성 전사 없음':answer.transcript||'전사 없음':'미제출'}</p>{answer&&<small>{new Date(answer.submittedAt).toLocaleString('ko-KR')} · 음성 내용은 교사 확인용이며 독해력 자동 판정이 아닙니다.</small>}</div>;})}</div>
        {simple&&<><div className={styles.tabs} role="tablist" aria-label="분석 종류"><button role="tab" aria-selected={mode==='simple'} onClick={()=>setMode('simple')}>심플 분석</button><button role="tab" aria-selected={mode==='advanced'} onClick={()=>void openAdvanced()} disabled={busy}>심층 분석</button></div>
          <div className={styles.actions}><button disabled={busy} onClick={()=>void saveSettings(selected.advancedVisibleToStudent,true)}>{selected.simple?.teacher_approved_at?'교사 승인 완료':'교사 승인'}</button><button disabled={busy||!selected.advanced} onClick={()=>void saveSettings(!selected.advancedVisibleToStudent,false)}>{selected.advancedVisibleToStudent?'학생·학부모 공개 해제':'심층 분석 학생·학부모 공개'}</button></div>
          {mode==='advanced'&&!advanced?<p>{busy?'저장된 Azure 결과로 심층 분석 생성 중…':'심층 분석을 불러오지 못했습니다.'}</p>:<PronunciationReport simple={simple} advanced={advanced} mode={mode}/>}</>}
        {!simple&&<p>평가가 아직 완료되지 않았습니다.</p>}
      </>}</section></div>
  </main>;
}
