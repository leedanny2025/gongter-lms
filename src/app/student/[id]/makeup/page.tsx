'use client';

import { useParams } from 'next/navigation';
import WeekSelector from '@/components/WeekSelector';
import MakeupHourPlanner from '@/components/MakeupHourPlanner';
import { useStore } from '@/lib/store';
import { useSelectedWeek } from '@/lib/use-selected-week';
import { dashboardAttendance } from '@/lib/dashboard-attendance';
import { makeupCompletedMinutes, makeupDurationMinutes, makeupRequestDescription } from '@/lib/makeup-hours';
import { getLearningWeekRange, koreanDateStr } from '@/lib/utils';
import type { MakeupRequest } from '@/lib/types';
import { learningWeekLabel } from '@/lib/director-report-weeks';
import styles from './student-makeup.module.css';

const statusLabel: Record<MakeupRequest['status'], string> = { pending: '승인 대기', approved: '승인됨', rejected: '거절됨' };

export default function MakeupPage() {
  const { id } = useParams<{ id: string }>();
  const { state } = useStore();
  const [week, setWeek] = useSelectedWeek();
  const student = state.students.find(item => item.id === id);
  const range = getLearningWeekRange(week);
  if (!student) return <div className={styles.page}>학생 정보를 찾을 수 없습니다.</div>;

  const attendance = dashboardAttendance(range.start, range.end, student.scheduleDays,
    state.attendanceRecords.filter(record => record.studentId === id), koreanDateStr(), student.joinedAt);
  const requests = state.makeupRequests.filter(request => request.studentId === id)
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  const grouped = new Map<string, MakeupRequest[]>();
  requests.forEach(request => {
    const key = request.groupId || request.id;
    grouped.set(key, [...(grouped.get(key) || []), request]);
  });

  return <div className={styles.page}>
    <WeekSelector week={week} onChange={setWeek} />
    <section className={styles.card}>
      <h1>보충 계획</h1>
      <p className={styles.intro}>{range.label} · 지난 수업일의 결석 1일당 2시간으로 계산해요.</p>
      <div className={styles.attendance}>
        {attendance.slots.map(slot => <div key={slot.date} className={styles.attendanceDay}>
          <strong>{slot.date.slice(5)} ({slot.day})</strong>
          <span className={slot.status === 'absent' ? styles.absent : slot.status === 'present' || slot.status === 'late' ? styles.present : styles.future}>
            {slot.excludedReason || (slot.status === 'absent' ? '결석' : slot.status === 'present' ? '출석' : slot.status === 'late' ? '지각' : '예정')}
          </span>
        </div>)}
      </div>
      {attendance.slots.length === 0 && <p className={styles.empty}>등록된 수업 요일이 없습니다. 선생님께 문의해 주세요.</p>}
    </section>
    <section className={styles.card}>
      <h2>시간별 보충 등록</h2>
      <p className={styles.intro}>필요한 시간을 누른 뒤 보충 수업 날짜·시간을 정하거나 과제로 대체할 수 있어요. 선생님이 등록한 일정도 여기에서 확인할 수 있어요.</p>
      <MakeupHourPlanner studentId={id} start={range.start} end={range.end} actor="student" />
    </section>
    <section className={styles.card}>
      <h2>등록 내역</h2>
      {grouped.size === 0 ? <p className={styles.empty}>아직 등록된 보충 계획이 없어요.</p> :
        <div className={styles.history}>{[...grouped.values()].map(group => {
          const first = group[0];
          const complete = group.every(request => request.status === 'approved' && makeupCompletedMinutes(request) >= makeupDurationMinutes(request));
          const cancelled = group.every(request => request.completionStatus === 'cancelled');
          const durationHours = group.reduce((sum, request) => sum + (request.durationHours ?? 1), 0);
          return <div key={first.groupId || first.id} className={styles.historyRow}>
            <div><strong>{makeupRequestDescription({ ...first, durationHours })}</strong><small>{learningWeekLabel(first.week)}{first.reason ? ` · ${first.reason}` : ''}</small></div>
            <span>{cancelled ? '취소' : complete ? '완료' : group.some(request => request.completionStatus === 'cancelled') ? '일부 취소' : group.some(request => request.status === 'pending') ? '승인 대기' : statusLabel[first.status]}</span>
          </div>;
        })}</div>}
    </section>
  </div>;
}
