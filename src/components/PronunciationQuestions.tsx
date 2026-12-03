'use client';

import { useEffect,useRef,useState } from 'react';
import { audioBlobToWav } from '@/lib/pronunciation/wav-client';
import type { OralAnswer } from '@/lib/pronunciation/types';
import styles from './pronunciation-questions.module.css';

export type StudentQuestion={id:string;prompt:string;hint:string;options:{id:string;text:string}[]};
export default function PronunciationQuestions({assessmentId,questions,answers,onAnswer}:{assessmentId:string;questions:StudentQuestion[];answers:Record<string,OralAnswer>;onAnswer:(answer:OralAnswer)=>void}){
  const [index,setIndex]=useState(0),[selected,setSelected]=useState(''),[recording,setRecording]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const recorder=useRef<MediaRecorder|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  useEffect(()=>()=>{recorder.current?.stream.getTracks().forEach(track=>track.stop());if(timer.current)clearTimeout(timer.current);},[]);
  const question=questions[index],answer=question?answers[question.id]:undefined;
  if(!question)return null;
  const submit=async(blob:Blob,optionId:string)=>{setBusy(true);setError('');try{
    const wav=await audioBlobToWav(blob);const form=new FormData();form.set('assessmentId',assessmentId);form.set('questionId',question.id);form.set('optionId',optionId);form.set('audio',wav,'answer.wav');
    const response=await fetch('/api/pronunciation/answers',{method:'POST',body:form});const data=await response.json();if(!response.ok)throw new Error(data.error||'답변을 저장하지 못했어요.');
    onAnswer(data.answer as OralAnswer);
  }catch(e){setError(e instanceof Error?e.message:'답변을 저장하지 못했어요.');}finally{setBusy(false);}};
  const start=async()=>{if(!selected){setError('보기를 먼저 골라 주세요.');return;}setError('');try{
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw new Error('이 브라우저에서 음성 답변을 녹음할 수 없습니다.');
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});const chunks:Blob[]=[];const media=new MediaRecorder(stream);recorder.current=media;
    media.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
    media.onstop=()=>{stream.getTracks().forEach(track=>track.stop());setRecording(false);if(timer.current)clearTimeout(timer.current);if(chunks.length)void submit(new Blob(chunks,{type:media.mimeType}),selected);};
    media.start();setRecording(true);timer.current=setTimeout(()=>media.state==='recording'&&media.stop(),12000);
  }catch(e){setError(e instanceof Error?e.message:'마이크를 사용할 수 없습니다.');}};
  const next=()=>{setIndex(current=>Math.min(current+1,questions.length-1));setSelected('');setError('');};
  const completed=questions.filter(item=>answers[item.id]).length;
  return <section className={styles.card} aria-label="지문 내용 질문"><div className={styles.top}><span>2단계 · 질문에 답하기</span><strong>{completed}/{questions.length} 완료</strong></div>
    <div className={styles.progress}><span style={{width:`${100*completed/questions.length}%`}}/></div>
    <p className={styles.count}>질문 {index+1} / {questions.length}</p><h2>{question.prompt}</h2><p className={styles.hint}>{question.hint}</p>
    <p>① 알맞은 보기를 누른 뒤 ② 그 답을 영어 문장으로 말해 주세요.</p>
    <div className={styles.options}>{question.options.map(option=><button key={option.id} type="button" disabled={!!answer||recording||busy} aria-pressed={(answer?.selectedOptionId||selected)===option.id} onClick={()=>setSelected(option.id)}>{option.text}</button>)}</div>
    {!answer?<div className={styles.actions}><button type="button" disabled={busy||!selected} onClick={recording?()=>recorder.current?.stop():()=>void start()}>{recording?'■ 답변 녹음 마치기':busy?'음성 확인·저장 중…':'🎙 답변 말하기'}</button>{recording&&<span role="status">최대 12초 녹음</span>}</div>:
      <div className={styles.result}><strong>{answer.optionCorrect?'보기 정답이에요!':'보기는 다시 지문을 읽고 확인해 보세요.'}</strong><p>{answer.recognition==='mock'?'MOCK: 음성 전사는 제공되지 않습니다. 실제 답변 내용은 평가하지 않았습니다.':`말한 내용(자동 전사): ${answer.transcript||'인식되지 않음'}`}</p><p>음성 답변 제출 완료 · 교사가 전사 내용을 확인할 수 있어요.</p></div>}
    {error&&<p role="alert" className={styles.error}>{error}</p>}
    {answer&&index<questions.length-1&&<button type="button" className={styles.next} onClick={next}>다음 질문 →</button>}
    {completed===questions.length&&index===questions.length-1&&<p className={styles.done}>지문 읽기와 질문 답변을 모두 완료했어요!</p>}
  </section>;
}
