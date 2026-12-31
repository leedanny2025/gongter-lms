import VocabSentencePlayer from '@/components/student/VocabSentencePlayer';
import { basic1Time1 } from '@/lib/vocab-sentences/basic1-time1';

export default async function VocabSentencePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ part?: string }>;
}) {
  const { id } = await params;
  const part = (await searchParams).part === '2' ? 2 : 1;
  const lessons = part === 1 ? basic1Time1.slice(0, 2) : basic1Time1.slice(2);
  const url = `/student/${id}/practice`;
  return <VocabSentencePlayer key={part} lessons={lessons} title={`Basic 1 · TIME 01 · ${part}부`} backUrl={url}
    nextUrl={part === 1 ? `${url}/vocab?part=2` : undefined} />;
}
