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
    <TextbookPracticeChooser studentId={id} />
    {status?.assignedCount ? <section style={{ background: 'white', borderRadius: 20, padding: 22, boxShadow: '0 4px 16px #1e293b12' }}>
      <div style={{ fontSize: 12, fontWeight: 800, color: '#6366f1' }}>선생님 지정 · 컴퓨터 진도 TIME</div>
      <h2 style={{ margin: '8px 0', fontSize: 18, color: '#1e293b' }}>별도 지정 문제</h2>
      <p style={{ margin: '0 0 18px', color: '#64748b', fontSize: 14 }}>선생님이 지정한 문제 {status.assignedCount}개가 포함된 기존 컴퓨터 진도 퀴즈입니다. 위의 교재 퀴즈와 문제 구성이 다릅니다.</p>
      {status.ready && <Link href={`/student/${id}/practice/start`} style={{ display: 'block', textAlign: 'center', padding: '14px 18px', borderRadius: 12, background: '#4f46e5', color: 'white', textDecoration: 'none', fontSize: 15, fontWeight: 800 }}>선생님 지정 퀴즈 시작하기 →</Link>}
    </section> : null}
    <section style={{ background: 'white', borderRadius: 20, padding: 22, boxShadow: '0 4px 16px #1e293b12' }}>
      <h2 style={{ margin: '0 0 14px', fontSize: 18, color: '#1e293b' }}>나의 학습 기록 <span style={{ color: '#6366f1', fontSize: 14 }}>{records.length}회</span></h2>
      {records.length === 0 ? <p style={{ color: '#94a3b8', fontSize: 14 }}>아직 완료한 퀴즈가 없어요.</p> : records.map(record => <article key={record.id} style={{ padding: '16px 0', borderTop: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}><div><strong style={{ color: '#1e293b' }}>{record.subject}</strong><div style={{ color: '#64748b', fontSize: 12, marginTop: 5 }}>{record.date} · {record.quizCorrectCount ?? '—'}/15 정답</div></div><strong style={{ color: '#4f46e5', fontSize: 22, whiteSpace: 'nowrap' }}>{record.score}점</strong></div>
        <Review record={record} />
      </article>)}
    </section>
  </div>;
}
