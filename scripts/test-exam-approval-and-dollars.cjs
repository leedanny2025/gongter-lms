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
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const req = name => {
    if (!name.startsWith('.')) return require(name);
    const base = path.resolve(path.dirname(file), name);
    return load(['.ts','.tsx','.js'].map(ext => base+ext).find(fs.existsSync));
  };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename:file })(req,mod,mod.exports);
  return mod.exports;
}

const {
  planBulkExamApproval,
  planSelectedExamApproval,
  applyExamApprovals,
  summarizeBulkExamApproval,
  summarizeSelectedExamApproval,
  canApproveExam,
  pruneSelectedExamIds,
  toggleSelectAllExamIds,
} = load('src/lib/exam-approval.ts');
const { getWeeklyProgress, getWeekConfirmedTestIds } = load('src/lib/weekly-progress.ts');
const { initialData } = load('src/lib/mockData.ts');
const { reducer } = load('src/lib/store.tsx');

const pendingScored = { id: 't-pending-1', studentId: 's1', studentName: '민수', subject: 'vocab', score: 18, maxScore: 20, submittedByStudent: true, status: 'pending', week: '2026-W38', date: '2026-09-14' };
const pendingNoScore = { id: 't-pending-2', studentId: 's1', studentName: '민수', subject: 'reading', score: null, maxScore: 20, submittedByStudent: true, status: 'pending', week: '2026-W38', date: '2026-09-16' };
const alreadyConfirmed = { id: 't-done', studentId: 's1', studentName: '민수', subject: 'vocab', score: 10, maxScore: 20, submittedByStudent: false, status: 'confirmed', confirmedAt: '2026-09-14T10:00:00.000Z', week: '2026-W38', date: '2026-09-15' };
const otherWeek = { id: 't-other', studentId: 's2', studentName: '지연', subject: 'vocab', score: 12, maxScore: 20, submittedByStudent: true, status: 'pending', week: '2026-W39', date: '2026-09-21' };

assert.equal(canApproveExam(pendingScored), true);
assert.equal(canApproveExam(pendingNoScore), false);
assert.equal(canApproveExam(alreadyConfirmed), false);

const emptyPlan = planBulkExamApproval([alreadyConfirmed], { week: '2026-W38', weekDates: ['2026-09-14'] });
assert.equal(emptyPlan.pending.length, 0);
assert.equal(summarizeBulkExamApproval(emptyPlan, 0), '승인할 대기 시험이 없습니다.');

const partialPlan = planBulkExamApproval([pendingScored, pendingNoScore, alreadyConfirmed, otherWeek], { week: '2026-W38', weekDates: ['2026-09-14', '2026-09-15', '2026-09-16', '2026-09-17', '2026-09-18'] });
assert.deepEqual(partialPlan.approvable.map(t => t.id), ['t-pending-1']);
assert.equal(partialPlan.skipped.length, 1);
assert.match(summarizeBulkExamApproval(partialPlan, 1), /1건의 시험을 승인했습니다/);
assert.match(summarizeBulkExamApproval(partialPlan, 1), /건너뛰었습니다/);

const noneApprovable = planBulkExamApproval([pendingNoScore], { week: '2026-W38' });
assert.equal(summarizeBulkExamApproval(noneApprovable, 0), '승인된 시험이 없습니다. 점수가 없는 대기 시험 1건은 건너뛰었습니다.');

const confirmedAt = '2026-09-20T01:00:00.000Z';
const bulkApplied = applyExamApprovals([pendingScored, pendingNoScore, alreadyConfirmed], ['t-pending-1', 't-pending-2', 't-done'], confirmedAt);
assert.equal(bulkApplied.find(t => t.id === 't-pending-1').status, 'confirmed');
assert.equal(bulkApplied.find(t => t.id === 't-pending-1').confirmedAt, confirmedAt);
assert.equal(bulkApplied.find(t => t.id === 't-pending-2').status, 'pending');
assert.equal(bulkApplied.find(t => t.id === 't-done').confirmedAt, '2026-09-14T10:00:00.000Z');
console.log('PASS: bulk exam approval plans empty, partial, and scored pending records without re-approving confirmed tests.');

