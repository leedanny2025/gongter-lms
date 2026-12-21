'use client';

import { useState } from 'react';
import type { DayHomework } from '@/lib/types';
import { koreanDateStr } from '@/lib/utils';
import { homeworkReceivedDate, homeworkSubmissionLabel } from '@/lib/homework-dates';
import styles from './homework-due-board.module.css';

export default function HomeworkDueBoard({ homeworks, onOpen, onEdit, onAgree, onComplete, onApprove }: {
  homeworks: DayHomework[];
  onOpen: (homework: DayHomework) => void;
  onEdit: (homework: DayHomework) => void;
  onAgree: (homework: DayHomework) => void;
  onComplete: (homework: DayHomework) => void;
  onApprove: (homework: DayHomework) => void;
}) {
  const [date, setDate] = useState('');
  const today = koreanDateStr();
  const horizon = new Date(`${today}T12:00:00`);
  horizon.setDate(horizon.getDate() + 21);
  const endDate = koreanDateStr(horizon);
  const due = homeworks.filter(homework => homework.expectedSubmitDate && homework.status !== 'no_hw' &&
    (date ? homework.expectedSubmitDate === date : homework.expectedSubmitDate >= today && homework.expectedSubmitDate <= endDate))
    .sort((a, b) => (a.expectedSubmitDate || '').localeCompare(b.expectedSubmitDate || '') ||
      Number(['confirmed', 'approved'].includes(a.status)) - Number(['confirmed', 'approved'].includes(b.status)) ||
      a.studentName.localeCompare(b.studentName, 'ko'));
  const submitted = due.filter(homework => ['submitted', 'confirmed', 'approved'].includes(homework.status)).length;
  const confirmed = due.filter(homework => ['confirmed', 'approved'].includes(homework.status)).length;

  return <section className={styles.board} aria-label="제출 예정일별 숙제 확인">
    <div className={styles.heading}>
      <div><span className={styles.eyebrow}>DUE DATE CHECK</span><h2>제출 예정 숙제</h2><p>{date ? `${date}에 제출할 숙제` : '오늘부터 3주 안에 제출할 숙제'}를 확인하세요.</p></div>
      <div className={styles.datePicker}><label>날짜로 찾기<input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>{date && <button type="button" onClick={() => setDate('')}>전체 보기</button>}</div>
    </div>
    <div className={styles.summary}><span>예정 <strong>{due.length}건</strong></span><span>제출 <strong>{submitted}건</strong></span><span>완료 확인 <strong>{confirmed}건</strong></span></div>
    {due.length === 0 ? <p className={styles.empty}>{date ? '이 날짜에 제출 예정인 숙제가 없습니다.' : '앞으로 3주 안에 제출 예정인 숙제가 없습니다.'}</p> : <div className={styles.list}>{due.map(homework => {
      const submission = homeworkSubmissionLabel(homework);
      const completeDate = homework.completedAt ? koreanDateStr(new Date(homework.completedAt)) : null;
      return <article key={homework.id} className={styles.row}>
        <div className={styles.rowMain}><button type="button" className={styles.name} onClick={() => onOpen(homework)}>{homework.studentName}</button><span className={styles.status} data-submitted={submission === '제출함' || submission === '늦게 제출'}>{submission}</span><span className={styles.stage}>{homework.status === 'pending' ? '승낙 대기' : homework.status === 'agreed' ? '진행 중' : homework.status === 'submitted' ? '선생님 확인 대기' : ['confirmed', 'approved'].includes(homework.status) ? '완료' : '미완료'}</span></div>
        <div className={styles.dates}><span>받은 날 <b>{homeworkReceivedDate(homework)}</b></span><span>제출 예정 <b>{homework.expectedSubmitDate}</b></span><span>완료 <b>{completeDate || '아직'}</b></span></div>
        <div className={styles.actions}>
          {homework.status === 'pending' && <button type="button" className={styles.primary} onClick={() => onAgree(homework)}>숙제 승낙</button>}
          {homework.status === 'agreed' && <button type="button" className={styles.primary} onClick={() => onComplete(homework)}>완료 등록</button>}
          {homework.status === 'submitted' && <button type="button" className={styles.primary} onClick={() => onApprove(homework)}>제출 승인</button>}
          <button type="button" onClick={() => onEdit(homework)}>날짜·내용·상태 수정</button>
        </div>
      </article>;
    })}</div>}
  </section>;
}
