import VocabSentencePlayer from '@/components/student/VocabSentencePlayer';
import { vocabLessons, vocabTitle } from '@/lib/vocab-sentences/lessons';

export const dynamicParams = false;
export const generateStaticParams = () => [{ part: '1' }, { part: '2' }];

export default async function PartPage({ params }: { params: Promise<{ part: string }> }) {
  const part = (await params).part === '2' ? 2 : 1;
  return <VocabSentencePlayer key={part} lessons={vocabLessons(part)} title={`${vocabTitle} · ${part}부`} backUrl="/"
    nextUrl={part === 1 ? '/part/2' : undefined} />;
}
