const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../src/lib/course-progress.ts'), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const moduleBox = { exports: {} };
new Function('require', 'module', 'exports', code)(require, moduleBox, moduleBox.exports);
const { parseProgressWorkbook, makeMonthlyPlan, expectedTimeOn, matchSnapshotRow, getCalendarWeeks, exactProgressStudent, suggestProgressStudents, resolveImportRows } = moduleBox.exports;
const scheduleSource = fs.readFileSync(path.join(__dirname, '../src/lib/schedule-days.ts'), 'utf8');
const scheduleCode = ts.transpileModule(scheduleSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const scheduleModule = { exports: {} };
new Function('require', 'module', 'exports', scheduleCode)(require, scheduleModule, scheduleModule.exports);
const { cleanScheduleDays, numberedScheduleDays, resolveScheduleDays } = scheduleModule.exports;

const XLSX = require('xlsx');
const workbook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([
  { 원생ID: 'demo-1', 원생명: '홍길동', 현재레벨: 'GK003', 현재타임: 'TIME 02', 출석: '3' },
  { 원생ID: 'demo-2', 원생명: '김하늘', 현재레벨: 'GK003', 현재타임: 'TIME 36', 출석: '3' },
]), '진도');
const sample = XLSX.write(workbook, { type: 'buffer', bookType: 'xls' });
const parsed = parseProgressWorkbook(sample);
assert(parsed.rows.some(row => row.courseId === 'GK003' && row.time === 2));
assert(parsed.warnings.some(warning => warning.includes('TIME 36')));
assert(parsed.rows.every(row => row.studentId && row.courseId && Number.isInteger(row.time)));

const plan = makeMonthlyPlan('2026-09-02', 11, [1, 3, 5]);
assert.deepEqual(plan.slice(0, 4).map(day => `${day.kind}:${day.time}`), ['lesson:11', 'lesson:12', 'test:12', 'lesson:13']);
const end = makeMonthlyPlan('2026-09-02', 34, [1, 3, 5]);
assert.deepEqual(end.slice(0, 3).map(day => `${day.kind}:${day.time}`), ['lesson:34', 'lesson:35', 'test:35']);
const snapshot = { date: '2026-09-02', filename: 'test.xls', rows: [{ studentId: 'demo', name: 'Demo', courseId: 'GK003', time: 11, attendance: '', source: '' }] };
assert.equal(expectedTimeOn(snapshot, 'demo', [1, 3, 5], '2026-09-07'), 12);
assert.equal(expectedTimeOn(snapshot, 'demo', [1, 3, 5], '2026-10-01'), null);
const weeks = getCalendarWeeks('2026-09');
assert.equal(weeks.length, 5);
assert.deepEqual(weeks[0], { start: '2026-08-31', end: '2026-09-06', label: '1주' });
assert.equal(weeks.at(-1).end, '2026-10-04');
const differentIds = { date: '2026-09-02', filename: 'test.xls', rows: [{ ...snapshot.rows[0], studentId: 'excel-01', name: '홍 길 동' }] };
assert.equal(matchSnapshotRow({ id: 'lms-01', name: '홍길동' }, [{ id: 'lms-01', name: '홍길동' }], differentIds)?.studentId, 'excel-01');
assert.equal(matchSnapshotRow({ id: 'lms-01', name: '홍길동' }, [{ id: 'lms-01', name: '홍길동' }, { id: 'lms-02', name: '홍길동' }], differentIds), null);
const roster = [{ id: 'lms-01', name: '홍길동' }, { id: 'lms-02', name: '김하늘' }];
const importRows = [
  { ...snapshot.rows[0], studentId: 'excel-01', name: '홍길동' },
  { ...snapshot.rows[0], studentId: 'excel-02', name: '김하늘 (Sky)' },
];
assert.equal(exactProgressStudent(importRows[0], roster)?.id, 'lms-01');
assert.equal(exactProgressStudent(importRows[1], roster), null);
assert.equal(suggestProgressStudents(importRows[1].name, roster)[0].id, 'lms-02');
assert.deepEqual(resolveImportRows(importRows, roster, {}).pendingRows.map(row => row.studentId), ['excel-02']);
const confirmed = resolveImportRows(importRows, roster, { 'excel-02': { kind: 'match', studentId: 'lms-02' } });
assert.equal(confirmed.matchedRows.length, 2);
assert.equal(confirmed.matchedRows[1].studentId, 'lms-02');
assert.equal(confirmed.matchedRows[1].sourceStudentId, 'excel-02');
assert.equal(resolveImportRows(importRows, roster, { 'excel-02': { kind: 'match', studentId: 'lms-01' } }).pendingRows.length, 1);
assert.equal(resolveImportRows(importRows, roster, { 'excel-02': { kind: 'skip' } }).skippedRows.length, 1);
assert.deepEqual(cleanScheduleDays(['fri', 'mon', 'mon', 'bad', 5]), ['mon', 'fri']);
assert.deepEqual(numberedScheduleDays(['wed', 'mon']), [1, 3]);
assert.deepEqual(resolveScheduleDays(undefined, [1, 2, 4, 5], [1, 3, 5]), { days: [1, 2, 4, 5], source: 'lms' });
assert.deepEqual(resolveScheduleDays([2, 4], [1, 3, 5], [1, 3, 5]), { days: [2, 4], source: 'local' });
assert.deepEqual(resolveScheduleDays(undefined, [], [1, 3, 5]), { days: [1, 3, 5], source: 'fallback' });
console.log('course progress: sample XLS, volume test days, monthly comparison passed');
