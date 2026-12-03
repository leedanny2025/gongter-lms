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

const { mondayOf, shiftWeek, formatWeekRange, weekClassDays } = loadTs(path.join(__dirname, '../src/lib/weekly-schedule.ts'));
const { weekGridColumns } = loadTs(path.join(__dirname, '../src/lib/monthly-progress-grid.ts'));

assert.equal(mondayOf('2026-12-03'), '2026-11-30');
assert.equal(shiftWeek('2026-11-30', 1), '2026-12-07');
assert.equal(formatWeekRange('2026-11-30'), '2026년 11월 30일 – 12월 6일');

const rows = [
  {
    id: 'student-001', name: '김철수', group: '초급반', weekdays: [1, 3, 5], timeline: [], planCourseId: 'GK003',
    actuals: [{ date: '2026-12-02', courseId: 'GK003', time: 3 }], absenceDates: ['2026-12-04'],
    exams: [{ volume: 1, end: 12, status: 'scheduled', date: '2026-12-04', classDaysUntilExam: 1 }],
    progressLabel: '컴퓨터 TIME 3 · 교재 GK003 TIME 12',
  },
  {
    id: 'student-002', name: '이영희', group: '초급반', weekdays: [2, 4], timeline: [], planCourseId: null,
    actuals: [], absenceDates: [], exams: [], progressLabel: '컴퓨터 기록 없음 · 교재 기록 없음',
  },
];
const days = weekClassDays('2026-11-30', '2026-12-03', rows, {});
assert.deepEqual(days.map(day => day.date), ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
const wednesday = days.find(day => day.date === '2026-12-02');
assert.equal(wednesday.students[0].note, 'GK003 · TIME 3');
assert.equal(wednesday.students[0].progressLabel, '컴퓨터 TIME 3 · 교재 GK003 TIME 12');
assert.equal(wednesday.today, false);
const friday = days.find(day => day.date === '2026-12-04');
assert.equal(friday.students[0].state, 'absence');
assert.deepEqual(friday.students[0].exams, ['Vol 1 시험']);
assert.equal(days.find(day => day.date === '2026-12-03').today, true);

const holidayWeek = weekClassDays('2026-12-21', '2026-12-03', [rows[0]], {});
const closedWeek = weekClassDays('2026-12-28', '2026-12-03', [rows[0]], { '2026-12-28': { kind: 'closed' } });
const christmas = holidayWeek.find(day => day.date === '2026-12-25');
const closed = closedWeek.find(day => day.date === '2026-12-28');
assert.equal(christmas.cancelled, true);
assert.equal(christmas.holidayName, '성탄절');
assert.equal(closed.cancelled, true);
assert.equal(closed.students[0].state, 'holiday');

const weekTable = weekGridColumns('2026-11-30', [1, 3, 5], { '2026-12-02': { kind: 'closed' } }, [], [], '2026-12-03');
assert.deepEqual(weekTable.columns.map(column => column.date), ['2026-11-30', '2026-12-02', '2026-12-04']);
assert.equal(weekTable.columns[1].cancelled, true);
assert.equal(weekTable.referenceDate, '2026-11-30');

console.log('weekly schedule: class days, absence, holiday, week table passed');
