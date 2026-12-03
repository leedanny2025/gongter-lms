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

const grid = loadTs(path.join(__dirname, '../src/lib/monthly-progress-grid.ts'));
const {
  monthGridColumns, sessionTone, planLine, volumeMarks, nextVolumeAssessment, bucketFor, statusWord, formatDelta, timeScale,
} = grid;

const december = monthGridColumns('2026-12', [1, 3, 5], {}, [], [], '2026-12-03');
assert.deepEqual(december.columns.map(column => column.date), [
  '2026-11-30', '2026-12-02', '2026-12-04', '2026-12-07', '2026-12-09', '2026-12-11',
  '2026-12-14', '2026-12-16', '2026-12-18', '2026-12-21', '2026-12-23', '2026-12-25',
  '2026-12-28', '2026-12-30', '2027-01-01', '2027-01-04', '2027-01-06', '2027-01-08',
]);
assert.equal(december.referenceDate, '2026-12-02');
assert.equal(december.pastLessons, 2);
assert.equal(december.remainingLessons, 14);
assert.deepEqual(december.columns.filter(column => column.cancelled).map(column => column.date), ['2026-12-25', '2027-01-01']);
assert.equal(december.columns.find(column => column.date === '2026-12-25').holidayName, '성탄절');

const classOnChristmas = monthGridColumns('2026-12', [1, 3, 5], { '2026-12-25': { kind: 'class' } }, [], [], '2026-12-03');
assert.equal(classOnChristmas.columns.find(column => column.date === '2026-12-25').cancelled, false);
assert.equal(classOnChristmas.remainingLessons, 15);

const future = monthGridColumns('2027-03', [1], {}, [], [], '2026-12-03');
assert.equal(future.referenceDate, '');
assert.equal(future.pastLessons, 0);
assert.ok(future.remainingLessons > 0);
assert.equal(future.columns.every(column => column.date > '2026-12-03'), true);

const empty = monthGridColumns('2026-12', [], {}, [], [], '2026-12-03');
assert.equal(empty.columns.length, 0);
assert.equal(empty.pastLessons, 0);
assert.equal(empty.remainingLessons, 0);
assert.equal(monthGridColumns('bad', [1], {}, [], [], '2026-12-03').columns.length, 0);

const makeup = monthGridColumns('2026-12', [1, 3, 5], {}, ['2026-12-03'], ['2026-12-03'], '2026-12-03');
assert.equal(makeup.columns.some(column => column.date === '2026-12-03' && column.makeup), true);

assert.equal(sessionTone({ cancelled: true, scheduled: true, future: false, actual: null, planned: null }), 'holiday');
assert.equal(sessionTone({ cancelled: false, scheduled: false, future: false, actual: null, planned: null }), 'off');
assert.equal(sessionTone({ cancelled: false, scheduled: true, future: true, actual: null, planned: { courseId: 'GR103', time: 30 } }), 'ghost');
assert.equal(sessionTone({ cancelled: false, scheduled: true, future: false, actual: null, planned: { courseId: 'GR103', time: 28 } }), 'empty');
assert.equal(sessionTone({ cancelled: false, scheduled: true, future: false, actual: { courseId: 'GR103', time: 30 }, planned: { courseId: 'GR103', time: 28 } }), 'h2');
assert.equal(sessionTone({ cancelled: false, scheduled: true, future: false, actual: { courseId: 'GR103', time: 29 }, planned: { courseId: 'GR103', time: 28 } }), 'h1');
assert.equal(sessionTone({ cancelled: false, scheduled: true, future: false, actual: { courseId: 'GR103', time: 28 }, planned: { courseId: 'GR103', time: 28 } }), 'h0');
assert.equal(sessionTone({ cancelled: false, scheduled: true, future: false, actual: { courseId: 'GR103', time: 27 }, planned: { courseId: 'GR103', time: 28 } }), 'hn');
assert.equal(sessionTone({ cancelled: false, scheduled: true, future: false, actual: { courseId: 'GK001', time: 28 }, planned: { courseId: 'GR103', time: 28 } }), 'hn');
assert.equal(sessionTone({ cancelled: false, scheduled: true, future: false, actual: { courseId: 'GR103', time: 28 }, planned: null }), 'h0');

const columns = december.columns;
const timeline = [
  { date: '2026-12-02', kind: 'lesson', time: 12, volume: 1 },
  { date: '2026-12-04', kind: 'lesson', time: 13, volume: 2 },
];
const line = planLine(columns, timeline, [1, 3, 5]);
assert.equal(line[columns.findIndex(column => column.date === '2026-12-02')], 12);
assert.equal(line[columns.findIndex(column => column.date === '2026-12-04')], 13);
assert.equal(line[columns.findIndex(column => column.date === '2026-12-25')], 13);
assert.deepEqual(volumeMarks([11, 12, 13, 14]), [{ index: 2, label: 'Vol 2' }]);
assert.deepEqual(volumeMarks([24, 25]), [{ index: 1, label: 'Vol 3' }]);
assert.deepEqual(volumeMarks([28, 29, 30]), []);
assert.deepEqual(volumeMarks([12, null, 13]), [{ index: 2, label: 'Vol 2' }]);

const vol3 = nextVolumeAssessment(29);
assert.equal(vol3.volume, 3);
assert.equal(vol3.end, 35);
assert.equal(vol3.remaining, 6);
assert.equal(nextVolumeAssessment(35).remaining, 0);
assert.equal(nextVolumeAssessment(12).volume, 1);
assert.equal(nextVolumeAssessment(null), null);
assert.equal(nextVolumeAssessment(36), null);

assert.equal(bucketFor('on-track'), 'on');
assert.equal(bucketFor('ahead'), 'ahead');
assert.equal(bucketFor('delayed'), 'behind');
assert.equal(bucketFor('review'), 'none');
assert.equal(statusWord('review', '실제 미기록'), '미기록');
assert.equal(statusWord('review', '예정과 단계 다름'), '확인');
assert.equal(statusWord('on-track', '계획대로'), '계획대로');
assert.equal(formatDelta(2), '+2');
assert.equal(formatDelta(0), '0');
assert.equal(formatDelta(-1), '-1');
assert.deepEqual(timeScale([]), { lo: 1, hi: 35 });
assert.deepEqual(timeScale([8]), { lo: 6, hi: 10 });

console.log('monthly progress grid: december columns, heatmap tones, empty month passed');
