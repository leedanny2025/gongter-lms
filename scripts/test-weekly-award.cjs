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
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const req = name => {
    if (!name.startsWith('.')) return require(name);
    const base = path.resolve(path.dirname(file), name);
    return load(['.ts','.tsx','.js'].map(ext => base+ext).find(fs.existsSync));
  };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename:file })(req,mod,mod.exports);
  return mod.exports;
}

const { planWeeklyAward, completedAwardWeek, settleWeeklyAward } = load('src/lib/weekly-award.ts');
const { dashboardAttendance, dashboardMakeupNeeds } = load('src/lib/dashboard-attendance.ts');
const now = new Date('2026-10-03T01:00:00+09:00');
assert.equal(completedAwardWeek(now), '2026-W40');
assert.equal(completedAwardWeek(new Date('2026-10-02T23:59:59+09:00')), '2026-W39');
const data = { students: { s1: { id:'s1', name:'Fixture', dollars:10, scheduleDays:['mon'] } }, attendance: { a: {studentId:'s1', date:'2026-09-28', status:'present'} }, conditions: { c: {id:'c', type:'attendance', amount:5, enabled:true} }, untouched: {nested:true} };
let p = planWeeklyAward(data, '2026-W40', now);
assert.equal(p.total, 5); assert.equal(p.data.students.s1.dollars, 15);
assert.equal(data.students.s1.dollars, 10);
assert.deepEqual(p.data.untouched,data.untouched);
assert.equal(planWeeklyAward(p.data,'2026-W40',now).total,0);
assert.equal(Object.keys(p.data.awardRecords).length,1);
const partial=structuredClone(data); partial.awardRecords=[{studentId:'s1',week:'2026-W40',amount:2}];
assert.equal(planWeeklyAward(partial,'2026-W40',now).total,3);
partial.students.s1.weeklyDollarsAwarded={'2026-W40':5};
assert.equal(planWeeklyAward(partial,'2026-W40',now).total,0);
assert.throws(()=>planWeeklyAward(data,'2026-W41',now));
const fallback=structuredClone(data);delete fallback.conditions;
assert(planWeeklyAward(fallback,'2026-W40',now).total>0);
const att=dashboardAttendance('2026-09-26','2026-10-02',['mon','wed'],[{date:'2026-09-28',status:'absent'},{date:'2026-09-29',status:'present'},{date:'2026-09-30',status:'present',isMakeup:true}],'2026-10-03');
assert.equal(att.absent,1);assert.equal(att.slots.length,2);assert.equal(att.makeupCount,2);assert.equal(att.makeupSlots[0].date,'2026-09-29');
const missed=dashboardAttendance('2026-10-05','2026-10-09',['mon','tue','wed'],[{date:'2026-10-06',status:'present'}],'2026-10-08','2026-10-01');
assert.equal(missed.slots[0].excludedReason,'개천절 대체공휴일');
assert.equal(missed.slots[2].status,'absent');
assert.equal(missed.slots[2].inferredAbsent,true);
assert.equal(missed.absent,1);
assert.equal(missed.scheduledCount,2);
assert.equal(dashboardAttendance('2026-10-07','2026-10-07',['wed'],[],'2026-10-07').absent,0);
assert.equal(dashboardAttendance('2026-10-06','2026-10-07',['tue','wed'],[],'2026-10-08','2026-10-07').absent,1);
assert.equal(dashboardAttendance('2026-10-05','2026-10-05',['mon'],[{date:'2026-10-05',status:'absent'}],'2026-10-08').absent,1);
const needs=dashboardMakeupNeeds([{id:'s1',name:'Fixture',joinedAt:'2026-10-01',scheduleDays:['mon','tue','wed']}],[], '2026-10-05','2026-10-09','2026-10-08');
assert.equal(needs.weeklyHours,4);
assert.equal(needs.monthlyHours,4);
(async()=>{
 let reads=0,writes=0,snapshot=structuredClone(data);
 const request=async(url,options)=>{
  if(options.method==='PUT') { writes++;assert.equal(options.headers['if-match'],'"v1"');if(writes===1)return new Response('',{status:412});snapshot=JSON.parse(options.body);return new Response('{}'); }
  reads++;return new Response(JSON.stringify(snapshot),{headers:{etag:'"v1"'}});
 };
 const week=completedAwardWeek();
 // Align the fixture with the closed week for the live-clock transaction helper.
 const {getLearningWeekRange}=load('src/lib/utils.ts'); snapshot.attendance.a.date=getLearningWeekRange(week).start;
 assert.equal((await settleWeeklyAward('fixture',week,true,request)).dryRun,true);assert.equal(writes,0);
 const result=await settleWeeklyAward('fixture',week,false,request);assert.equal(result.total,5);assert.equal(writes,2);assert(reads>=3);
 assert.equal((await settleWeeklyAward('fixture',week,false,request)).alreadyCompleted,true);assert.equal(writes,2);
 await assert.rejects(()=>settleWeeklyAward('fixture',week,false,async()=>new Response('',{status:500})));
 console.log('Weekly award: rollover, defaults, partial awards, deduplication, dry-run, concurrency retry, failure and makeup checks passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
