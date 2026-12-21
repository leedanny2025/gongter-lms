const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const mod = { exports: {} }; cache.set(file, mod);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const req = name => name.startsWith('.') ? load(path.resolve(path.dirname(file), `${name}.ts`)) : require(name);
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(req, mod, mod.exports);
  return mod.exports;
}
const { buildDirectorReport, emptyReportOperations, parseReportInput, reportRange, reportTotals } = load('src/lib/director-report.ts');
const { reportMonthWeek, reportPeriodLabel, reportWeeksInMonth } = load('src/lib/director-report-weeks.ts');
const octoberWeeks = reportWeeksInMonth('2026-10');
assert.equal(octoberWeeks.length, 5);
assert.deepEqual(octoberWeeks[0], { month: '2026-10', number: 1, week: '2026-W40', start: '2026-09-26', end: '2026-10-02', label: '10월 1주차' });
assert.equal(reportMonthWeek('2026-W43').label, '10월 4주차');
assert.equal(reportPeriodLabel('weekly', '2026-W42'), '2026년 10월 3주차');
assert.equal(reportPeriodLabel('monthly', '2026-10'), '2026년 10월');
assert.equal(reportMonthWeek('2026-W53').month, '2027-01', 'a year-boundary week is labelled by its closing Friday');
assert.equal(reportMonthWeek('2026-W53').number, 1);
assert.equal(reportMonthWeek('2027-W01').number, 2, 'monthly numbering is independent of ISO numbering');
assert.equal(reportWeeksInMonth('2028-02').length, 4, 'leap months have only their actual learning weeks');
for (const invalid of ['2026-00', '2026-13', '2026-2', 'bad']) assert.throws(() => reportWeeksInMonth(invalid));
assert.throws(() => reportMonthWeek('2025-W53'), 'nonexistent ISO weeks are rejected');
assert.throws(() => reportMonthWeek('2026-W00'));
const seenWeeks = new Set();
let previousEnd;
for (let year = 2025; year <= 2030; year++) for (let month = 1; month <= 12; month++) {
  const key = `${year}-${String(month).padStart(2, '0')}`;
  const weeks = reportWeeksInMonth(key);
  assert(weeks.length === 4 || weeks.length === 5);
  weeks.forEach((entry, index) => {
    assert.equal(entry.number, index + 1);
    assert.equal(entry.end.slice(0, 7), key);
    assert.equal(seenWeeks.has(entry.week), false, 'a boundary week cannot appear in two report months');
    seenWeeks.add(entry.week);
    assert.deepEqual(reportMonthWeek(entry.week), entry);
    assert.equal((Date.parse(entry.end) - Date.parse(entry.start)) / 86400000, 6);
    if (previousEnd) assert.equal((Date.parse(entry.end) - Date.parse(previousEnd)) / 86400000, 7, 'there are no missing or duplicated learning periods');
    previousEnd = entry.end;
  });
}
const input = { type: 'weekly', period: '2026-W42', group: '', author: '검증용 교사', summary: '수업 기록', nextPlan: '다음 계획' };
const now = new Date('2026-10-17T10:00:00+09:00');
const data = { students: [
  { id: 's1', name: '테스트 가', classGroup: 'A', joinedAt: '2026-10-01', scheduleDays: ['mon', 'wed', 'fri'] },
  { id: 's2', name: '테스트 나', classGroup: 'B', joinedAt: '2026-10-20', scheduleDays: ['mon'] },
], attendanceRecords: [
  { studentId: 's1', date: '2026-10-12', status: 'present' },
  { studentId: 's1', date: '2026-10-13', status: 'present', isMakeup: true, checkInTime: '15:00' },
  { studentId: 's1', date: '2026-10-16', status: 'late' },
], makeupRequests: [
  { studentId: 's1', makeupDate: '2026-10-13', status: 'approved', completionStatus: 'completed', hourKey: '2026-10-14#1', completedHours: 1 },
  { studentId: 's1', makeupDate: '2026-10-15', status: 'approved', completionStatus: 'completed', makeupMethod: 'assignment' },
], dayHomeworks: [
  { studentId: 's1', expectedSubmitDate: '2026-10-14', status: 'approved' },
  { studentId: 's1', expectedSubmitDate: '2026-10-15', status: 'submitted' },
  { studentId: 's1', expectedSubmitDate: '2026-10-15', status: 'no_hw' },
  { studentId: 's1', expectedSubmitDate: '2026-10-19', status: 'approved' },
], testRecords: [
  { studentId: 's1', date: '2026-10-12', status: 'confirmed', score: 0, maxScore: 20 },
  { studentId: 's1', date: '2026-10-14', status: 'confirmed', score: 10, maxScore: 20 },
  { studentId: 's1', date: '2026-10-14', status: 'pending', score: 20, maxScore: 20 },
  { studentId: 's1', date: '2026-10-14', status: 'confirmed', score: 20, maxScore: 20, kind: 'course-progress' },
  { studentId: 's1', date: '2026-10-14', status: 'confirmed', score: 80, maxScore: 100, kind: 'quiz-practice' },
  { studentId: 's1', date: '2026-10-19', status: 'confirmed', score: 20, maxScore: 20 },
], attitudeRecords: [], reports: [] };
assert.equal(reportRange('weekly', '2026-W42').start, '2026-10-10');
assert.equal(reportRange('weekly', '2026-W42').end, '2026-10-16');
assert.equal(reportRange('monthly', '2028-02').end, '2028-02-29');
assert.throws(() => parseReportInput({ ...input, author: '' }));
assert.throws(() => parseReportInput({ ...input, period: '2026-W99' }));
assert.equal(parseReportInput(input).operations, undefined, 'existing reports remain valid without an operations page payload');
const operations = { ...emptyReportOperations(), previousStudents: 15, newConsultations: 0, events: '  독서 발표회  ', consultations: '학습 상담 진행', payments: '10/15 | 간식 | 15,000원' };
const withOperations = parseReportInput({ ...input, operations });
assert.equal(withOperations.operations.newConsultations, 0, 'zero is different from an unreported count');
assert.equal(withOperations.operations.newRegistrations, null);
assert.equal(withOperations.operations.events, '독서 발표회');
assert.throws(() => parseReportInput({ ...input, operations: [] }));
for (const invalid of [-1, 1.5, 10000, '3', Infinity]) assert.throws(() => parseReportInput({ ...input, operations: { newConsultations: invalid } }));
assert.throws(() => parseReportInput({ ...input, operations: { promotion: '가'.repeat(301) } }));
const operationsReport = buildDirectorReport({ ...data, students: data.students.map(student => ({ ...student, grade: '초3', level: 'GK3' })) }, withOperations, 'operations-test', now);
assert.equal(operationsReport.students[0].grade, '초3');
assert.equal(operationsReport.students[0].level, 'GK3');
withOperations.operations.events = '수정된 내용';
assert.equal(operationsReport.operations.events, '독서 발표회', 'operating notes are detached from later edits');
assert.throws(() => buildDirectorReport(data, { ...input, period: '2026-W44' }, 'test', now));
const report = buildDirectorReport(data, input, 'test', now);
assert.equal(report.students.length, 1, 'exclude students who had not joined by the period end');
assert.deepEqual(report.students[0], { id: 's1', name: '테스트 가', group: 'A', attended: 2, scheduled: 3, absent: 1, makeup: 1, makeupRemaining: 1, homeworkDone: 1, homeworkTotal: 2, testCount: 2, testAverage: 25, quizCount: 1, quizAverage: 80, testReviewCount: 0, quizReviewCount: 0 });
assert.equal(reportTotals(report).makeupRemaining, 1);

