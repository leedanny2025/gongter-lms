import { emptyReportOperations, operationCountFields, reportTotals, type DirectorReport, type ReportStudent } from '@/lib/director-report';
import { koreanDateStr } from '@/lib/utils';
import { reportPeriodLabel } from '@/lib/director-report-weeks';
import { formatMakeupDuration } from '@/lib/makeup-hours';
import styles from './reports.module.css';

const dateTime = (value: string) => new Date(value).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false });

function ReportHeading({ report, title }: { report: DirectorReport; title: string }) {
  return <header className={styles.reportHeader}>
    <div><span className={styles.eyebrow}>공터 영어 학원 · 원장님 보고</span><h2>{reportPeriodLabel(report.type, report.period)} {title}</h2><p>{report.start} ~ {report.end} · {report.group || '전체 반'} · {report.students.length}명</p></div>
    <div className={styles.reportMeta}>
      <span className={report.submittedAt ? styles.submitted : styles.draft}>{report.submittedAt ? '제출 완료' : '제출 전 미리보기'}</span>
      <p>작성자: {report.author}</p><small>작성일 {koreanDateStr(new Date(report.generatedAt))}</small>
    </div>
  </header>;
}

function StudentComposition({ students }: { students: ReportStudent[] }) {
  const breakdown = (key: 'grade' | 'level') => Object.entries(students.reduce<Record<string, number>>((counts, student) => {
    const label = student[key]?.trim() || '미등록';
    counts[label] = (counts[label] || 0) + 1;
    return counts;
  }, {})).sort(([a], [b]) => a.localeCompare(b, 'ko', { numeric: true })).map(([label, count]) => `${label} ${count}명`).join(' · ');
  return <section className={styles.composition}>
    <h3>학생 현황 <span>총 {students.length}명 · 선택한 기간과 반 기준</span></h3>
    <dl><div><dt>학년</dt><dd>{breakdown('grade')}</dd></div><div><dt>레벨</dt><dd>{breakdown('level')}</dd></div></dl>
    <p>{students.map(student => <span key={student.id}>{student.name}</span>)}</p>
  </section>;
}

function OperationsSheet({ report }: { report: DirectorReport }) {
  const operations = report.operations || emptyReportOperations();
  const notes = [
    ['수업 특이사항', report.summary], ['행사 · 활동', operations.events],
    ['문제점 · 조치사항', operations.issues], ['다음 계획 · 요청사항', report.nextPlan],
    ['결재 내역', operations.payments], ['학부모 상담\n학생 지도', operations.consultations],
    ['상담 참고사항', operations.consultationNotes], ['홍보 활동', operations.promotion],
  ];
  return <section data-report-sheet className={`${styles.sheet} ${styles.operationsSheet}`} aria-label="1장 업무 보고서">
    <ReportHeading report={report} title="업무 보고서" />
    <section className={styles.operationOverview}>
      <h3>운영 현황</h3>
      <div className={styles.operationStats}>
        {operationCountFields.map(field => <div key={field.key}><span>{field.label}</span><strong>{operations[field.key] ?? '—'}<small>{operations[field.key] === null ? '' : '명'}</small></strong></div>)}
        <div className={styles.totalStudents}><span>총 인원</span><strong>{report.students.length}<small>명</small></strong></div>
      </div>
      <p className={styles.operationHint}>운영 수치는 작성자가 입력한 내용이며, 총 인원·학생 현황은 등록된 학생 기록으로 집계했습니다. —는 미입력입니다.</p>
    </section>
    <StudentComposition students={report.students} />
    <h3 className={styles.sectionTitle}>업무 내용</h3>
    <dl className={styles.operationNotes}>{notes.map(([label, content]) => <div key={label}><dt>{label}</dt><dd>{content || '기재된 내용이 없습니다.'}</dd></div>)}</dl>
    <footer><span>공터 영어 학원 · 운영 보고</span><span>1 / 2</span></footer>
  </section>;
}

function Totals({ report }: { report: DirectorReport }) {
  const totals = reportTotals(report);
  return <div className={styles.totals}>
    <div><span>정규 출석</span><strong>{totals.attended}<small> / {totals.scheduled}일</small></strong><p>학생별 출석 일수 합계</p></div>
    <div><span>숙제 완료</span><strong>{totals.homeworkDone}<small> / {totals.homeworkTotal}건</small></strong><p>교사 확인 완료 기준</p></div>
    <div><span>보충 수업 참석</span><strong>{totals.makeup}<small>회</small></strong><p>남은 보충 {formatMakeupDuration(totals.makeupRemaining)}</p></div>
    <div><span>연습 퀴즈</span><strong>{totals.quizCount}<small>회</small></strong><p>기간 내 완료한 풀이</p></div>
  </div>;
}

function ScoreCell({ average, count, reviewCount, unit = '회' }: { average: number | null; count: number; reviewCount?: number; unit?: string }) {
  return <td>{average === null ? '—' : `${average}%`}<small>{count}{unit}{reviewCount ? <span className={styles.scoreWarning}> · 확인 {reviewCount}건</span> : null}</small></td>;
}

function LearningSheet({ report }: { report: DirectorReport }) {
  return <section data-report-sheet className={`${styles.sheet} ${styles.learningSheet}`} aria-label="2장 학생별 학습 현황">
    <ReportHeading report={report} title="학습 현황" />
    <Totals report={report} />
    <div className={styles.learningTitle}><h3>학생별 학습 현황</h3><span>출석·보충·숙제·시험·퀴즈</span></div>
    <div className={styles.tableWrap}><table><caption className={styles.srOnly}>학생별 학습 현황</caption>
      <thead><tr><th>학생 / 반</th><th>정규 출석</th><th>결석</th><th>보충 참석</th><th>남은 보충</th><th>숙제 완료</th><th>시험 평균</th><th>퀴즈 평균</th></tr></thead>
      <tbody>{report.students.map(student => <tr key={student.id}>
        <th scope="row">{student.name}<small>{student.group}</small></th>
        <td>{student.attended}/{student.scheduled}일</td><td>{student.absent}일</td>
        <td className={styles.blue}>{student.makeup}회</td><td className={student.makeupRemaining ? styles.orange : ''}>{formatMakeupDuration(student.makeupRemaining)}</td>
        <td>{student.homeworkDone}/{student.homeworkTotal}건</td>
        <ScoreCell average={student.testAverage} count={student.testCount} reviewCount={student.testReviewCount} unit="개 점수" />
        <ScoreCell average={student.quizAverage} count={student.quizCount} reviewCount={student.quizReviewCount} />
      </tr>)}</tbody>
    </table></div>
    <p className={styles.criteria}>집계: {report.start} ~ {report.through} · {dateTime(report.generatedAt)}의 기록 기준<br />출석: 지각 포함, 공휴일·등록 전 제외, 지난 수업일의 미기록은 결석. 숙제: 제출 예정일(없으면 받은 날) 기준. 시험: 승인된 일반 시험과 단계별 시험 점수(컴퓨터·종이·단원 평가)를 집계. 퀴즈: 승인된 유효 점수만 집계. 점수 누락·범위 오류는 확인 건수로 표시하고 평균에서 제외. 남은 보충: 기간 내 결석에서 발생한 시간의 현재 잔여분.</p>
    <footer><span>{report.submittedAt ? `제출 ${dateTime(report.submittedAt)}` : '제출 전 미리보기'}</span><span>2 / 2</span></footer>
  </section>;
}

export function ReportDocument({ report }: { report: DirectorReport }) {
  return <><OperationsSheet report={report} /><LearningSheet report={report} /></>;
}
