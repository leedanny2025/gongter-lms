import assert from 'node:assert/strict';
import { isRegularAttendance, reportMakeupAttendance } from '../src/lib/report-makeup.ts';

const attendance = [
  { date: '2026-10-05', status: 'present', checkInTime: '15:00' },
  { date: '2026-10-06', status: 'present', checkInTime: '16:00', isMakeup: true },
  { date: '2026-10-07', status: 'late', checkInTime: '17:00' },
  { date: '2026-10-08', status: 'absent', checkInTime: '', isMakeup: true },
];
const requests = [
  { makeupDate: '2026-10-06', makeupTime: '16:00', status: 'approved', completionStatus: 'completed', makeupMethod: 'lesson' },
  { makeupDate: '2026-10-09', makeupTime: '14:00', status: 'pending', completionStatus: 'completed', makeupMethod: 'lesson' },
  { makeupDate: '2026-10-10', status: 'approved', completionStatus: 'completed', makeupMethod: 'assignment' },
  { makeupDate: '2026-10-11', status: 'approved', completionStatus: 'postponed', makeupMethod: 'lesson' },
];

assert.equal(isRegularAttendance(attendance[0], ['mon', 'wed']), true);
assert.equal(isRegularAttendance(attendance[1], ['mon', 'wed']), false);
assert.equal(isRegularAttendance(attendance[2], ['mon', 'wed']), true);
assert.deepEqual(reportMakeupAttendance(attendance, requests, ['mon', 'wed']), [
  { date: '2026-10-06', time: '16:00', source: 'attendance' },
  { date: '2026-10-09', time: '14:00', source: 'completed' },
]);
console.log('report makeup tests passed');