const invalidScores = [
  { score: 1234, maxScore: 11 }, { score: -1, maxScore: 20 },
  { score: 5, maxScore: 0 }, { score: null, maxScore: 20 },
  { score: '10', maxScore: 20 }, { score: NaN, maxScore: 20 },
  { score: 5, maxScore: Infinity }, { score: 101, maxScore: 100, kind: 'quiz-practice' },
].map(values => ({ studentId: 's1', date: '2026-10-14', status: 'confirmed', ...values }));
const checked = buildDirectorReport({ ...data, testRecords: [...data.testRecords, ...invalidScores] }, input, 'invalid-score-test', now);
assert.equal(checked.students[0].testAverage, 25, 'invalid scores must not distort the valid-score average');
assert.equal(checked.students[0].testCount, 2, 'a legitimate zero score remains in the average');
assert.equal(checked.students[0].testReviewCount, 7, 'invalid confirmed records remain visible as review counts');
assert.equal(checked.students[0].quizAverage, 80);
assert.equal(checked.students[0].quizReviewCount, 1);
assert.equal(invalidScores[0].score, 1234, 'source scores are never changed by reporting');

data.attendanceRecords[0].status = 'absent';
assert.equal(report.students[0].attended, 2, 'submitted content is detached from source mutations');
const monthly = buildDirectorReport(data, { ...input, type: 'monthly', period: '2026-10' }, 'test', now);
assert.equal(monthly.through, '2026-10-17');
assert.equal(monthly.students[0].testCount, 2, 'future records excluded from a current-month report');
assert.throws(() => buildDirectorReport(data, { ...input, group: 'missing' }, 'test', now));

process.env.PRACTICE_SIGNING_SECRET = 'test-only-director-report-secret-32-characters';
const { previewProof, verifyPreview, encryptReport, decryptReport } = load('src/lib/director-report-server.ts');
report.id = `r-${Date.now()}-00000000-0000-0000-0000-000000000000`;
report.generatedAt = new Date().toISOString();
const proof = previewProof(report);
assert.equal(verifyPreview(report, proof), true);
assert.equal(verifyPreview({ ...report, summary: 'changed' }, proof), false);
const operationsProof = previewProof({ ...report, operations });
assert.equal(verifyPreview({ ...report, operations: { ...operations, previousStudents: 99 } }, operationsProof), false, 'operating figures are covered by the signed preview');
assert.equal(verifyPreview({ ...report, submittedAt: new Date().toISOString() }, proof), false);
const stale = { ...report, generatedAt: '2020-01-01T00:00:00Z' };
assert.equal(verifyPreview(stale, previewProof(stale)), false);
const encrypted = encryptReport(report);
assert.equal(JSON.stringify(encrypted).includes('테스트 가'), false);
assert.deepEqual(decryptReport(report.id, encrypted), report);
assert.throws(() => decryptReport(`${report.id}different`, encrypted));
console.log('Director reports: periods, enrollment, makeup, homework, scored results, snapshots, validation and encrypted storage passed');
