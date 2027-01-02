'use client';

import { useEffect, useState, type MouseEvent } from 'react';
import { Check, Flame, Play, Star, Trophy } from 'lucide-react';
import { useStore } from '@/lib/store';
import { koreanDateStr } from '@/lib/utils';
import { lessonKey, practiceProgress, repeatCount } from '@/lib/practice-bridge/game-progress';
import { quizLevels } from '@/lib/practice-bridge/stars';
import { textbookCourseName, textbookVolumeLabel } from '@/lib/practice-bridge/textbook-labels';
import { repeatPartner, repeatQuestionCount } from '@/lib/practice-bridge/repeat-courses';
import { textbookQuestionCount } from '@/lib/practice-bridge/textbook-stages';
import { playEffect, SOUND_KEY } from './practice-audio';
import PracticeMascot from './PracticeMascot';
import styles from './practice-path.module.css';

type Coverage = Record<string, number[]>;

const plannedVolumes: Record<string, number> = {
  PK001: 3, PK002: 3, GK001: 3, GK002: 3, GK003: 3, GR101: 3, GR102: 3, GR104: 3,
  BASIC1: 3, BASIC2: 3, BASIC3: 3, INTERMEDIATE1: 3, INTERMEDIATE2: 3, INTERMEDIATE3: 3, INTERMEDIATE4: 3,
  ADVANCED1: 3, ADVANCED2: 3, ADVANCED3: 3, ADVANCED4: 3,
};
const zigzag = [0, 44, 66, 44, 0, -44, -66, -44];
const volumeOf = (time: number) => Math.ceil(time / 12);
const timeLabel = (time: number) => String(time).padStart(2, '0');

function timeRanges(times: number[]) {
  const ranges: [number, number][] = [];
  for (const time of times) {
    const last = ranges.at(-1);
    if (last && time === last[1] + 1) last[1] = time;
    else ranges.push([time, time]);
  }
  return ranges.map(([first, last]) => first === last ? timeLabel(first) : timeLabel(first) + '–' + timeLabel(last)).join(', ');
}

function pendingBooks(coverage: Coverage) {
  return Object.entries(plannedVolumes).flatMap(([course, count]) => {
    const available = coverage[course] || [];
    return Array.from({ length: count }, (_, index) => {
      const start = 12 * index + 1;
      const missing = Array.from({ length: 12 }, (_, offset) => start + offset).filter(time => !available.includes(time));
      if (!missing.length) return '';
      const book = textbookCourseName(course) + ' ' + textbookVolumeLabel(course, index + 1);
      return missing.length === 12 ? book : book + ' · TIME ' + timeRanges(missing);
    }).filter(Boolean);
  });
}

