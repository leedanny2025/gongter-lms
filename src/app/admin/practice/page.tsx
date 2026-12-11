'use client';

import { useState } from 'react';
import { useStore } from '@/lib/store';
import PracticeQuestionManager from '@/components/admin/PracticeQuestionManager';
import TextbookPracticeOverview from '@/components/admin/TextbookPracticeOverview';

export default function AdminPracticePage() {
  const { state } = useStore();
  const [studentId, setStudentId] = useState('');
  const sortedStudents = [...state.students].sort((a, b) => a.name.trim().localeCompare(b.name.trim(), 'ko'));
  const records = state.testRecords.filter(item => item.kind === 'quiz-practice' && (!studentId || item.studentId === studentId))
    .sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
  const completedStudents = new Set(records.map(item => item.studentId)).size;
  return <div style={{ maxWidth: 1050, margin: '0 auto', display: 'grid', gap: 16 }}>
    <div><h1 style={{ margin: 0, fontSize: 24 }}>연습 퀴즈 기록</h1><p style={{ margin: '7px 0 0', color: '#64748b', fontSize: 14 }}>학생별 15문제 풀이 결과와 오답을 확인합니다.</p></div>
    <TextbookPracticeOverview />
    <PracticeQuestionManager students={state.students} progressRecords={state.testRecords} />
    <section style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 16, padding: 18 }}>
      <label style={{ display: 'grid', gap: 7, maxWidth: 320, fontSize: 13, fontWeight: 700 }}>학생 선택
        <select value={studentId} onChange={event => setStudentId(event.target.value)} style={{ minHeight: 42, border: '1px solid #cbd5e1', borderRadius: 9, padding: '8px 10px', background: 'white' }}>
          <option value="">전체 학생</option>{sortedStudents.map(student => <option key={student.id} value={student.id}>{student.name.trim()}</option>)}
        </select>
      </label>
      <div style={{ display: 'flex', gap: 16, marginTop: 16, color: '#475569', fontSize: 14 }}><span>완료 <strong>{records.length}회</strong></span><span>참여 학생 <strong>{completedStudents}명</strong></span></div>
    </section>
    <section style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 16, padding: '4px 18px' }}>
      {records.length === 0 ? <p style={{ padding: '20px 0', color: '#94a3b8' }}>아직 완료된 퀴즈가 없습니다.</p> : records.map(record => {
        const wrong = record.quizReview?.filter(item => !item.correct) || [];
        return <article key={record.id} style={{ padding: '16px 0', borderBottom: '1px solid #e2e8f0' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div><strong style={{ fontSize: 15 }}>{record.studentName}</strong><div style={{ marginTop: 4, color: '#64748b', fontSize: 12 }}>{record.subject} · {record.date} · {record.quizCorrectCount ?? '—'}/15 정답</div></div>
            <strong style={{ fontSize: 21, color: '#4f46e5', whiteSpace: 'nowrap' }}>{record.score}점</strong>
          </div>
          <details style={{ marginTop: 10 }}><summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 700, color: '#4f46e5' }}>오답 {wrong.length}개 · 전체 답안 보기</summary>
            <div style={{ marginTop: 10 }}>{record.quizReview?.map((item, index) => <div key={item.questionId} style={{ padding: '10px 0', borderTop: '1px solid #f1f5f9', fontSize: 13, lineHeight: 1.6 }}>
              <strong style={{ color: item.correct ? '#15803d' : '#b91c1c' }}>{index + 1}. {item.correct ? '정답' : '오답'} · {item.prompt}</strong>
              <div>학생 답: {item.selected.join(' ')}</div><div>정답: {item.expected.join(' ')}</div><div style={{ color: '#64748b' }}>{item.explanation}</div>
            </div>)}</div>
          </details>
        </article>;
      })}
    </section>
  </div>;
}
