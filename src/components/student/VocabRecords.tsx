'use client';

import { useEffect, useState } from 'react';
import VocabRecordDetails from '@/components/VocabRecordDetails';
import type { VocabRecord } from '@/lib/vocab-sentences/record';

export default function VocabRecords({ studentId }: { studentId: string }) {
  const [records, setRecords] = useState<VocabRecord[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/vocab-records?studentId=${encodeURIComponent(studentId)}`, { cache: 'no-store', signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setRecords(data.records);
      } catch (cause) {
        if (!controller.signal.aborted) setError((cause as Error).message || '기록을 불러오지 못했어요.');
      }
    })();
    return () => controller.abort();
  }, [studentId]);
  return <section style={{ background: 'white', borderRadius: 20, padding: 22, boxShadow: '0 4px 16px #1e293b12' }}>
    <h2 style={{ margin: '0 0 14px', fontSize: 18, color: '#1e293b' }}>어휘 학습 기록 {records && <span style={{ color: '#6366f1', fontSize: 14 }}>{records.length}회</span>}</h2>
    {!records ? <p role="status" style={{ color: '#64748b', fontSize: 14 }}>{error || '기록을 불러오는 중…'}</p>
      : records.length === 0 ? <p style={{ color: '#64748b', fontSize: 14 }}>아직 완료한 어휘 학습이 없어요.</p>
        : records.map(record => <article key={record.id} style={{ padding: '16px 0', borderTop: '1px solid #e2e8f0' }}>
          <strong style={{ color: '#1e293b' }}>{record.words.join(', ')}</strong>
          <div style={{ color: '#64748b', fontSize: 12, marginTop: 5 }}>{record.date} · {record.title} {record.part}부 · {record.total}문제 중 {record.correctCount}개 바로 정답</div>
          <VocabRecordDetails record={record} />
        </article>)}
  </section>;
}
