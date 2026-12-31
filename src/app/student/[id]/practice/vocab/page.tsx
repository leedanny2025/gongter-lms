import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import VocabSentencePlayer from '@/components/student/VocabSentencePlayer';
import { STUDENT_SESSION_COOKIE, verifyTicket } from '@/lib/practice-bridge/auth';
import { vocabLessons, vocabTitle } from '@/lib/vocab-sentences/lessons';

export default async function VocabSentencePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ part?: string }>;
}) {
  const { id } = await params;
  // 다 풀고 나서 저장하지 못하는 일이 없도록 시작할 때 로그인을 확인한다.
  const session = verifyTicket((await cookies()).get(STUDENT_SESSION_COOKIE)?.value, 'student-session');
  if (session?.studentId !== id) redirect('/student');
  const part = (await searchParams).part === '2' ? 2 : 1;
  const url = `/student/${id}/practice`;
  return <VocabSentencePlayer key={part} studentId={id} part={part} lessons={vocabLessons(part)} title={`${vocabTitle} · ${part}부`} backUrl={url}
    nextUrl={part === 1 ? `${url}/vocab?part=2` : undefined} />;
}
