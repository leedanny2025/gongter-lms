'use client';

import type { AdvancedReport, ReportItem, SimpleReport } from '@/lib/pronunciation/types';
import styles from './pronunciation-report.module.css';

function Items({items}:{items:ReportItem[]}) {return <ul className={styles.items}>{items.map((item,index)=><li key={`${item.label}-${index}`}><strong>{item.label}</strong> <span className={styles.tag}>{item.evidence}</span><p>{item.detail}</p>{item.basis&&<small>근거: {item.basis}</small>}</li>)}</ul>}
const sections: {key:keyof AdvancedReport;title:string}[]=[
  {key:'areas',title:'전체 평가 및 영역별 점수'},{key:'phonemes',title:'음소별 정확도와 반복 오류'},{key:'consonantsVowelsClustersStress',title:'자음·모음·자음군·음절·강세'},
  {key:'decoding',title:'단어 해독·읽기 자동화 관찰'},{key:'fluency',title:'유창성 · WPM/WCPM · 멈춤 · 반복'},
  {key:'prosody',title:'문장 운율과 낭독'},{key:'strengths',title:'강점 TOP 3'},{key:'weaknesses',title:'약점 TOP 3'},
  {key:'hypotheses',title:'가능한 원인 가설'},{key:'verification',title:'추가 평가 제안'},{key:'corrections',title:'오류별 교정 전략'},
  {key:'fourWeekPlan',title:'4주 지도 계획'},{key:'growth',title:'이전 평가와 성장 비교'},{key:'teacherOpinion',title:'교사용 상세 의견'},{key:'parentSummary',title:'학부모용 요약'},
];
export default function PronunciationReport({simple,advanced,mode}:{simple:SimpleReport;advanced?:AdvancedReport|null;mode:'simple'|'advanced'}) {
  if(mode==='advanced'&&advanced) return <div className={styles.report}>
    <header><h2>심층 분석</h2><p>{simple.studentName} · {simple.courseId} VOL {simple.volume} TIME {String(simple.time).padStart(2,'0')} · {new Date(simple.assessedAt).toLocaleDateString('ko-KR')}</p></header>
    <p className={styles.notice}>Observed = 측정·관찰 / Hypothesis = 교육적 추정 / Needs Verification = 별도 확인 필요. 발음 녹음만으로 독해력·문법·인지 능력·학습장애를 진단하지 않습니다.</p>
    {sections.map(({key,title})=><section key={key}><h3>{title}</h3><Items items={advanced[key] as ReportItem[]}/></section>)}
    <section><h3>5일 단기 교정 과제</h3><Practice days={simple.practiceDays}/></section>
  </div>;
  return <div className={styles.report}>
    <header><h2>심플 분석</h2><p>{simple.studentName} · {simple.courseId} VOL {simple.volume} TIME {String(simple.time).padStart(2,'0')}</p><p>{simple.passageTitle} · {new Date(simple.assessedAt).toLocaleDateString('ko-KR')}</p></header>
    {simple.source==='mock'&&<p className={styles.mock}>MOCK 평가 · 실제 Azure 분석 결과가 아닙니다.</p>}
    <div className={styles.score}>{simple.score===null?'미평가':`${simple.score}점`}<small>Azure 종합 발음 점수</small></div><p>{simple.summary}</p>
    <section><h3>교정할 단어 TOP 5</h3>{simple.topWords.length?<ol className={styles.words}>{simple.topWords.map((w,i)=><li key={`${w.word}-${i}`}><strong>{w.word}</strong> <span>{w.ipa?`/${w.ipa}/`:'IPA 미평가'}</span> <b>{w.accuracy}점</b><p>{w.errorType==='Unknown'?'오류 유형 미평가':w.errorType} · {w.correction}</p><small>{w.basis}</small></li>)}</ol>:<p>근거 있는 오류 단어가 없습니다.</p>}</section>
    <section><h3>교정할 문장 TOP 3</h3>{simple.topSentences.length?<ol className={styles.words}>{simple.topSentences.map((s,i)=><li key={i}><strong>{s.text}</strong><p>문제 단어: {s.problemWords.join(', ')||'없음'} · 멈춤: {s.pauses.join(', ')||'관찰되지 않음'} · 반복: 미평가</p><p>의미 단위 연습: {s.practice}</p><small>{s.basis} · {s.score}점</small></li>)}</ol>:<p>평가 가능한 오류 문장이 없습니다.</p>}</section>
    <section><h3>이번 주 핵심 약점 3개</h3><Items items={simple.weaknesses}/></section>
    <section><h3>나의 5일 연습 · 하루 약 10분</h3><Practice days={simple.practiceDays}/></section>
    <section><h3>재평가 목표</h3><p>{simple.reevaluationGoal}</p></section>
  </div>;
}
function Practice({days}:{days:SimpleReport['practiceDays']}){return <ol className={styles.words}>{days.map(day=><li key={day.day}><strong>{day.day}일차 · {day.stage}단계 · {day.goal}</strong><p>단어: {day.words.join(', ')||'평가 지문'} / 문장: {day.sentence}</p><p>{day.repetitions}회 · 완료 기준: {day.completion}</p></li>)}</ol>}
