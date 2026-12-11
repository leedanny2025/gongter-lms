'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { useStore } from '@/lib/store';
import type { TestRecord } from '@/lib/types';
import TextbookPracticeChooser from '@/components/student/TextbookPracticeChooser';

function Review({ record }: { record: TestRecord }) {
  const wrong = record.quizReview?.filter(item => !item.correct) || [];
  return <details style={{ marginTop: 12 }}><summary style={{ cursor: 'pointer', color: '#4f46e5', fontWeight: 700, fontSize: 13 }}>오답 {wrong.length}개 보기</summary>
    {wrong.length ? wrong.map((item, index) => <div key={item.questionId} style={{ padding: '12px 0', borderTop: '1px solid #e2e8f0', marginTop: 10, fontSize: 13, lineHeight: 1.6 }}>
      <strong>{index + 1}. {item.prompt}</strong><div>내 답: {item.selected.join(' ')}</div><div>정답: {item.expected.join(' ')}</div><div style={{ color: '#64748b' }}>{item.explanation}</div>
    </div>) : <p style={{ color: '#15803d', fontSize: 13 }}>모두 맞혔어요!</p>}
  </details>;
}

export default function StudentPracticePage() {
  const { id } = useParams<{ id: string }>();
  const { state } = useStore();
  const student = state.students.find(item => item.id === id);
  const [status, setStatus] = useState<{ ready: boolean; courseId?: string; time?: number; count?: number; assignedCount?: number; reason?: string; fallback?: boolean } | null>(null);
  useEffect(() => { fetch('/api/practice-status', { cache: 'no-store' }).then(response => response.ok ? response.json() : null).then(setStatus).catch(() => setStatus(null)); }, []);
  const records = state.testRecords.filter(item => item.kind === 'quiz-practice' && item.studentId === id)
    .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
  if (!student) return <p>학생을 찾을 수 없어요.</p>;
  return <div style={{ maxWidth: 720, margin: '0 auto', display: 'grid', gap: 16 }}>
    <section style={{ background: 'white', borderRadius: 20, padding: 22, boxShadow: '0 4px 16px #1e293b12' }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: '#6366f1' }}>{status?.courseId ? `${status.courseId} · TIME ${String(status.time).padStart(2, '0')}` : '내 진도 연습'}</div>
      <h1 style={{ margin: '8px 0', fontSize: 22, color: '#1e293b' }}>영어 연습 퀴즈</h1>
      {status?.assignedCount ? <p style={{ color: '#4f46e5', fontSize: 13, fontWeight: 700 }}>선생님이 지정한 문제 {status.assignedCount}개 포함</p> : null}
      <p style={{ margin: '0 0 18px', color: '#64748b', fontSize: 14, lineHeight: 1.6 }}>{status?.fallback ? '확인된 진도가 등록되기 전까지 기본 연습 문제를 풀어요.' : '내 진도에 맞는 단어·문장·활용 문제 15개를 풀어요.'} 끝나면 점수와 오답이 자동으로 기록돼요.</p>
      {status?.ready ? <Link href={`/student/${id}/practice/start`} style={{ display: 'block', textAlign: 'center', padding: '14px 18px', borderRadius: 12, background: '#4f46e5', color: 'white', textDecoration: 'none', fontSize: 16, fontWeight: 800 }}>내 진도 15문제 시작하기 →</Link> : <p role="status" style={{ padding: 14, borderRadius: 12, background: '#eef2ff', color: '#3730a3', fontSize: 14 }}>{!status ? '퀴즈 준비 상태 확인 중…' : status.reason === 'confirmed-progress' ? '선생님이 진도를 확인하면 퀴즈가 열려요.' : `이 TIME 문제 ${status.count || 0}/15개가 준비됐어요. 선생님이 문제를 추가하면 시작할 수 있어요.`}</p>}
      <p style={{ margin: '10px 0 0', color: '#94a3b8', fontSize: 12, textAlign: 'center' }}>로그인 시간이 지나면 학생 선택 화면에서 다시 로그인해 주세요.</p>
    </section>
    <TextbookPracticeChooser studentId={id} />
    <section style={{ background: 'white', borderRadius: 20, padding: 22, boxShadow: '0 4px 16px #1e293b12' }}>
      <h2 style={{ margin: '0 0 14px', fontSize: 18, color: '#1e293b' }}>나의 학습 기록 <span style={{ color: '#6366f1', fontSize: 14 }}>{records.length}회</span></h2>
      {records.length === 0 ? <p style={{ color: '#94a3b8', fontSize: 14 }}>아직 완료한 퀴즈가 없어요.</p> : records.map(record => <article key={record.id} style={{ padding: '16px 0', borderTop: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}><div><strong style={{ color: '#1e293b' }}>{record.subject}</strong><div style={{ color: '#64748b', fontSize: 12, marginTop: 5 }}>{record.date} · {record.quizCorrectCount ?? '—'}/15 정답</div></div><strong style={{ color: '#4f46e5', fontSize: 22, whiteSpace: 'nowrap' }}>{record.score}점</strong></div>
        <Review record={record} />
      </article>)}
    </section>
  </div>;
}
