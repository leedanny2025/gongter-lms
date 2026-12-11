'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

const awaitingQuestionBank = [
  'GK003 Vol 2·3', 'GR101 Vol 2·3', 'GR102 Vol 1·2·3',
  'GR104 Vol 1', 'PK001·PK002',
];

export default function TextbookPracticeChooser({ studentId }: { studentId: string }) {
  const [coverage, setCoverage] = useState<Record<string, number[]>>({});
  const [courseId, setCourseId] = useState('');
  const [time, setTime] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/textbook-practice-status', { cache: 'no-store' })
      .then(async response => {
        if (!response.ok) throw new Error('교재 문제 목록을 불러오지 못했어요.');
        return response.json() as Promise<{ coverage: Record<string, number[]> }>;
      })
      .then(data => {
        setCoverage(data.coverage);
        const first = Object.keys(data.coverage).sort()[0] || '';
        setCourseId(first);
        setTime(data.coverage[first]?.[0] || 0);
      })
      .catch(cause => setError((cause as Error).message));
  }, []);

  const courses = useMemo(() => Object.keys(coverage).sort(), [coverage]);
  const times = coverage[courseId] || [];
  const volume = time <= 12 ? 1 : time <= 24 ? 2 : 3;

  return <section style={{ background: 'white', borderRadius: 20, padding: 22, boxShadow: '0 4px 16px #1e293b12' }}>
    <div style={{ fontSize: 12, fontWeight: 800, color: '#047857' }}>교재 TIME 기준</div>
    <h1 style={{ margin: '8px 0', fontSize: 22, color: '#1e293b' }}>공터 교재 연습 퀴즈</h1>
    <p style={{ margin: '0 0 18px', color: '#64748b', fontSize: 14, lineHeight: 1.6 }}>교재 TIME마다 기본 20문제를 풀어요. GK는 단어·주어와 동사, GR은 영영 어휘·스토리 중심입니다. 네 단계 난이도는 관리자가 설정합니다.</p>
    {error ? <p role="status">{error}</p> : courses.length ? <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <label style={{ display: 'grid', gap: 6, minWidth: 130, fontSize: 13, fontWeight: 700 }}>교재 과정
          <select value={courseId} onChange={event => { const next = event.target.value; setCourseId(next); setTime(coverage[next]?.[0] || 0); }} style={{ padding: 10, borderRadius: 9, border: '1px solid #cbd5e1' }}>
            <optgroup label="퀴즈 이용 가능">{courses.map(course => <option key={course} value={course}>{course}</option>)}</optgroup>
            <optgroup label="교재 자료 확인 · 퀴즈 준비 중">{awaitingQuestionBank.map(label => <option key={label} disabled value={`pending-${label}`}>{label} · 준비 중</option>)}</optgroup>
          </select>
        </label>
        <label style={{ display: 'grid', gap: 6, minWidth: 130, fontSize: 13, fontWeight: 700 }}>교재 TIME
          <select value={time} onChange={event => setTime(Number(event.target.value))} style={{ padding: 10, borderRadius: 9, border: '1px solid #cbd5e1' }}>
            {times.map(value => <option key={value} value={value}>Vol {value <= 12 ? 1 : value <= 24 ? 2 : 3} · TIME {String(value).padStart(2, '0')}</option>)}
          </select>
        </label>
      </div>
      {time > 0 && <Link href={`/student/${studentId}/practice/textbook/start?courseId=${encodeURIComponent(courseId)}&time=${time}`}
        style={{ display: 'block', textAlign: 'center', padding: '14px 18px', borderRadius: 12, background: '#047857', color: 'white', textDecoration: 'none', fontSize: 16, fontWeight: 800 }}>
        {courseId} Vol {volume} · 교재 TIME {String(time).padStart(2, '0')} 시작하기 →
      </Link>}
      <p style={{ margin: '12px 0 0', color: '#64748b', fontSize: 12, lineHeight: 1.5 }}>GK003·GR101은 현재 Vol 1만, GK004·GK005·GR103은 Vol 1~3이 열려 있습니다. 자료가 있는 다른 권은 문제은행 검수 후 열립니다.</p>
    </> : <p role="status">교재 문제 목록을 불러오는 중…</p>}
  </section>;
}
