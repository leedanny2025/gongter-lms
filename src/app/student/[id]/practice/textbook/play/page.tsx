import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import TextbookQuizPlayer from '@/components/student/TextbookQuizPlayer';
import { STUDENT_SESSION_COOKIE, verifyTicket } from '@/lib/practice-bridge/auth';

export default async function TextbookPlayPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ticket?: string }>;
}) {
  const { id } = await params;
  const { ticket } = await searchParams;
  const session = verifyTicket((await cookies()).get(STUDENT_SESSION_COOKIE)?.value, 'student-session');
  const launch = verifyTicket(ticket, 'practice-launch');
  if (!session || !launch || session.studentId !== id || launch.studentId !== id) redirect('/student');
  return <TextbookQuizPlayer studentId={id} ticket={ticket!} />;
}