const pendingScoredTwo = { id: 't-pending-3', studentId: 's2', studentName: '지연', subject: 'vocab', score: 14, maxScore: 20, submittedByStudent: true, status: 'pending', week: '2026-W38', date: '2026-09-15' };
const weekOptions = { week: '2026-W38', weekDates: ['2026-09-14', '2026-09-15', '2026-09-16', '2026-09-17', '2026-09-18'] };
const weekRecords = [pendingScored, pendingScoredTwo, pendingNoScore, alreadyConfirmed, otherWeek];
const weekPlan = planBulkExamApproval(weekRecords, weekOptions);
assert.deepEqual(weekPlan.approvable.map(t => t.id).sort(), ['t-pending-1', 't-pending-3']);

assert.deepEqual(pruneSelectedExamIds(['t-pending-1', 't-pending-2', 't-done', 't-other', 'missing'], weekPlan.approvable.map(t => t.id)).sort(), ['t-pending-1']);
assert.deepEqual(toggleSelectAllExamIds([], weekPlan.approvable.map(t => t.id)).sort(), ['t-pending-1', 't-pending-3']);
assert.deepEqual(toggleSelectAllExamIds(['t-pending-1', 't-pending-3'], weekPlan.approvable.map(t => t.id)), []);
assert.deepEqual(toggleSelectAllExamIds(['t-pending-1'], weekPlan.approvable.map(t => t.id)).sort(), ['t-pending-1', 't-pending-3']);

const selectedPlan = planSelectedExamApproval(weekRecords, ['t-pending-3', 't-pending-2', 't-done', 't-other'], weekOptions);
assert.deepEqual(selectedPlan.approvable.map(t => t.id), ['t-pending-3']);
assert.equal(selectedPlan.skipped.length, 1);
assert.equal(selectedPlan.skipped[0].record.id, 't-pending-2');
assert.match(summarizeSelectedExamApproval(selectedPlan, 1), /1건의 시험을 승인했습니다/);
assert.equal(summarizeSelectedExamApproval(planSelectedExamApproval(weekRecords, [], weekOptions), 0), '선택된 승인 가능 시험이 없습니다.');

const selectedApplied = applyExamApprovals(weekRecords, selectedPlan.approvable.map(t => t.id), confirmedAt);
assert.equal(selectedApplied.find(t => t.id === 't-pending-3').status, 'confirmed');
assert.equal(selectedApplied.find(t => t.id === 't-pending-1').status, 'pending');
assert.equal(selectedApplied.find(t => t.id === 't-pending-2').status, 'pending');
assert.equal(selectedApplied.find(t => t.id === 't-other').status, 'pending');
console.log('PASS: selected exam approval keeps only eligible checked exams, prunes stale ids, and toggles select-all.');

const state = structuredClone(initialData);
state.students = [{ ...state.students[0], id: 's1', name: '민수', scheduleDays: ['mon', 'wed'], dollars: 10 }];
state.attendanceRecords = [];
state.dayHomeworks = [];
state.attitudeRecords = [];
state.awardRecords = [];
state.testRecords = [
  { id: 'exam-mon', studentId: 's1', studentName: '민수', subject: 'vocab', score: 18, maxScore: 20, submittedByStudent: true, status: 'confirmed', confirmedAt: '2026-09-14T09:00:00.000Z', week: '2026-W38', date: '2026-09-14' },
  { id: 'exam-wed', studentId: 's1', studentName: '민수', subject: 'vocab', score: 16, maxScore: 20, submittedByStudent: true, status: 'pending', week: '2026-W38', date: '2026-09-16' },
];
const student = state.students[0];

let progress = getWeeklyProgress(state, student, '2026-W38');
assert.equal(progress.testCount, 1);
const earnedBeforeLateApproval = progress.earned;
assert.equal(progress.additionalExamDollars, 0);

state.awardRecords = [{
  id: 'award-1',
  studentId: 's1',
  studentName: '민수',
  amount: earnedBeforeLateApproval,
  week: '2026-W38',
  awardedAt: '2026-09-18T15:00:00.000Z',
  includedTestIds: ['exam-mon'],
}];
progress = getWeeklyProgress(state, student, '2026-W38');
assert.equal(progress.remaining, 0);
assert.equal(progress.payableAdditionalExamDollars, 0);

