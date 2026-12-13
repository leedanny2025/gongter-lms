'use client';

import { useEffect, useState } from 'react';
import { textbookCourseName } from '@/lib/practice-bridge/textbook-labels';
import { textbookStages, textbookQuestionCount } from '@/lib/practice-bridge/textbook-stages';
import { DEFAULT_TEXTBOOK_DIFFICULTIES, type TextbookDifficulty } from '@/lib/practice-bridge/textbook-settings';

type Summary = { coverage: Record<string, number[]>; settings: Record<string, TextbookDifficulty[]>; lessonCount: number; questionCount: number };
const stageNames = textbookStages.map(stage => stage.name);
const defaultLevels = DEFAULT_TEXTBOOK_DIFFICULTIES;
const levelNames: Record<TextbookDifficulty, string> = { easy: '쉬움', standard: '보통', challenge: '도전' };

export default function TextbookPracticeOverview() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [courseId, setCourseId] = useState('');
  const [draft, setDraft] = useState<TextbookDifficulty[]>(defaultLevels);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch('/api/admin/textbook-practice-status', { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error('교재 문제 현황을 불러오지 못했어요.');
        const data = await response.json() as Summary;
        if (controller.signal.aborted) return;
        const first = Object.keys(data.coverage).sort()[0] || '';
        setSummary(data); setCourseId(first); setDraft([...(data.settings[first] || defaultLevels)]);
      } catch (cause) { if (!controller.signal.aborted) setError((cause as Error).message); }
    })();
    return () => controller.abort();
  }, []);

  async function save() {
    if (!courseId || saving) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/admin/textbook-practice-status', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ courseId, difficulties: draft }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '난이도를 저장하지 못했어요.');
      setSummary(current => current ? { ...current, settings: { ...current.settings, [courseId]: [...draft] } } : current);
      setNotice(`${courseId}의 여섯 단계 난이도를 저장했어요. 다음 퀴즈부터 적용됩니다.`);
    } catch (cause) { setError((cause as Error).message); }
    finally { setSaving(false); }
  }

  return <section style={{ background: 'white', border: '1px solid #d1fae5', borderRadius: 16, padding: 18 }}>
    <h2 style={{ margin: '0 0 8px', fontSize: 19 }}>공터 교재 문제은행</h2>
    <p style={{ margin: '0 0 12px', color: '#475569', fontSize: 13 }}>등록된 교재 TIME마다 {textbookQuestionCount}문항을 제공합니다. 관리자가 과정별 여섯 단계 난이도를 정하면 해당 과정의 모든 TIME에 적용됩니다.</p>
    {summary ? <>
      <strong style={{ color: '#047857' }}>{summary.questionCount.toLocaleString()}문항 · 교재 TIME {summary.lessonCount}개</strong>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
        {Object.entries(summary.coverage).map(([course, times]) => <span key={course} style={{ padding: '7px 10px', borderRadius: 8, background: '#ecfdf5', fontSize: 13 }}>
          <strong>{textbookCourseName(course)}</strong> · {times.length}개 TIME · {times.length * textbookQuestionCount}문항
        </span>)}
      </div>
      <div style={{ marginTop: 20, borderTop: '1px solid #e2e8f0', paddingTop: 18 }}>
        <h3 style={{ margin: '0 0 10px', fontSize: 17 }}>관리자 난이도 설정</h3>
        <label style={{ display: 'grid', gap: 6, maxWidth: 220, fontSize: 13, fontWeight: 700 }}>교재 과정
          <select value={courseId} onChange={event => { const next = event.target.value; setCourseId(next); setDraft([...(summary.settings[next] || defaultLevels)]); setNotice(''); }}
            style={{ minHeight: 40, borderRadius: 9, border: '1px solid #cbd5e1', padding: 8 }}>
            {Object.keys(summary.coverage).sort().map(course => <option key={course} value={course}>{textbookCourseName(course)}</option>)}
          </select>
        </label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 14 }}>
          {stageNames.map((name, index) => <label key={name} style={{ display: 'grid', gap: 6, minWidth: 155, fontSize: 13, fontWeight: 700 }}>{name}
            <select value={draft[index]} onChange={event => setDraft(current => current.map((level, i) => i === index ? event.target.value as TextbookDifficulty : level))}
              style={{ minHeight: 40, borderRadius: 9, border: '1px solid #cbd5e1', padding: 8 }}>
              {(Object.keys(levelNames) as TextbookDifficulty[]).map(level => <option key={level} value={level}>{levelNames[level]}</option>)}
            </select>
          </label>)}
        </div>
        <button type="button" disabled={saving} onClick={save} style={{ marginTop: 16, border: 0, borderRadius: 10, background: '#047857', color: 'white', padding: '11px 18px', fontWeight: 800, cursor: 'pointer' }}>
          {saving ? '저장 중…' : '난이도 저장'}
        </button>
        {notice && <p role="status" style={{ color: '#047857', fontSize: 13 }}>{notice}</p>}
      </div>
    </> : <p role="status">{error || '교재 문제 현황을 불러오는 중…'}</p>}
    {error && summary && <p role="alert" style={{ color: '#b91c1c', fontSize: 13 }}>{error}</p>}
  </section>;
}
