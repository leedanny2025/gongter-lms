'use client';

import { textbookQuestionCount } from '@/lib/practice-bridge/textbook-stages';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { textbookCourseName, textbookVolumeLabel } from '@/lib/practice-bridge/textbook-labels';

type Coverage = Record<string, number[]>;
type Selection = { courseId: string; volume: number; time: number };

const plannedVolumes: Record<string, number> = {
  PK001: 3, PK002: 3, GK001: 3, GK002: 3, GK003: 3, GR101: 3, GR102: 3, GR104: 3,
  BASIC1: 3, BASIC2: 3, BASIC3: 3, INTERMEDIATE1: 3, INTERMEDIATE2: 3, INTERMEDIATE3: 3, INTERMEDIATE4: 3,
};
const volumeOf = (time: number) => Math.ceil(time / 12);
const timeLabel = (time: number) => String(time).padStart(2, '0');
const selectStyle = { padding: 10, borderRadius: 9, border: '1px solid #cbd5e1', minHeight: 42 };
const labelStyle = { display: 'grid', gap: 6, minWidth: 120, fontSize: 13, fontWeight: 700 };

function timeRanges(times: number[]) {
  const ranges: [number, number][] = [];
  for (const time of times) {
    const last = ranges.at(-1);
    if (last && time === last[1] + 1) last[1] = time;
    else ranges.push([time, time]);
  }
  return ranges.map(([first, last]) => first === last ? timeLabel(first) : timeLabel(first) + '–' + timeLabel(last)).join(', ');
}

function pendingBooks(coverage: Coverage) {
  const incomplete = Object.entries(plannedVolumes).flatMap(([course, count]) => {
    const available = coverage[course] || [];
    return Array.from({ length: count }, (_, index) => {
      const start = 12 * index + 1;
      const missing = Array.from({ length: 12 }, (_, offset) => start + offset).filter(time => !available.includes(time));
      if (!missing.length) return '';
      const book = textbookCourseName(course) + ' ' + textbookVolumeLabel(course, index + 1);
      return missing.length === 12 ? book : book + ' · TIME ' + timeRanges(missing);
    }).filter(Boolean);
  });
  return incomplete;
}

export default function TextbookPracticeChooser({ studentId }: { studentId: string }) {
  const [coverage, setCoverage] = useState<Coverage | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch('/api/textbook-practice-status', { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error(response.status === 401 ? '학생으로 다시 로그인해 주세요.' : '교재 문제 목록을 불러오지 못했어요.');
        const { coverage: available } = await response.json() as { coverage: Coverage };
        if (controller.signal.aborted) return;
        setCoverage(available);
        const courseId = Object.keys(available).sort()[0];
        const time = available[courseId]?.[0];
        if (time) setSelection({ courseId, volume: volumeOf(time), time });
      } catch (cause) {
        if (!controller.signal.aborted) setError((cause as Error).message);
      }
    })();
    return () => controller.abort();
  }, []);

  const courses = Object.keys(coverage || {}).sort();
  const courseTimes = coverage?.[selection?.courseId || ''] || [];
  const volumes = [...new Set(courseTimes.map(volumeOf))];
  const times = courseTimes.filter(time => volumeOf(time) === selection?.volume);
  const pending = coverage ? pendingBooks(coverage) : [];

  return <section style={{ background: 'white', borderRadius: 20, padding: 22, boxShadow: '0 4px 16px #1e293b12' }}>
    <h1 style={{ margin: '0 0 8px', fontSize: 22, color: '#1e293b' }}>공터 교재 연습 퀴즈</h1>
    <p style={{ margin: '0 0 18px', color: '#64748b', fontSize: 14, lineHeight: 1.6 }}>교재 TIME마다 {textbookQuestionCount}문제를 풀어요. 단어의 뜻과 쓰임을 익히고, 문장을 조립한 뒤 이야기의 단서를 찾아요.</p>
    {error ? <p role="status">{error}</p> : coverage && selection ? <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <label style={labelStyle}>교재 과정
          <select value={selection.courseId} onChange={event => {
            const courseId = event.target.value;
            const time = coverage[courseId][0];
            setSelection({ courseId, volume: volumeOf(time), time });
          }} style={selectStyle}>
            {courses.map(course => <option key={course} value={course}>{textbookCourseName(course)}</option>)}
          </select>
        </label>
        <label style={labelStyle}>교재 권
          <select value={selection.volume} onChange={event => {
            const volume = Number(event.target.value);
            const time = courseTimes.find(candidate => volumeOf(candidate) === volume);
            if (time !== undefined) setSelection({ ...selection, volume, time });
          }} style={selectStyle}>
            {volumes.map(volume => <option key={volume} value={volume}>{textbookVolumeLabel(selection.courseId, volume)}</option>)}
          </select>
        </label>
        <label style={labelStyle}>교재 TIME
          <select value={selection.time} onChange={event => setSelection({ ...selection, time: Number(event.target.value) })} style={selectStyle}>
            {times.map(time => <option key={time} value={time}>TIME {timeLabel(time)}</option>)}
          </select>
        </label>
      </div>
      <p style={{ margin: '0 0 12px', color: '#475569', fontSize: 13 }}>
        {textbookCourseName(selection.courseId)} {textbookVolumeLabel(selection.courseId, selection.volume)} · 이용 가능 TIME {timeRanges(times)}
      </p>
      <Link href={'/student/' + studentId + '/practice/textbook/start?courseId=' + encodeURIComponent(selection.courseId) + '&time=' + selection.time}
        style={{ display: 'block', textAlign: 'center', padding: '14px 18px', borderRadius: 12, background: '#047857', color: 'white', textDecoration: 'none', fontSize: 16, fontWeight: 800 }}>
        TIME {timeLabel(selection.time)} 시작하기 →
      </Link>
      {pending.length > 0 && <details style={{ marginTop: 16, color: '#64748b', fontSize: 13 }}>
        <summary style={{ cursor: 'pointer' }}>아직 준비 중인 교재</summary>
        <ul style={{ marginBottom: 0, paddingLeft: 22 }}>{pending.map(book => <li key={book}>{book}</li>)}</ul>
      </details>}
    </> : <p role="status">{coverage ? '등록된 교재 퀴즈가 없어요.' : '교재 문제 목록을 불러오는 중…'}</p>}
  </section>;
}
