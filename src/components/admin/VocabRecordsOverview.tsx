'use client';

import { useEffect, useState } from 'react';
import VocabRecordDetails from '@/components/VocabRecordDetails';
import { commonMistakes, type VocabRecord } from '@/lib/vocab-sentences/record';

const PAGE = 20;

export default function VocabRecordsOverview({ studentId }: { studentId: string }) {
  const [records, setRecords] = useState<VocabRecord[] | null>(null);
  const [error, setError] = useState('');
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch('/api/vocab-records', { cache: 'no-store', signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setRecords(data.records);
      } catch (cause) {
        if (!controller.signal.aborted) setError((cause as Error).message || '기록을 불러오지 못했어요.');
      }
    })();
    return () => controller.abort();
  }, []);
  const shown = (records || []).filter(record => !studentId || record.studentId === studentId);
  const mistakes = commonMistakes(shown);
  return <section style={{ background: 'white', border: '1px solid #e2e8f0', borderRadius: 16, padding: 18 }}>
    <h2 style={{ margin: 0, fontSize: 18 }}>어휘 학습 기록 <span style={{ color: '#4f46e5', fontSize: 14 }}>{records ? `${shown.length}회` : ''}</span></h2>
    <p style={{ margin: '6px 0 0', color: '#64748b', fontSize: 13 }}>학생이 직접 쓴 문장은 자동으로 채점하지 않습니다. 별과 달러에는 반영되지 않습니다.</p>
    {!records ? <p role="status" style={{ color: '#64748b', fontSize: 14 }}>{error || '기록을 불러오는 중…'}</p> : shown.length === 0 ? <p style={{ color: '#64748b', fontSize: 14 }}>아직 완료된 어휘 학습이 없습니다.</p> : <>
      {mistakes.length > 0 && <div style={{ marginTop: 14, borderRadius: 12, background: '#fff7ed', padding: '12px 14px', fontSize: 13, lineHeight: 1.6 }}>
        <strong>자주 틀린 문제</strong>
        <ol style={{ margin: '6px 0 0', paddingLeft: 20, listStyle: 'decimal' }}>{mistakes.map(item => <li key={item.id}>
          {item.prompt} → <b lang="en">{item.expected}</b> <span style={{ color: '#9a3412' }}>({item.tries}번 중 {item.wrong}번 틀림)</span></li>)}</ol>
      </div>}
      {shown.slice(0, limit).map(record => <article key={record.id} style={{ padding: '16px 0', borderBottom: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div><strong style={{ fontSize: 15 }}>{record.studentName}</strong>
            <div style={{ marginTop: 4, color: '#64748b', fontSize: 12 }}>{record.title} {record.part}부 ({record.words.join(', ')}) · {record.date} · {Math.max(1, Math.round(record.durationSeconds / 60))}분</div></div>
          <strong style={{ fontSize: 15, color: '#4f46e5', whiteSpace: 'nowrap' }}>바로 정답 {record.correctCount}/{record.total}</strong>
        </div>
        <VocabRecordDetails record={record} />
      </article>)}
      {shown.length > limit && <button type="button" onClick={() => setLimit(limit + PAGE)} style={{ marginTop: 14, width: '100%', minHeight: 44, border: '1px solid #cbd5e1', borderRadius: 10, background: 'white', fontWeight: 700, cursor: 'pointer' }}>더 보기</button>}
    </>}
  </section>;
}
