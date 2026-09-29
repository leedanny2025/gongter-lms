'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useStore } from '@/lib/store';
import { getWeekKey, koreanDateStr } from '@/lib/utils';
import { isCourseProgressRecord, parseScore, validProgress, volumeForTime } from '@/lib/course-progress-record';
import type { CourseProgressRecord } from '@/lib/course-progress-record';
import styles from './progress.module.css';

export default function StudentProgressPage() {
  const id = useParams().id as string;
  const { state, dispatch } = useStore();
  const student = state.students.find(item => item.id === id);
  const [courseId, setCourseId] = useState(student?.level?.toUpperCase() || 'GK003');
  const [time, setTime] = useState('3');
  const [computerScore, setComputerScore] = useState('');
  const [paperScore, setPaperScore] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const records = state.testRecords.filter(isCourseProgressRecord).filter(record => record.studentId === id).sort((a, b) => (b.submittedAt || b.date).localeCompare(a.submittedAt || a.date));
  const approved = records.find(record => record.status === 'confirmed');

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!student) return;
    const normalizedCourse = courseId.trim().toUpperCase();
    const nextTime = Number(time);
    const computer = parseScore(computerScore);
    const paper = parseScore(paperScore);
    if (!validProgress(normalizedCourse, nextTime) || computer === undefined || paper === undefined) {
      setError('단계(GK003 형식), TIME 01–35, 시험 점수 0–100을 확인해 주세요.'); return;
    }
    const record: CourseProgressRecord = {
      id: `progress-${crypto.randomUUID()}`,
      kind: 'course-progress',
      studentId: student.id,
      studentName: student.name,
      courseId: normalizedCourse,
      time: nextTime,
      volume: volumeForTime(nextTime),
      computerScore: computer,
      paperScore: paper,
      subject: '컴퓨터 진도 · 단계별 시험',
      score: null,
      maxScore: 100,
      submittedByStudent: true,
      status: 'pending',
      week: getWeekKey(),
      date: koreanDateStr(),
      submittedAt: new Date().toISOString(),
    };
    dispatch({ type: 'ADD_TEST', payload: record });
    setError('');
    setNotice('제출했어요! 선생님이 확인한 뒤 최종 진도에 반영됩니다.');
  }

  if (!student) return <div className={styles.panel}>학생 정보를 찾을 수 없습니다.</div>;
  return <div className={styles.page}>
    <section className={styles.panel}>
      <span className={styles.eyebrow}>MY COMPUTER PROGRESS</span>
      <h1>나의 진도 · 시험 점수</h1>
      <p>{student.name} 학생, 지금 공부하는 단계와 TIME을 적어 주세요. 시험 점수는 나중에 따로 적어도 됩니다.</p>
      <div className={styles.current}><span>선생님 확인 완료</span><strong>{approved ? `${approved.courseId} · TIME ${String(approved.time).padStart(2, '0')}` : '아직 없어요'}</strong><small>{approved ? `Vol ${approved.volume || volumeForTime(approved.time)} · 컴퓨터 ${approved.computerScore ?? '—'}점 · 종이 ${approved.paperScore ?? '—'}점` : '제출 후 선생님이 승인하면 여기에 표시돼요.'}</small></div>
    </section>
    <form className={styles.panel} onSubmit={submit}>
      <h2>새 기록 제출</h2>
      <div className={styles.fields}>
        <label>컴퓨터 단계<input value={courseId} onChange={event => setCourseId(event.target.value.toUpperCase())} placeholder="GK003" maxLength={5} required /></label>
        <label>현재 TIME<input type="number" inputMode="numeric" min="1" max="35" value={time} onChange={event => setTime(event.target.value)} required /></label>
        <label>컴퓨터 프로그램 단계별 시험 점수 <small>선택 · 100점 만점</small><input type="number" inputMode="numeric" min="0" max="100" value={computerScore} onChange={event => setComputerScore(event.target.value)} placeholder="시험을 안 봤으면 비워 두세요" /></label>
        <label>종이 시험 점수 <small>선택 · 100점 만점</small><input type="number" inputMode="numeric" min="0" max="100" value={paperScore} onChange={event => setPaperScore(event.target.value)} placeholder="시험을 안 봤으면 비워 두세요" /></label>
      </div>
      <p className={styles.hint}>TIME 01–12 = Vol 1 · 13–24 = Vol 2 · 25–35 = Vol 3</p>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {notice && <p role="status" className={styles.notice}>{notice}</p>}
      <button type="submit">선생님께 제출하기</button>
    </form>
    <section className={styles.panel}><h2>제출 내역</h2>{records.length === 0 ? <p>아직 제출한 기록이 없어요.</p> : <div className={styles.records}>{records.map(record => <div key={record.id}><span className={record.status === 'confirmed' ? styles.approved : styles.pending}>{record.status === 'confirmed' ? '확정' : '승인 대기'}</span><strong>{record.courseId} · TIME {String(record.time).padStart(2, '0')}</strong><small>{record.date} · Vol {record.volume || volumeForTime(record.time)} · 컴퓨터 {record.computerScore ?? '—'}점 / 종이 {record.paperScore ?? '—'}점</small>{record.reviewNote && <small>선생님 메모: {record.reviewNote}</small>}</div>)}</div>}</section>
  </div>;
}
