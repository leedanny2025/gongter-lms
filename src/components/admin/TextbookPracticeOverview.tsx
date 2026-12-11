'use client';

import { useEffect, useState } from 'react';

type Summary = { coverage: Record<string, number[]>; lessonCount: number; questionCount: number };

export default function TextbookPracticeOverview() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    fetch('/api/admin/textbook-practice-status', { cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('교재 문제 현황을 불러오지 못했어요.');
        return response.json() as Promise<Summary>;
      })
      .then(setSummary)
      .catch(cause => setError((cause as Error).message));
  }, []);
  return <section style={{ background: 'white', border: '1px solid #d1fae5', borderRadius: 16, padding: 18 }}>
    <h2 style={{ margin: '0 0 8px', fontSize: 19 }}>공터 교재 문제은행</h2>
    <p style={{ margin: '0 0 12px', color: '#475569', fontSize: 13 }}>학생은 연습 퀴즈 화면에서 교재 과정과 교재 TIME을 직접 선택합니다. 아래 숫자는 실제로 등록된 문제은행만 포함합니다. 다른 교재의 원본 자료와 퀴즈 등록 상태는 구분됩니다.</p>
    {summary ? <>
      <strong style={{ color: '#047857' }}>{summary.questionCount.toLocaleString()}문항 · 교재 TIME {summary.lessonCount}개</strong>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
        {Object.entries(summary.coverage).map(([course, times]) => <span key={course} style={{ padding: '7px 10px', borderRadius: 8, background: '#ecfdf5', fontSize: 13 }}>
          <strong>{course}</strong> · TIME {times[0]}–{times[times.length - 1]} · {times.length * 15}문항
        </span>)}
      </div>
    </> : <p role="status">{error || '교재 문제 현황을 불러오는 중…'}</p>}
  </section>;
}