const individuallyConfirmed = {
  ...state,
  testRecords: state.testRecords.map(t => t.id === 'exam-wed' ? { ...t, status: 'confirmed', confirmedAt: '2026-09-20T02:00:00.000Z' } : t),
};
const bulkConfirmed = {
  ...state,
  testRecords: applyExamApprovals(state.testRecords, ['exam-wed'], '2026-09-20T02:00:00.000Z'),
};
const individualProgress = getWeeklyProgress(individuallyConfirmed, student, '2026-W38');
const bulkProgress = getWeeklyProgress(bulkConfirmed, student, '2026-W38');
assert.equal(individualProgress.testCount, 2);
assert.equal(bulkProgress.testCount, 2);
assert.equal(individualProgress.earned, bulkProgress.earned);
assert(individualProgress.earned > earnedBeforeLateApproval);
assert.equal(individualProgress.remaining, individualProgress.earned - earnedBeforeLateApproval);
assert.equal(individualProgress.payableAdditionalExamDollars, individualProgress.remaining);
assert.equal(bulkProgress.payableAdditionalExamDollars, individualProgress.payableAdditionalExamDollars);
assert.deepEqual(individualProgress.unreflectedTestIds, ['exam-wed']);

const paidAdditional = reducer(individuallyConfirmed, {
  type: 'AWARD_DOLLARS',
  payload: {
    studentId: 's1',
    amount: individualProgress.remaining,
    week: '2026-W38',
    reason: '추가 달러 (시험 승인 반영)',
    includedTestIds: getWeekConfirmedTestIds(individuallyConfirmed, 's1', '2026-W38'),
  },
});
const afterPay = getWeeklyProgress(paidAdditional, paidAdditional.students[0], '2026-W38');
assert.equal(afterPay.remaining, 0);
assert.equal(afterPay.payableAdditionalExamDollars, 0);
assert.equal(afterPay.awarded, individualProgress.earned);
assert.equal(paidAdditional.students[0].dollars, 10 + individualProgress.remaining);

const paidAgain = reducer(paidAdditional, {
  type: 'AWARD_DOLLARS',
  payload: { studentId: 's1', amount: afterPay.remaining, week: '2026-W38', includedTestIds: getWeekConfirmedTestIds(paidAdditional, 's1', '2026-W38') },
});
assert.equal(paidAgain.students[0].dollars, paidAdditional.students[0].dollars);
assert.equal(getWeeklyProgress(paidAgain, paidAgain.students[0], '2026-W38').awarded, individualProgress.earned);

const alreadyReflected = structuredClone(individuallyConfirmed);
alreadyReflected.awardRecords = [{
  id: 'award-full',
  studentId: 's1',
  studentName: '민수',
  amount: individualProgress.earned,
  week: '2026-W38',
  awardedAt: '2026-09-20T03:00:00.000Z',
  includedTestIds: ['exam-mon', 'exam-wed'],
}];
const reflectedProgress = getWeeklyProgress(alreadyReflected, student, '2026-W38');
assert.equal(reflectedProgress.remaining, 0);
assert.equal(reflectedProgress.additionalExamDollars, 0);
assert.equal(reflectedProgress.unreflectedTestCount, 0);

const legacy = structuredClone(individuallyConfirmed);
legacy.testRecords = legacy.testRecords.map(t => t.id === 'exam-wed' ? { ...t, confirmedAt: '2026-09-20T02:00:00.000Z' } : t);
legacy.awardRecords = [{
  id: 'legacy-award',
  studentId: 's1',
  studentName: '민수',
  amount: earnedBeforeLateApproval,
  week: '2026-W38',
  awardedAt: '2026-09-18T15:00:00.000Z',
}];
const legacyProgress = getWeeklyProgress(legacy, student, '2026-W38');
assert.equal(legacyProgress.unreflectedTestCount, 1);
assert(legacyProgress.payableAdditionalExamDollars > 0);
assert.equal(legacyProgress.remaining, legacyProgress.earned - earnedBeforeLateApproval);

const bulkReducerState = reducer(state, { type: 'CONFIRM_TESTS', payload: { ids: ['exam-wed', 'missing'], confirmedAt: '2026-09-20T02:00:00.000Z' } });
assert.equal(bulkReducerState.testRecords.find(t => t.id === 'exam-wed').status, 'confirmed');
assert.equal(getWeeklyProgress(bulkReducerState, student, '2026-W38').testCount, 2);