/** The practice version shows the same lessons without marking them as passed; its results are listed separately. */
export default function PracticePath({ studentId, practiceOnly = false }: { studentId: string; practiceOnly?: boolean }) {
  const { state } = useStore();
  const [coverage, setCoverage] = useState<Coverage | null>(null);
  const [error, setError] = useState('');
  // Null means "follow the student's own progress"; records can arrive after the coverage does.
  const [picked, setPicked] = useState<{ courseId: string; volume?: number; time?: number } | null>(null);

  // The address being opened: the server needs a moment to prepare the quiz, so the tapped level says so.
  const [starting, setStarting] = useState('');

  useEffect(() => {
    // Coming back with the browser's back button can restore this page exactly as it was left.
    const reset = () => setStarting('');
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch('/api/textbook-practice-status', { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error(response.status === 401 ? '학생으로 다시 로그인해 주세요.' : '교재 문제 목록을 불러오지 못했어요.');
        const { coverage: available } = await response.json() as { coverage: Coverage };
        if (!controller.signal.aborted) setCoverage(available);
      } catch (cause) {
        if (!controller.signal.aborted) setError((cause as Error).message);
      }
    })();
    return () => controller.abort();
  }, []);

  function start(event: MouseEvent<HTMLAnchorElement>, href: string) {
    // Opening in a new tab leaves this page as it is.
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    if (starting) { event.preventDefault(); return; }
    setStarting(href);
    navigator.vibrate?.(30);
    if (localStorage.getItem(SOUND_KEY) !== 'off') playEffect('start');
  }

  if (error || !coverage) return <section className={styles.message} role="status">{error || '학습 길을 준비하는 중…'}</section>;
  const courses = Object.keys(coverage).filter(course => coverage[course].length).sort();
  if (!courses.length) return <section className={styles.message} role="status">등록된 교재 퀴즈가 없어요.</section>;

  const progress = practiceProgress(state.testRecords, studentId, koreanDateStr());
  const bookCourse = state.testRecords
    .filter(record => record.studentId === studentId && record.kind === 'course-progress' && record.status === 'confirmed' && record.bookCourseId)
    .sort((a, b) => (b.confirmedAt || b.date).localeCompare(a.confirmedAt || a.date))[0]?.bookCourseId;
  const latestCourse = courses.find(course => textbookCourseName(course) === progress.latest?.courseName);
  const courseId = picked?.courseId ?? latestCourse ?? courses.find(course => course === bookCourse) ?? courses[0];
  const courseName = textbookCourseName(courseId);
  const allTimes = coverage[courseId];
  const bestOf = (time: number) => practiceOnly ? undefined : progress.best.get(lessonKey(courseName, time));
  const volumes = [...new Set(allTimes.map(volumeOf))];
  // Continue after the lesson played last, then fall back to anything still unplayed.
  const lastTime = !practiceOnly && courseId === latestCourse ? progress.latest!.time : 0;
  const upcoming = allTimes.find(time => time > lastTime && bestOf(time) === undefined)
    ?? allTimes.find(time => bestOf(time) === undefined) ?? allTimes[0];
  const volume = picked?.volume ?? volumeOf(upcoming);
  const times = allTimes.filter(time => volumeOf(time) === volume);
  const current = volumeOf(upcoming) === volume ? upcoming : times.find(time => bestOf(time) === undefined) ?? times[0];
  const selected = picked?.time ?? current;
  const cleared = times.filter(time => bestOf(time) !== undefined).length;
  const pending = pendingBooks(coverage);

  return <section className={styles.path} aria-label={practiceOnly ? '연습 버전' : '교재 학습 길'}>
    {!practiceOnly && <><div className={styles.stats}>
      <div><Flame size={26} fill="#ff9600" color="#ff9600" aria-hidden /><strong>{progress.streak}</strong><span>일 연속</span></div>
      <div><Star size={26} fill="#ffc800" color="#e5a800" aria-hidden /><strong>{progress.stars.toLocaleString()}</strong><span>모은 별</span></div>
    </div>
    <ol className={styles.week} aria-label="이번 주 학습">
      {progress.week.map(day => <li key={day.date} data-done={day.done} data-today={day.today}>
        <span>{day.label}</span><i>{day.done && <Check size={16} strokeWidth={4} aria-label="학습 완료" />}</i>
      </li>)}
    </ol></>}

    <div className={styles.pickers}>
      <label>교재 과정
        <select value={courseId} onChange={event => setPicked({ courseId: event.target.value })}>
          {courses.map(course => <option key={course} value={course}>{textbookCourseName(course)}</option>)}
        </select>
      </label>
      <label>교재 권
        <select value={volume} onChange={event => setPicked({ courseId, volume: Number(event.target.value) })}>
          {volumes.map(item => <option key={item} value={item}>{textbookVolumeLabel(courseId, item)}</option>)}
        </select>
      </label>
    </div>

    <header className={styles.unit}>
      <div><small>{practiceOnly ? '연습 버전' : '교재 학습 길'}</small><h1>{courseName} {textbookVolumeLabel(courseId, volume)}</h1></div>
      {!practiceOnly && <strong>{cleared} / {times.length}</strong>}
    </header>

    <ol className={styles.nodes}>
      {times.map((time, index) => {
        const best = bestOf(time);
        const done = best !== undefined;
        const status = done ? 'done' : time === current ? 'current' : 'open';
        return <li key={time}>
          <div className={styles.node} style={{ transform: `translateX(${zigzag[index % zigzag.length]}px)` }}>
            {status === 'current' && <span className={styles.flag}>시작!</span>}
            <button type="button" data-status={status} aria-expanded={selected === time}
              aria-label={`TIME ${timeLabel(time)}${done ? ` 통과, 별 ${best.stars}개` : ''}`}
              onClick={() => setPicked({ courseId, volume, time })}>
              {done ? <Check size={34} strokeWidth={4} aria-hidden /> : status === 'current'
                ? <Play size={32} fill="currentColor" aria-hidden /> : <b>{time}</b>}
            </button>
            <span className={styles.stars} aria-hidden="true">{done && <><Star size={17} color="#e5a800" fill="#ffc800" />{best.stars}</>}</span>
            {index % 8 === 2 && <span className={styles.mascotLeft}><PracticeMascot size={88} /></span>}
            {index % 8 === 6 && <span className={styles.mascotRight}><PracticeMascot size={88} mood="cheer" /></span>}
          </div>
          {selected === time && <div className={styles.card}>
            <strong>TIME {timeLabel(time)}</strong>
            <p>{textbookQuestionCount}문제 · 어려울수록 별을 더 많이 받아요</p>
            {/* The start route creates a lesson, so it must not be prefetched by next/link. */}
            {quizLevels.map(level => {
              const href = `/student/${studentId}/practice/textbook/start?courseId=${encodeURIComponent(courseId)}&time=${time}&level=${level.id}${practiceOnly ? '&mode=practice' : ''}`;
              return <a key={level.id} href={href} data-state={starting === href ? 'starting' : starting ? 'waiting' : undefined}
                aria-disabled={starting ? true : undefined} onClick={event => start(event, href)}>
              <span>{level.icon} {level.name}</span>
              {starting === href ? <small role="status"><i className={styles.spinner} aria-hidden />준비 중…</small> : <small>{best?.grades[level.id] ? `통과! 별 ${best.grades[level.id]! * level.times}개` : `별 최대 ${3 * level.times}개`}</small>}</a>;
            })}
            {(() => {
              const count = repeatCount(state.testRecords, studentId, courseName, time);
              const href = `/student/${studentId}/practice/textbook/start?courseId=${encodeURIComponent(courseId)}&time=${time}&repeat=${count}${practiceOnly ? '&mode=practice' : ''}`;
              const partner = repeatPartner(courseId);
              return <div className={styles.repeat}>
                <p>{partner ? `비슷한 수준의 ${textbookCourseName(partner)}도 함께 나와요` : '이 교재의 단어와 문장만 여러 번 연습해요'}</p>
                <a href={href} data-state={starting === href ? 'starting' : starting ? 'waiting' : undefined}
                  aria-disabled={starting ? true : undefined} onClick={event => start(event, href)}>
                  <span>🔁 반복 연습</span>
                  {starting === href ? <small role="status"><i className={styles.spinner} aria-hidden />준비 중…</small> : <small>{count ? `${count}번 했어요` : `${repeatQuestionCount}문제`}</small>}</a>
              </div>;
            })()}
          </div>}
        </li>;
      })}
      {!practiceOnly && <li className={styles.trophy} data-done={cleared === times.length}><Trophy size={52} aria-hidden />
        <span>{cleared === times.length ? '이 권을 모두 완료했어요!' : `완주까지 ${times.length - cleared}개 남았어요`}</span></li>}
    </ol>

    {pending.length > 0 && <details className={styles.pending}><summary>아직 준비 중인 교재</summary>
      <ul>{pending.map(book => <li key={book}>{book}</li>)}</ul></details>}
  </section>;
}
