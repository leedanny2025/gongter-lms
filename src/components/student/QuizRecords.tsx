'use client';

import { useStore } from '@/lib/store';
import type { TestRecord } from '@/lib/types';
import { repeatCount, textbookLessonOf } from '@/lib/practice-bridge/game-progress';
import { levelOf, starSummary } from '@/lib/practice-bridge/stars';

function Review({ record }: { record: TestRecord }) {
  const wrong = record.quizReview?.filter(item => !item.correct) || [];
  return <details style={{ marginTop: 12 }}><summary style={{ cursor: 'pointer', color: '#4f46e5', fontWeight: 700, fontSize: 13 }}>오답 {wrong.length}개 보기</summary>
    {wrong.length ? wrong.map((item, index) => <div key={item.questionId} style={{ padding: '12px 0', borderTop: '1px solid #e2e8f0', marginTop: 10, fontSize: 13, lineHeight: 1.6 }}>
      <strong>{index + 1}. {item.prompt}</strong><div>내 답: {item.selected.join(' ')}</div><div>정답: {item.expected.join(' ')}</div><div style={{ color: '#64748b' }}>{item.explanation}</div>
    </div>) : <p style={{ color: '#15803d', fontSize: 13 }}>모두 맞혔어요!</p>}
  </details>;
}

function replayUrl(record: TestRecord, practiceOnly: boolean, records: TestRecord[]) {
  const repeated = record.subject.match(/^(.+) 교재 TIME (\d{2}) 반복 연습 퀴즈$/);
  const lesson = repeated ? { courseName: repeated[1], time: Number(repeated[2]) } : textbookLessonOf(record.subject);
  if (!lesson) return null;
  const courseId = lesson.courseName.replace(' ', '').toUpperCase();
  return `/student/${record.studentId}/practice/textbook/start?courseId=${encodeURIComponent(courseId)}&time=${lesson.time}&${repeated ? `repeat=${repeatCount(records, record.studentId, lesson.courseName, lesson.time)}` : `level=${levelOf(record).id}`}${practiceOnly ? '&mode=practice' : ''}`;
}

/** Finished quizzes, newest first. The practice version keeps its own list. */
export default function QuizRecords({ studentId, practiceOnly = false }: { studentId: string; practiceOnly?: boolean }) {
  const { state } = useStore();
  const records = state.testRecords.filter(item => item.kind === 'quiz-practice' && item.studentId === studentId && Boolean(item.practiceOnly) === practiceOnly)
    .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
  return <section style={{ background: 'white', borderRadius: 20, padding: 22, boxShadow: '0 4px 16px #1e293b12' }}>
    <h2 style={{ margin: '0 0 14px', fontSize: 18, color: '#1e293b' }}>{practiceOnly ? '연습 버전 기록' : '나의 학습 기록'} <span style={{ color: '#6366f1', fontSize: 14 }}>{records.length}회</span></h2>
    {records.length === 0 ? <p style={{ color: '#94a3b8', fontSize: 14 }}>{practiceOnly ? '아직 완료한 연습이 없어요.' : '아직 완료한 퀴즈가 없어요.'}</p> : records.map(record => <article key={record.id} style={{ padding: '16px 0', borderTop: '1px solid #e2e8f0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}><div><strong style={{ color: '#1e293b' }}>{record.subject}</strong><div style={{ color: '#64748b', fontSize: 12, marginTop: 5 }}>{record.date} · {record.quizCorrectCount ?? '—'}/{record.quizReview?.length ?? 15} 정답</div><div style={{ color: '#a56a00', fontSize: 13, fontWeight: 800, marginTop: 5 }}>{starSummary(record)}</div></div><strong style={{ color: '#4f46e5', fontSize: 22, whiteSpace: 'nowrap' }}>{record.score}점</strong></div>
      <Review record={record} />
      {/* The start route creates a lesson, so it must not be prefetched by next/link. */}
      {replayUrl(record, practiceOnly, state.testRecords) && <a href={replayUrl(record, practiceOnly, state.testRecords)!} style={{ display: 'inline-block', marginTop: 12, padding: '10px 16px', borderRadius: 12, border: '2px solid #58cc02', color: '#2f6d02', fontSize: 14, fontWeight: 800, textDecoration: 'none' }}>다시 하기</a>}
    </article>)}
  </section>;
}
