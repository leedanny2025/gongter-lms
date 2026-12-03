const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

const mod = { exports: {} };
const code = ts.transpileModule(fs.readFileSync('src/lib/test-score-summary.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(require, mod, mod.exports);
const { testScoreSummary, reportTestScores, validTestScore } = mod.exports;

const base = { studentId: 's1', studentName: '가상학생', date: '2026-10-14', week: '2026-W42', status: 'confirmed', score: null, maxScore: 10 };
const records = [
  { ...base, id: 'regular', subject: '어휘', score: 8 },
  { ...base, id: 'zero', subject: '어휘 재시험', score: 0 },
  { ...base, id: 'pending', subject: '확인 전', score: 10, status: 'pending' },
  { ...base, id: 'invalid', subject: '입력 오류', score: 1234, maxScore: 11 },
  { ...base, id: 'no-max', subject: '만점 오류', score: 5, maxScore: 0 },
  { ...base, id: 'quiz', subject: '연습 퀴즈', kind: 'quiz-practice', score: 10 },
  { ...base, id: 'progress', kind: 'course-progress', subject: '진도', computerScore: 0, paperScore: 90, unitAssessmentScore: null },
  { ...base, id: 'other-week', date: '2026-11-03', subject: '다음 달', score: 10 },
];
const october = testScoreSummary(records, 's1', date => date.startsWith('2026-10'));
assert.deepEqual([october.regularCount, october.progressCount, october.scores.length, october.issues.length, october.average], [2, 2, 4, 2, 43]);
assert.deepEqual(october.scores.map(item => item.label), ['어휘', '어휘 재시험', '컴퓨터 시험', '종이 시험']);
assert.equal(testScoreSummary(records, 's1').average, 54);
assert.equal(testScoreSummary(records, 's2').average, null);
assert.equal(validTestScore(0, 10), true);
assert.equal(validTestScore(1234, 11), false);
assert.equal(validTestScore(2, 0), false);
const rows = reportTestScores(records, 's1', date => date.startsWith('2026-10'));
assert.equal(rows.length, 7, 'reports show regular pending/invalid records and two approved progress scores');
assert.equal(rows.filter(item => item.status === 'confirmed').length, 6);
assert.equal(reportTestScores(records, 's1', date => date.startsWith('2026-10'), true).length, 6);
console.log('PASS: confirmed regular and stage scores share one average; pending, quiz and invalid scores are excluded');
