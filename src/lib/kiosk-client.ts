export type KioskAttendance = {
  id: string;
  date: string;
  checkInTime: string;
  checkOutTime?: string;
  status: 'present' | 'late' | 'absent';
};

export type KioskStudent = {
  id: string;
  name: string;
  grade: string;
  classGroup: string;
  scheduleDays?: string[];
  scheduleTimes?: Record<string, string>;
  scheduleTime?: string;
  todayAttendance: KioskAttendance | null;
};

export async function lookupKioskStudents(query: { id?: string; name?: string }): Promise<KioskStudent[]> {
  const params = new URLSearchParams();
  if (query.id) params.set('id', query.id);
  if (query.name) params.set('name', query.name);
  const res = await fetch(`/api/kiosk/student?${params}`, { cache: 'no-store' });
  if (!res.ok) return [];
  const body = await res.json().catch(() => null);
  return Array.isArray(body?.students) ? body.students : [];
}

export async function submitKioskAttendance(studentId: string, action: 'checkin' | 'checkout'): Promise<{ time: string; status: string; already: boolean }> {
  const res = await fetch('/api/kiosk/attendance', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ studentId, action }),
  });
  if (!res.ok) throw new Error('attendance failed');
  return res.json();
}
