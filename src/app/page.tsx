import Link from 'next/link';
import PracticeMascot from '@/components/student/PracticeMascot';
import { vocabLessons, vocabTitle } from '@/lib/vocab-sentences/lessons';

export default function HomePage() {
  return <main style={{ maxWidth: 480, margin: '0 auto', padding: '40px 20px', textAlign: 'center', color: '#3c3c3c' }}>
    <div style={{ display: 'grid', justifyItems: 'center' }}><PracticeMascot size={130} mood="happy" /></div>
    <p style={{ margin: '16px 0 0', color: '#b45309', fontSize: 14, fontWeight: 800 }}>샘플 · {vocabTitle}</p>
    <h1 style={{ margin: '6px 0 10px', fontSize: 26, fontWeight: 800 }}>문장으로 배우는 어휘 학습</h1>
    <p style={{ margin: '0 0 24px', color: '#5f6b76', lineHeight: 1.6 }}>대화 속에서 단어를 만나고, 자연스러운 문장을 직접 만들어요.</p>
    <div style={{ display: 'grid', gap: 12 }}>
      {([1, 2] as const).map(part => <Link key={part} href={`/part/${part}`} style={{ display: 'flex', justifyContent: 'space-between', padding: '17px 20px', borderRadius: 16, border: '2px solid #ffc800', background: '#fff7dc', color: '#7a4d00', textDecoration: 'none', fontSize: 18, fontWeight: 800 }}>
        {part}부 · {vocabLessons(part).map(lesson => lesson.word).join(', ')}<span aria-hidden>→</span></Link>)}
    </div>
    <p style={{ marginTop: 22, color: '#64748b', fontSize: 13 }}>로그인이 필요 없고, 기록은 저장되지 않아요.</p>
  </main>;
}
