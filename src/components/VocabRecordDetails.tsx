import type { VocabRecord } from '@/lib/vocab-sentences/record';

const row = { padding: '10px 0', borderTop: '1px solid #e2e8f0', fontSize: 13, lineHeight: 1.6 };

/** 학생 화면과 선생님 화면이 함께 쓰는 기록 한 건의 내용 */
export default function VocabRecordDetails({ record }: { record: VocabRecord }) {
  const wrong = record.review.filter(item => !item.correct);
  return <>
    <ul style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'grid', gap: 6 }}>
      {record.sentences.map(item => <li key={item.id} style={{ borderRadius: 10, background: '#f3f9ee', padding: '9px 12px', fontSize: 14, lineHeight: 1.5 }}>
        <b lang="en" style={{ color: '#2f6d02', overflowWrap: 'anywhere' }}>{item.text}</b>
        <div style={{ color: '#64748b', fontSize: 12 }}>{item.word} · {item.scene}</div></li>)}
    </ul>
    <details style={{ marginTop: 10 }}>
      <summary style={{ cursor: 'pointer', color: '#4f46e5', fontWeight: 700, fontSize: 13 }}>처음에 틀린 문제 {wrong.length}개 보기</summary>
      {wrong.length ? wrong.map(item => <div key={item.id} style={{ ...row, marginTop: 8 }}>
        <strong>{item.prompt}</strong><div>고른 답: {item.selected}</div><div>정답: {item.expected}</div>
      </div>) : <p style={{ color: '#15803d', fontSize: 13 }}>모두 바로 맞혔어요!</p>}
    </details>
  </>;
}
