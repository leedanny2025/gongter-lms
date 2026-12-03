import { Mic } from 'lucide-react';
import { useParams } from 'next/navigation';
import styles from './student-recording-link.module.css';

export default function StudentRecordingLink() {
  const id = useParams().id as string;
  return (
    <a href={`/student/${encodeURIComponent(id)}/pronunciation`} className={styles.link}>
      <Mic size={23} aria-hidden="true" />
      <strong>영어 읽기 발음 평가</strong>
      <span>평가 열기 →</span>
    </a>
  );
}
