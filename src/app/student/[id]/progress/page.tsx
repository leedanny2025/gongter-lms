'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useStore } from '@/lib/store';
import { getWeekKey, koreanDateStr } from '@/lib/utils';
import { isCourseProgressRecord, parseScore, validProgress, volumeForTime } from '@/lib/course-progress-record';
import type { CourseProgressRecord } from '@/lib/course-progress-record';
import styles from './progress.module.css';

const courses = ['GK001', 'GK002', 'GK003', 'GK004', 'GR101', 'GR102', 'GR103', 'GR201'];
const paddedTime = (time: number) => String(time).padStart(2, '0');

export default function StudentProgressPage() {
  const id = useParams().id as string;
  const { state, dispatch } = useStore();
  const student = state.students.find(item => item.id === id);
  const initialCourse = student?.level?.toUpperCase() || 'GK003';
  const [courseId, setCourseId] = useState('');
  const [time, setTime] = useState('');
  const [bookCourseId, setBookCourseId] = useState('');
  const [bookTime, setBookTime] = useState('');
  const [computerScore, setComputerScore] = useState('');
  const [paperScore, setPaperScore] = useState('');
  const [unitAssessmentScore, setUnitAssessmentScore] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const records = state.testRecords.filter(isCourseProgressRecord).filter(record => record.studentId === id)
    .sort((a, b) => (b.submittedAt || b.date).localeCompare(a.submittedAt || a.date));
  const approved = records.find(record => record.status === 'confirmed');
  const approvedBook = records.find(record => record.status === 'confirmed' && record.bookTime != null);
  const courseOptions = [...new Set([...courses, initialCourse, courseId, bookCourseId].filter(Boolean))];

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!student) return;
    const normalizedCourse = (courseId || initialCourse).trim().toUpperCase();
    const normalizedBookCourse = (bookCourseId || initialCourse).trim().toUpperCase();
    const nextTime = Number(time);
    const nextBookTime = bookTime ? Number(bookTime) : null;
    const computer = parseScore(computerScore);
    const paper = parseScore(paperScore);
    const unitAssessment = parseScore(unitAssessmentScore);
    if (!validProgress(normalizedCourse, nextTime) || (nextBookTime !== null && !validProgress(normalizedBookCourse, nextBookTime)) ||
        computer === undefined || paper === undefined || unitAssessment === undefined) {
      setError('컴퓨터·책 TIME은 1~35, 시험 점수는 0~100으로 적어 주세요.'); return;
    }
    const record: CourseProgressRecord = {
      id: `progress-${crypto.randomUUID()}`,
      kind: 'course-progress',
      studentId: student.id,
      studentName: student.name,
      courseId: normalizedCourse,
      time: nextTime,
      volume: volumeForTime(nextTime),
      bookCourseId: nextBookTime === null ? null : normalizedBookCourse,
      bookTime: nextBookTime,
      computerScore: computer,
      paperScore: paper,
      unitAssessmentScore: unitAssessment,
      subject: '컴퓨터·책 진도 · 시험 점수',
      score: null,
      maxScore: 100,
      submittedByStudent: true,
      status: 'pending',
      week: getWeekKey(),
      date: koreanDateStr(),
      submittedAt: new Date().toISOString(),
    };
    dispatch({ type: 'ADD_TEST', payload: record });
    setTime(''); setBookTime(''); setComputerScore(''); setPaperScore(''); setUnitAssessmentScore('');
    setError('');
    setNotice('잘했어요! 선생님께 보냈어요. 확인되면 여기에 표시돼요.');
  }

  if (!student) return <div className={styles.panel}>학생 정보를 찾을 수 없습니다.</div>;
  return <main className={styles.page}>
    <section className={styles.hero}>
      <span className={styles.eyebrow}>나의 공부 기록</span>
      <h1>{student.name} 학생, 어디까지 했나요?</h1>
      <p>컴퓨터 TIME을 적고, 책도 했다면 함께 적어 주세요.</p>
      <div className={styles.currentGrid}>
        <div><span>💻 확인된 컴퓨터 진도</span><strong>{approved ? `${approved.courseId} · TIME ${paddedTime(approved.time)}` : '아직 없어요'}</strong></div>
        <div><span>📖 확인된 책 진도</span><strong>{approvedBook ? `${approvedBook.bookCourseId || approvedBook.courseId} · TIME ${paddedTime(approvedBook.bookTime!)}` : '아직 없어요'}</strong></div>
      </div>
    </section>

    <form className={styles.panel} onSubmit={submit}>
      <div className={styles.formIntro}><h2>오늘의 진도 적기</h2><p>단계를 고르고, 끝낸 TIME을 적어요.</p></div>
      <section className={styles.step}>
        <div className={styles.stepTitle}><span className={styles.stepNumber}>1</span><div><h3>💻 컴퓨터 진도</h3><p>컴퓨터에서 어디까지 했나요?</p></div></div>
        <div className={styles.fieldGrid}>
          <label>컴퓨터 단계<select value={courseId || initialCourse} onChange={event => setCourseId(event.target.value)}>{courseOptions.map(course => <option key={course} value={course}>{course}</option>)}</select></label>
          <label>끝낸 TIME<input type="number" inputMode="numeric" min="1" max="35" value={time} onChange={event => setTime(event.target.value)} placeholder="예: 5" required /></label>
        </div>
        {time && Number(time) >= 1 && Number(time) <= 35 && <div className={styles.volumeHint}>지금은 Vol {volumeForTime(Number(time))}이에요</div>}
      </section>

      <section className={styles.step}>
        <div className={styles.stepTitle}><span className={styles.stepNumber}>2</span><div><h3>📖 책 진도</h3><p>책에서 어디까지 했나요? 안 했다면 건너뛰세요.</p></div></div>
        <div className={styles.fieldGrid}>
          <label>책 단계<select value={bookCourseId || initialCourse} onChange={event => setBookCourseId(event.target.value)}>{courseOptions.map(course => <option key={course} value={course}>{course}</option>)}</select></label>
          <label>끝낸 TIME<input type="number" inputMode="numeric" min="1" max="35" value={bookTime} onChange={event => setBookTime(event.target.value)} placeholder="예: 5" /></label>
        </div>
        {bookTime && Number(bookTime) >= 1 && Number(bookTime) <= 35 && <div className={styles.volumeHint}>지금은 Vol {volumeForTime(Number(bookTime))}이에요</div>}
      </section>

      <section className={styles.step} id="unit-assessment">
        <div className={styles.stepTitle}><span className={styles.stepNumber}>3</span><div><h3>📝 시험 점수</h3><p>시험을 봤다면 점수도 적어요. 안 봤다면 건너뛰세요.</p></div></div>
        <div className={styles.scoreGrid}>
          <label>컴퓨터 시험<input type="number" inputMode="numeric" min="0" max="100" value={computerScore} onChange={event => setComputerScore(event.target.value)} placeholder="점수" /></label>
          <label>종이 시험<input type="number" inputMode="numeric" min="0" max="100" value={paperScore} onChange={event => setPaperScore(event.target.value)} placeholder="점수" /></label>
          <label>단원 평가<input type="number" inputMode="numeric" min="0" max="100" value={unitAssessmentScore} onChange={event => setUnitAssessmentScore(event.target.value)} placeholder="점수" /></label>
        </div>
        <small className={styles.scoreHint}>모두 100점 만점이에요.</small>
      </section>

      {error && <p role="alert" className={styles.error}>{error}</p>}
      {notice && <p role="status" className={styles.notice}>{notice}</p>}
      <button className={styles.submitButton} type="submit">선생님께 보내기 →</button>
    </form>

    <section className={styles.panel}>
      <h2 className={styles.historyTitle}>내가 보낸 기록</h2>
      {records.length === 0 ? <p className={styles.empty}>아직 보낸 기록이 없어요.</p> : <div className={styles.records}>{records.map(record => <article key={record.id}>
        <div className={styles.recordTop}><strong>{record.date}</strong><span className={record.status === 'confirmed' ? styles.approved : styles.pending}>{record.status === 'confirmed' ? '선생님 확인 완료' : '선생님 확인 중'}</span></div>
        <div className={styles.recordProgress}><span>💻 {record.courseId} · TIME {paddedTime(record.time)}</span>{record.bookTime != null && <span>📖 {record.bookCourseId || record.courseId} · TIME {paddedTime(record.bookTime)}</span>}</div>
        {(record.computerScore != null || record.paperScore != null || record.unitAssessmentScore != null) && <small>시험 · 컴퓨터 {record.computerScore ?? '—'} / 종이 {record.paperScore ?? '—'} / 단원 평가 {record.unitAssessmentScore ?? '—'}점</small>}
        {record.reviewNote && <small>선생님 메모: {record.reviewNote}</small>}
      </article>)}</div>}
    </section>
  </main>;
}