const twoPendingState = structuredClone(state);
twoPendingState.testRecords = [
  { id: 'exam-mon', studentId: 's1', studentName: '민수', subject: 'vocab', score: 18, maxScore: 20, submittedByStudent: true, status: 'confirmed', confirmedAt: '2026-09-14T09:00:00.000Z', week: '2026-W38', date: '2026-09-14' },
  { id: 'exam-wed', studentId: 's1', studentName: '민수', subject: 'vocab', score: 16, maxScore: 20, submittedByStudent: true, status: 'pending', week: '2026-W38', date: '2026-09-16' },
  { id: 'exam-fri', studentId: 's1', studentName: '민수', subject: 'reading', score: 15, maxScore: 20, submittedByStudent: true, status: 'pending', week: '2026-W38', date: '2026-09-18' },
];
twoPendingState.awardRecords = [{
  id: 'award-1',
  studentId: 's1',
  studentName: '민수',
  amount: earnedBeforeLateApproval,
  week: '2026-W38',
  awardedAt: '2026-09-18T15:00:00.000Z',
  includedTestIds: ['exam-mon'],
}];
const selectedOnlyPlan = planSelectedExamApproval(twoPendingState.testRecords, ['exam-wed'], { week: '2026-W38', weekDates: ['2026-09-14', '2026-09-16', '2026-09-18'] });
assert.deepEqual(selectedOnlyPlan.approvable.map(t => t.id), ['exam-wed']);
const selectedReducerState = reducer(twoPendingState, { type: 'CONFIRM_TESTS', payload: { ids: selectedOnlyPlan.approvable.map(t => t.id), confirmedAt: '2026-09-20T02:00:00.000Z' } });
assert.equal(selectedReducerState.testRecords.find(t => t.id === 'exam-wed').status, 'confirmed');
assert.equal(selectedReducerState.testRecords.find(t => t.id === 'exam-fri').status, 'pending');
const selectedProgress = getWeeklyProgress(selectedReducerState, student, '2026-W38');
const individualSelectedProgress = getWeeklyProgress({
  ...twoPendingState,
  testRecords: twoPendingState.testRecords.map(t => t.id === 'exam-wed' ? { ...t, status: 'confirmed', confirmedAt: '2026-09-20T02:00:00.000Z' } : t),
}, student, '2026-W38');
assert.equal(selectedProgress.testCount, 2);
assert.equal(selectedProgress.earned, individualSelectedProgress.earned);
assert.equal(selectedProgress.payableAdditionalExamDollars, individualSelectedProgress.payableAdditionalExamDollars);
assert(selectedProgress.payableAdditionalExamDollars > 0);
assert.deepEqual(selectedProgress.unreflectedTestIds, ['exam-wed']);

const paidSelected = reducer(selectedReducerState, {
  type: 'AWARD_DOLLARS',
  payload: {
    studentId: 's1',
    amount: selectedProgress.remaining,
    week: '2026-W38',
    reason: '추가 달러 (시험 승인 반영)',
    includedTestIds: getWeekConfirmedTestIds(selectedReducerState, 's1', '2026-W38'),
  },
});
assert.equal(getWeeklyProgress(paidSelected, paidSelected.students[0], '2026-W38').remaining, 0);
assert.equal(getWeeklyProgress(paidSelected, paidSelected.students[0], '2026-W38').payableAdditionalExamDollars, 0);
const paidSelectedAgain = reducer(paidSelected, {
  type: 'AWARD_DOLLARS',
  payload: { studentId: 's1', amount: getWeeklyProgress(paidSelected, paidSelected.students[0], '2026-W38').remaining, week: '2026-W38', includedTestIds: getWeekConfirmedTestIds(paidSelected, 's1', '2026-W38') },
});
assert.equal(paidSelectedAgain.students[0].dollars, paidSelected.students[0].dollars);
console.log('PASS: selected bulk approval pays additional exam dollars once and leaves unselected pending exams untouched.');

const nextWeek = getWeeklyProgress(individuallyConfirmed, student, '2026-W39');
assert.equal(nextWeek.testCount, 0);
assert.equal(nextWeek.earned, 0);
console.log('PASS: late exam approval creates additional dollars once, bulk and individual confirmation match, and already reflected exams are not paid twice.');
