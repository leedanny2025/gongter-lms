/* eslint-disable @typescript-eslint/no-require-imports */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const cache = new Map();
function loadTs(filename) {
  const resolved = path.resolve(filename);
  if (cache.has(resolved)) return cache.get(resolved).exports;
  const source = fs.readFileSync(resolved, 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const loaded = new Module(resolved);
  loaded.filename = resolved;
  loaded.paths = Module._nodeModulePaths(path.dirname(resolved));
  cache.set(resolved, loaded);
  loaded._compile(code, resolved);
  return loaded.exports;
}
const original = Module.prototype.require;
Module.prototype.require = function patched(id) {
  if (id.startsWith('.')) {
    const base = path.resolve(path.dirname(this.filename), id);
    if (fs.existsSync(`${base}.ts`)) return loadTs(`${base}.ts`);
  }
  return original.apply(this, arguments);
};

const { estimateVolumeExams, examsForStudent, isStudyDay, progressPosition } = loadTs(path.join(__dirname, '../src/lib/exam-schedule.ts'));
const { studentProgressText } = loadTs(path.join(__dirname, '../src/lib/course-progress-record.ts'));
const weekdays = [1, 3, 5];

const december = estimateVolumeExams({ today: '2026-12-23', currentTime: 11, weekdays });
assert.equal(december.find(item => item.volume === 1).date, '2026-12-30');
assert.equal(isStudyDay('2026-12-25', weekdays, {}, new Set()), false);
assert.equal(isStudyDay('2026-12-28', weekdays, {}, new Set()), true);

const withAbsence = estimateVolumeExams({ today: '2026-12-23', currentTime: 11, weekdays, absenceDates: ['2026-12-28'] });
assert.equal(withAbsence.find(item => item.volume === 1).date, '2027-01-04');
assert.equal(isStudyDay('2027-01-01', weekdays, {}, new Set()), false);

const monthEnd = estimateVolumeExams({ today: '2026-12-30', currentTime: 12, weekdays });
assert.equal(monthEnd.find(item => item.volume === 1).date, '2027-01-04');
assert.equal(monthEnd.find(item => item.volume === 1).status, 'scheduled');

const past = estimateVolumeExams({ today: '2026-12-03', currentTime: 13, weekdays });
assert.equal(past.find(item => item.volume === 1).status, 'past');
assert.equal(past.find(item => item.volume === 1).date, null);
assert.equal(past.find(item => item.volume === 2).status, 'scheduled');
assert.ok(past.find(item => item.volume === 3).date > past.find(item => item.volume === 2).date);

const academyClosed = estimateVolumeExams({
  today: '2026-12-02', currentTime: 12, weekdays, holidayDecisions: { '2026-12-04': { kind: 'closed' } },
});
assert.equal(academyClosed.find(item => item.volume === 1).date, '2026-12-07');
assert.equal(isStudyDay('2026-12-04', weekdays, { '2026-12-04': { kind: 'closed' } }, new Set()), false);

const lunar = estimateVolumeExams({ today: '2026-02-13', currentTime: 12, weekdays });
assert.notEqual(lunar.find(item => item.volume === 1).date, '2026-02-16');
assert.equal(isStudyDay('2026-02-16', weekdays, {}, new Set()), false);
assert.equal(isStudyDay('2026-09-25', weekdays, {}, new Set()), false);

const kimCheolsu = {
  today: '2026-12-03', currentTime: 3, weekdays,
  absenceDates: ['2026-12-09'], holidayDecisions: { '2026-12-28': { kind: 'closed' } },
};
const bothSkips = estimateVolumeExams(kimCheolsu);
assert.deepEqual(bothSkips.map(item => item.date), ['2027-01-04', '2027-02-01', '2027-03-03']);
const absenceOnly = estimateVolumeExams({ today: '2026-12-03', currentTime: 3, weekdays, absenceDates: ['2026-12-09'] });
assert.deepEqual(absenceOnly.map(item => item.date), ['2026-12-30', '2027-01-29', '2027-02-26']);
const shared = examsForStudent({
  today: '2026-12-03', studentId: 'student-001', weekdays,
  holidayDecisions: kimCheolsu.holidayDecisions, absenceDates: kimCheolsu.absenceDates,
  records: [
    { studentId: 'student-001', status: 'confirmed', subject: '컴퓨터 진도', courseId: 'GK003', time: 3, date: '2026-12-03' },
    { studentId: 'student-001', status: 'pending', subject: '책 진도', courseId: 'GK003', time: 1, bookTime: 1, date: '2026-12-03' },
  ],
});
assert.deepEqual(shared.map(item => item.date), bothSkips.map(item => item.date));

assert.equal(progressPosition(29, 27, true), 27);
assert.equal(progressPosition(29, 31, true), 29);
assert.equal(progressPosition(29, 20, false), 29);
assert.equal(progressPosition(null, 8, true), 8);
assert.equal(estimateVolumeExams({ today: '2026-12-03', currentTime: null, weekdays })[0].status, 'unknown');

const captionRecords = [
  { studentId: 'student-001', status: 'confirmed', subject: '컴퓨터 진도', courseId: 'GK003', time: 3, date: '2026-12-02' },
  { studentId: 'student-001', status: 'confirmed', subject: '책 진도', courseId: 'GK003', time: 12, bookCourseId: 'GK003', bookTime: 12, date: '2026-12-03' },
  { studentId: 'student-002', status: 'pending', subject: '책 진도', courseId: 'GK002', time: 4, bookCourseId: 'GK002', bookTime: 4, date: '2026-12-03' },
];
assert.equal(studentProgressText(captionRecords, 'student-001').label, '컴퓨터 TIME 3 · 교재 GK003 TIME 12');
assert.equal(studentProgressText(captionRecords, 'student-002').label, '컴퓨터 기록 없음 · 교재 승인 대기');
assert.equal(studentProgressText([], 'student-003').label, '컴퓨터 기록 없음 · 교재 기록 없음');
const waitingUpdate = studentProgressText([...captionRecords, { studentId: 'student-001', status: 'pending', subject: '책 진도', courseId: 'GK003', time: 13, bookTime: 13, date: '2026-12-04' }], 'student-001');
assert.equal(waitingUpdate.label, '컴퓨터 TIME 3 · 교재 GK003 TIME 12 · 승인 대기');
assert.equal(waitingUpdate.bookTime, 12);

console.log('exam schedule: holidays, absences, month end, past volume passed');
