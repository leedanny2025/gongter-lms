'use client';

import { Fragment, useState, useRef, useEffect, useMemo } from 'react';
import { localDateStr } from '@/lib/utils';
import { useStore } from '@/lib/store';
import { Student } from '@/lib/types';
import { sheetsSync } from '@/lib/sheets';
import { Plus, Edit2, Trash2, X, KeyRound, Upload, Download, AlertCircle, CheckCircle2, QrCode } from 'lucide-react';
import { DAY_LABELS, DAY_ORDER } from '@/lib/utils';
import * as XLSX from 'xlsx';
import QRCode from 'qrcode';
import { compareStudentsByLevel, normalizeStudentLevel, proposedStudentLevelNumbers, studentLevelNumbers } from '@/lib/student-level-numbering';
import { compareStudentsByGrade, normalizeStudentGrade } from '@/lib/student-grade-numbering';

const nameCollator = new Intl.Collator('ko-KR', { numeric: true });

const LEVEL_SUGGESTIONS = [
  ...Array.from({ length: 5 }, (_, index) => `PK${String(index + 1).padStart(3, '0')}`),
  ...Array.from({ length: 5 }, (_, index) => `GK${String(index + 1).padStart(3, '0')}`),
  ...Array.from({ length: 10 }, (_, index) => `GR${101 + index}`),
];

// ── 엑셀 헤더 별칭 매핑 ──────────────────────────────────
const COL_MAP: Record<string, 'name' | 'grade' | 'level' | 'progress'> = {
  '이름': 'name', 'name': 'name',
  '학년': 'grade', 'grade': 'grade',
  '단계': 'level', '레벨': 'level', 'level': 'level',
  '진도': 'progress', 'progress': 'progress',
};

type ParsedRow = { name: string; grade: string; level: string; progress: string; isDuplicate: boolean };

function parseSheet(wb: XLSX.WorkBook): ParsedRow[] | string {
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
  if (rows.length === 0) return '데이터가 없습니다.';

  const firstRow = rows[0];
  const headers = Object.keys(firstRow);
  const colKeys: Partial<Record<'name' | 'grade' | 'level' | 'progress', string>> = {};
  headers.forEach(h => {
    const mapped = COL_MAP[h.trim()];
    if (mapped) colKeys[mapped] = h;
  });
  if (!colKeys.name) return "열 이름을 확인하세요. '이름' 열이 필요합니다.";

  return rows
    .map(row => ({
      name:     String(row[colKeys.name!] ?? '').trim(),
      grade:    String(row[colKeys.grade ?? ''] ?? '').trim(),
      level:    String(row[colKeys.level ?? ''] ?? '').trim(),
      progress: String(row[colKeys.progress ?? ''] ?? '').trim(),
      isDuplicate: false,
    }))
    .filter(r => r.name);
}

function downloadTemplate(mode: 'new' | 'levels') {
  const ws = XLSX.utils.aoa_to_sheet(mode === 'levels' ? [
    ['이름', '레벨'], ['홍길동', 'GR101'], ['김영희', 'GK003'],
  ] : [
    ['이름', '학년', '단계', '진도'],
    ['홍길동', '중1', 'GR101', 'TIME 03'],
    ['김영희', '초6', 'GK003', 'TIME 01'],
  ]);
  ws['!cols'] = mode === 'levels' ? [{ wch: 12 }, { wch: 12 }] : [{ wch: 12 }, { wch: 8 }, { wch: 12 }, { wch: 14 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '학생목록');
  XLSX.writeFile(wb, mode === 'levels' ? '학생단계배정_양식.xlsx' : '학생등록_양식.xlsx');
}

// ── 엑셀 업로드 모달 ─────────────────────────────────────
function ExcelUploadModal({ existingStudents, onImport, onUpdateLevels, onClose }: {
  existingStudents: Student[];
  onImport: (rows: ParsedRow[]) => void;
  onUpdateLevels: (students: Student[]) => Promise<void>;
  onClose: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ParsedRow[] | null>(null);
  const [mode, setMode] = useState<'new' | 'levels'>('new');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);

  const handleFile = (file: File) => {
    setError('');
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const data = new Uint8Array(e.target!.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array' });
        const result = parseSheet(wb);
        if (typeof result === 'string') { setError(result); setRows(null); return; }
        const existingNames = new Set(existingStudents.map(student => student.name.trim()));
        const marked = result.map(r => ({ ...r, isDuplicate: existingNames.has(r.name) }));
        setRows(marked);
      } catch {
        setError('파일을 읽을 수 없습니다. .xlsx 또는 .csv 형식을 사용하세요.');
        setRows(null);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const newRows = rows?.filter(r => !r.isDuplicate) ?? [];
  const nameCounts = new Map<string, number>();
  existingStudents.forEach(student => nameCounts.set(student.name.trim(), (nameCounts.get(student.name.trim()) || 0) + 1));
  const sheetNameCounts = new Map<string, number>();
  rows?.forEach(row => sheetNameCounts.set(row.name, (sheetNameCounts.get(row.name) || 0) + 1));
  const levelRows = rows?.map(row => ({ ...row, normalizedLevel: normalizeStudentLevel(row.level), matches: nameCounts.get(row.name) || 0, repeated: (sheetNameCounts.get(row.name) || 0) > 1 })) ?? [];
  const validLevelRows = levelRows.filter(row => row.normalizedLevel && row.matches === 1 && !row.repeated);
  const levelByName = new Map(validLevelRows.map(row => [row.name, row.normalizedLevel!]));
  const candidates = existingStudents.map(student => levelByName.has(student.name.trim()) ? { ...student, level: levelByName.get(student.name.trim())! } : student);
  const plannedNumbers = proposedStudentLevelNumbers(candidates);
  const levelUpdates = candidates.filter(student => levelByName.has(student.name.trim())).map(student => ({ ...student, levelNumber: plannedNumbers.get(student.id) })).filter(student => student.level !== existingStudents.find(item => item.id === student.id)?.level || student.levelNumber !== existingStudents.find(item => item.id === student.id)?.levelNumber);

  const applyLevels = async () => {
    if (!levelUpdates.length || saving) return;
    setSaving(true); setError('');
    try { await onUpdateLevels(levelUpdates); onClose(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '단계·번호를 저장하지 못했습니다.'); }
    finally { setSaving(false); }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal" style={{ maxWidth: 560, width: '95vw' }}>
        {/* 헤더 */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>엑셀로 학생 일괄 등록</h3>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button onClick={() => downloadTemplate(mode)} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '7px 12px', borderRadius: 8, border: '1px solid #e2e8f0', background: 'white', cursor: 'pointer', fontWeight: 600, fontSize: 12, color: '#64748b', minHeight: 'unset' }}>
              <Download size={13} /> 양식 다운로드
            </button>
            <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={22} /></button>
          </div>
        </div>

        {/* 컬럼 안내 */}
        <div style={{ background: '#f8fafc', borderRadius: 10, padding: '10px 14px', marginBottom: 16, fontSize: 12, color: '#64748b' }}>
          {mode === 'levels' ? <>기존 학생의 <strong>이름</strong>과 <strong>레벨/단계</strong> 열을 정확히 일치시켜 주세요. 일치하지 않거나 중복된 이름은 적용하지 않습니다.</> : <>필수 열: <strong>이름</strong> · 선택 열: <strong>학년, 단계, 진도</strong></>}
        </div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}><button type="button" onClick={() => setMode('new')} aria-pressed={mode === 'new'} style={{ flex: 1, padding: '10px', borderRadius: 9, border: '1px solid #c7d2fe', background: mode === 'new' ? '#e0e7ff' : 'white', color: '#3730a3', fontWeight: 700 }}>신규 학생 등록</button><button type="button" onClick={() => setMode('levels')} aria-pressed={mode === 'levels'} style={{ flex: 1, padding: '10px', borderRadius: 9, border: '1px solid #c7d2fe', background: mode === 'levels' ? '#e0e7ff' : 'white', color: '#3730a3', fontWeight: 700 }}>기존 학생 단계·번호 배정</button></div>

        {/* 파일 드롭존 */}
        <div
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          onClick={() => inputRef.current?.click()}
          style={{
            border: `2px dashed ${dragging ? '#6366f1' : '#e2e8f0'}`,
            borderRadius: 14, padding: '28px 20px', textAlign: 'center', cursor: 'pointer',
            background: dragging ? '#eff0ff' : '#f8fafc', transition: 'all 0.15s', marginBottom: 16,
          }}
        >
          <Upload size={28} color={dragging ? '#6366f1' : '#94a3b8'} style={{ margin: '0 auto 8px' }} />
          <div style={{ fontSize: 14, fontWeight: 700, color: dragging ? '#6366f1' : '#374151' }}>
            파일을 드래그하거나 클릭하여 선택
          </div>
          <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>.xlsx, .xls, .csv 지원</div>
          <input ref={inputRef} type="file" accept=".xlsx,.xls,.csv" style={{ display: 'none' }}
            onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
        </div>

        {/* 오류 */}
        {error && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px', background: '#fef2f2', borderRadius: 10, marginBottom: 14, color: '#991b1b', fontSize: 13 }}>
            <AlertCircle size={16} /> {error}
          </div>
        )}

        {/* 미리보기 */}
        {rows && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>미리보기 ({rows.length}행)</span>
              <div style={{ display: 'flex', gap: 10, fontSize: 12 }}>
                <span style={{ color: '#16a34a', fontWeight: 600 }}>✅ {mode === 'levels' ? `단계·번호 적용 ${levelUpdates.length}명` : `신규 ${newRows.length}명`}</span>
                {mode === 'new' && rows.filter(r => r.isDuplicate).length > 0 && (
                  <span style={{ color: '#f59e0b', fontWeight: 600 }}>⚠️ 중복 {rows.filter(r => r.isDuplicate).length}명</span>
                )}
              </div>
            </div>
            <div style={{ maxHeight: 240, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 10, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: '#f8fafc' }}>
                    {(mode === 'levels' ? ['이름', '학년', '레벨', '진도', '배정 번호 / 상태'] : ['이름', '학년', '단계', '진도', '상태']).map(h => (
                      <th key={h} style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 700, fontSize: 11, color: '#64748b', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} style={{ background: mode === 'new' && r.isDuplicate ? '#fffbeb' : 'white', borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '7px 10px', fontWeight: 600 }}>{r.name}</td>
                      <td style={{ padding: '7px 10px', color: '#64748b' }}>{r.grade || '-'}</td>
                      <td style={{ padding: '7px 10px', color: '#64748b' }}>{r.level || '-'}</td>
                      <td style={{ padding: '7px 10px', color: '#64748b' }}>{r.progress || '-'}</td>
                      <td style={{ padding: '7px 10px' }}>
                        {mode === 'levels' ? <span style={{ fontSize: 11, color: levelRows[i].normalizedLevel && levelRows[i].matches === 1 && !levelRows[i].repeated ? '#15803d' : '#b45309' }}>{levelRows[i].repeated ? '파일 내 이름 중복' : !levelRows[i].normalizedLevel ? '단계 형식 오류' : levelRows[i].matches === 0 ? '기존 학생 없음' : levelRows[i].matches > 1 ? '동명이인 확인 필요' : plannedNumbers.get(existingStudents.find(student => student.name.trim() === r.name)!.id) || '번호 없음'}</span> : r.isDuplicate
                          ? <span style={{ fontSize: 11, background: '#fef3c7', color: '#92400e', padding: '2px 7px', borderRadius: 8, fontWeight: 700 }}>중복</span>
                          : <CheckCircle2 size={15} color="#16a34a" />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {mode === 'new' && rows.filter(r => r.isDuplicate).length > 0 && (
              <p style={{ fontSize: 11, color: '#92400e', marginTop: 8, background: '#fffbeb', padding: '8px 12px', borderRadius: 8 }}>
                ⚠️ 이미 등록된 이름은 건너뜁니다. 신규 {newRows.length}명만 등록됩니다.
              </p>
            )}
          </>
        )}

        <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
          <button className="btn btn-outline" style={{ flex: 1 }} onClick={onClose}>취소</button>
          <button
            className="btn btn-primary" style={{ flex: 1 }}
            disabled={saving || !rows || (mode === 'levels' ? levelUpdates.length === 0 : newRows.length === 0)}
            onClick={() => { if (mode === 'levels') void applyLevels(); else if (rows) onImport(newRows); }}
          >
            {saving ? '저장 중…' : mode === 'levels' ? levelUpdates.length > 0 ? `${levelUpdates.length}명 단계·번호 저장` : '적용할 학생 없음' : newRows.length > 0 ? `${newRows.length}명 등록` : '등록할 학생 없음'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 학생 개별 등록/수정 모달 ─────────────────────────────
function StudentModal({ student, onSave, onClose }: { student: Partial<Student> | null; onSave: (s: Student) => Promise<void>; onClose: () => void }) {
  const initForm = (): Partial<Student> => {
    if (!student) return { pin: '1111', scheduleDays: [], scheduleTimes: {} };
    if (student.scheduleTimes) return student;
    const times: Record<string, string> = {};
    if (student.scheduleTime && student.scheduleDays) {
      student.scheduleDays.forEach(d => { times[d] = student.scheduleTime!; });
    }
    return { ...student, scheduleTimes: times };
  };
  const [form, setForm] = useState<Partial<Student>>(initForm());
  const [showPin, setShowPin] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const set = (k: keyof Student, v: string | string[] | Record<string, string>) => setForm(f => ({ ...f, [k]: v }));
  const setTime = (day: string, val: string) => setForm(f => ({ ...f, scheduleTimes: { ...(f.scheduleTimes || {}), [day]: val } }));

  const toggleDay = (day: string) => {
    const current = form.scheduleDays || [];
    const next = current.includes(day) ? current.filter(d => d !== day) : [...current, day];
    set('scheduleDays', next);
  };

  const save = async () => {
    if (!form.name || !form.grade) return alert('이름과 학년을 입력하세요');
    const days = form.scheduleDays || [];
    const allTimes = form.scheduleTimes || {};
    const times: Record<string, string> = {};
    days.forEach(d => { if (allTimes[d]) times[d] = allTimes[d]; });
    setSaving(true);
    setSaveError('');
    try {
      await onSave({
      id: form.id || `s${Date.now()}`,
      name: form.name!, grade: form.grade!,
      classGroup: form.classGroup || 'A반',
      parentPhone: form.parentPhone || '',
      dollars: Number(form.dollars) || 0,
      joinedAt: form.joinedAt || localDateStr(),
      pin: form.pin || '1111',
      level: normalizeStudentLevel(form.level) || form.level?.trim() || '',
      levelNumber: form.levelNumber,
      progress: form.progress || '',
      scheduleDays: days,
      scheduleTimes: times,
      scheduleTime: times[days[0]] || '',
      });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : '저장하지 못했습니다. 다시 시도해 주세요.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{form.id ? '학생 수정' : '학생 등록'}</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={22} /></button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>이름 *</label>
            <input value={form.name || ''} onChange={e => set('name', e.target.value)} placeholder="학생 이름" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>학년 *</label>
              <select value={form.grade || ''} onChange={e => set('grade', e.target.value)}>
                <option value="">선택</option>
                {['초1','초2','초3','초4','초5','초6','중1','중2','중3','고1','고2','고3'].map(g => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>반</label>
              <select value={form.classGroup || 'A반'} onChange={e => set('classGroup', e.target.value)}>
                {['A반','B반','C반','D반'].map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>단계</label>
              <input list="student-level-suggestions" value={form.level || ''} onChange={e => set('level', e.target.value)} placeholder="예: PK001, GK003, GR101" />
              <datalist id="student-level-suggestions">{LEVEL_SUGGESTIONS.map(level => <option key={level} value={level} />)}</datalist>
            </div>
            <div>
              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>진도</label>
              <input value={form.progress || ''} onChange={e => set('progress', e.target.value)} placeholder="예) Unit 3" />
            </div>
          </div>

          <div>
            <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 8 }}>수업 요일</label>
            <div style={{ display: 'flex', gap: 6 }}>
              {DAY_ORDER.map(day => {
                const selected = (form.scheduleDays || []).includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    style={{
                      flex: 1, padding: '8px 0', borderRadius: 8, border: '1.5px solid',
                      borderColor: selected ? '#6366f1' : '#e2e8f0',
                      background: selected ? '#eff0ff' : 'white',
                      color: selected ? '#6366f1' : '#94a3b8',
                      fontWeight: selected ? 700 : 400, fontSize: 14, cursor: 'pointer',
                      minHeight: 'unset',
                    }}
                  >
                    {DAY_LABELS[day]}
                  </button>
                );
              })}
            </div>
          </div>

          {(form.scheduleDays || []).length > 0 && (
            <div>
              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 8 }}>요일별 수업 시간</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {(form.scheduleDays || []).map(day => (
                  <div key={day} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: '#6366f1', minWidth: 22, textAlign: 'center',
                      background: '#eff0ff', borderRadius: 6, padding: '4px 0', display: 'inline-block' }}>
                      {DAY_LABELS[day as keyof typeof DAY_LABELS]}
                    </span>
                    <input
                      value={(form.scheduleTimes || {})[day] || ''}
                      onChange={e => setTime(day, e.target.value)}
                      placeholder="예) 14:00-16:00"
                      style={{ flex: 1 }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>학부모 연락처</label>
            <input value={form.parentPhone || ''} onChange={e => {
              const phone = e.target.value;
              set('parentPhone', phone);
              const digits = phone.replace(/\D/g, '');
              set('pin', digits.length >= 4 ? digits.slice(-4) : '1111');
            }} placeholder="010-0000-0000" />
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>번호 입력 시 비밀번호가 뒷자리 4자리로 자동 설정됩니다</div>
          </div>
          <div>
            <label style={{ fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
              <KeyRound size={13} color="#6366f1" /> 학생 비밀번호
              <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 400 }}>(기본값 1111)</span>
            </label>
            <div style={{ position: 'relative' }}>
              <input
                type={showPin ? 'text' : 'password'}
                value={form.pin || '1111'}
                onChange={e => set('pin', e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4자리 숫자"
                maxLength={4}
              />
              <button type="button" onClick={() => setShowPin(s => !s)} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: 12, minHeight: 'unset' }}>
                {showPin ? '숨기기' : '보기'}
              </button>
            </div>
          </div>
          <div>
            <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>등록일</label>
            <input type="date" value={form.joinedAt || localDateStr()} onChange={e => set('joinedAt', e.target.value)} />
          </div>
        </div>
        {saveError && <p role="alert" style={{ color: '#b91c1c', fontSize: 13, marginTop: 16 }}>{saveError}</p>}
        <div style={{ display: 'flex', gap: 10, marginTop: 24 }}>
          <button className="btn btn-outline" style={{ flex: 1 }} onClick={onClose}>취소</button>
          <button className="btn btn-primary" style={{ flex: 1 }} onClick={save} disabled={saving}>{saving ? '저장 중…' : '저장'}</button>
        </div>
      </div>
    </div>
  );
}

// ── 학생 QR 모달 ─────────────────────────────────────────
function StudentQRModal({ student, onClose }: { student: Student; onClose: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [baseUrl, setBaseUrl] = useState('');

  useEffect(() => {
    setBaseUrl(window.location.origin);
  }, []);

  useEffect(() => {
    if (!canvasRef.current || !baseUrl) return;
    const url = `${baseUrl}/scan?id=${student.id}`;
    QRCode.toCanvas(canvasRef.current, url, {
      width: 220, margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    });
  }, [baseUrl, student.id]);

  const download = () => {
    const c = canvasRef.current;
    if (!c) return;
    const a = document.createElement('a');
    a.download = `${student.name}-QR.png`;
    a.href = c.toDataURL();
    a.click();
  };

  const url = baseUrl ? `${baseUrl}/scan?id=${student.id}` : '';

  return (
    <div className="modal-backdrop">
      <div className="modal" style={{ maxWidth: 340, textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 16 }}>{student.name} 개인 QR</div>
            <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>{student.grade} · {student.classGroup}</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={22} /></button>
        </div>

        <div style={{ background: '#f8fafc', borderRadius: 16, padding: 20, marginBottom: 16, display: 'inline-block' }}>
          <canvas ref={canvasRef} style={{ display: 'block', borderRadius: 8 }} />
        </div>

        <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 12, wordBreak: 'break-all', padding: '0 4px' }}>
          {url}
        </div>

        <div style={{ background: '#eff0ff', borderRadius: 10, padding: '10px 14px', marginBottom: 16, fontSize: 12, color: '#4338ca', textAlign: 'left' }}>
          스캔 시 <strong>입실 체크 · 퇴원 체크 · 내 페이지</strong> 중 선택 가능
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={onClose} className="btn btn-outline" style={{ flex: 1 }}>닫기</button>
          <button onClick={download} className="btn btn-primary" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Download size={14} /> 저장
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 메인 페이지 ──────────────────────────────────────────
export default function StudentsPage() {
  const { state, dispatch, saveStudentChecked } = useStore();
  const [modal, setModal] = useState<Partial<Student> | null | false>(false);
  const [showUpload, setShowUpload] = useState(false);
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'level' | 'name' | 'grade'>('level');
  const [editPinId, setEditPinId] = useState<string | null>(null);
  const [editPinValue, setEditPinValue] = useState('');
  const [qrStudent, setQrStudent] = useState<Student | null>(null);
  const [numberBusy, setNumberBusy] = useState(false);
  const [numberMessage, setNumberMessage] = useState('');
  const levelNumbers = useMemo(() => studentLevelNumbers(state.students), [state.students]);
  const proposedNumbers = useMemo(() => proposedStudentLevelNumbers(state.students), [state.students]);
  const unnumberedStudents = state.students.filter(s => normalizeStudentLevel(s.level) && !levelNumbers.has(s.id));
  const missingLevelStudents = state.students.filter(s => !normalizeStudentLevel(s.level));

  const filtered = state.students.filter(s =>
    s.name.includes(search) || s.grade.includes(search) || s.classGroup.includes(search) || (s.level || '').toUpperCase().includes(search.toUpperCase())
  ).sort(viewMode === 'level' ? compareStudentsByLevel : viewMode === 'grade' ? compareStudentsByGrade : (a, b) => nameCollator.compare(a.name, b.name) || a.id.localeCompare(b.id));
  const groupLabel = (student: Student) => viewMode === 'level' ? normalizeStudentLevel(student.level) || '단계 미설정' : viewMode === 'grade' ? normalizeStudentGrade(student.grade) || '학년 미설정' : null;
  const groupCounts = new Map<string, number>();
  if (viewMode !== 'name') filtered.forEach(student => { const label = groupLabel(student)!; groupCounts.set(label, (groupCounts.get(label) || 0) + 1); });

  const save = async (s: Student) => {
    const existing = state.students.find(x => x.id === s.id);
    const updated = existing ? { ...existing, ...s } : s;
    const candidates = [...state.students.filter(x => x.id !== s.id), updated];
    const student = { ...updated, levelNumber: proposedStudentLevelNumbers(candidates).get(s.id) };
    await saveStudentChecked(student);
    sheetsSync.student(student);
    setModal(false);
  };

  const confirmNumbers = async () => {
    if (numberBusy) return;
    setNumberBusy(true);
    setNumberMessage('');
    let saved = 0;
    try {
      for (const student of unnumberedStudents.sort(compareStudentsByLevel)) {
        const levelNumber = proposedNumbers.get(student.id);
        if (!levelNumber) continue;
        await saveStudentChecked({ ...student, levelNumber });
        saved++;
      }
      setNumberMessage(`${saved}명의 단계 번호를 저장했습니다.`);
    } catch (error) {
      setNumberMessage(`${saved}명 저장 후 중단됐습니다. ${error instanceof Error ? error.message : '다시 시도해 주세요.'}`);
    } finally {
      setNumberBusy(false);
    }
  };

  const del = (s: Student) => {
    if (confirm(`${s.name} 학생을 삭제하시겠습니까?`)) {
      dispatch({ type: 'DELETE_STUDENT', payload: s.id });
    }
  };

  const importStudents = (rows: ParsedRow[]) => {
    const today = localDateStr();
    const newStudents = rows.map(r => {
      const s: Student = {
        id: `s${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: r.name, grade: r.grade || '미설정',
        classGroup: 'A반', parentPhone: '',
        dollars: 0, joinedAt: today,
        pin: '1111', level: normalizeStudentLevel(r.level) || r.level || '',
        progress: r.progress || '',
        scheduleDays: [], scheduleTime: '',
      };
      return s;
    });
    const numbers = proposedStudentLevelNumbers([...state.students, ...newStudents]);
    newStudents.forEach(s => {
      s.levelNumber = numbers.get(s.id);
      dispatch({ type: 'ADD_STUDENT', payload: s });
      sheetsSync.student(s);
    });
    setShowUpload(false);
  };
  const updateStudentLevels = async (students: Student[]) => {
    let saved = 0;
    for (const student of students) {
      try {
        await saveStudentChecked(student);
        sheetsSync.student(student);
        saved++;
      } catch (reason) {
        setNumberMessage(`${saved}명 저장 후 중단됐습니다. ${reason instanceof Error ? reason.message : '다시 시도해 주세요.'}`);
        throw reason;
      }
    }
    setNumberMessage(`${saved}명의 단계와 고정 번호를 저장했습니다.`);
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>학생 관리</h1>
          <p style={{ color: '#64748b', marginTop: 2, fontSize: 13 }}>총 {state.students.length}명 등록 · 단계별 번호는 저장 후 학생별로 고정됩니다</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {unnumberedStudents.length > 0 && <button type="button" onClick={confirmNumbers} disabled={numberBusy} style={{ padding: '9px 14px', borderRadius: 10, border: '1.5px solid #4338ca', background: '#eef2ff', color: '#3730a3', cursor: numberBusy ? 'wait' : 'pointer', fontWeight: 700, fontSize: 13, minHeight: 44 }}>
            {numberBusy ? '번호 저장 중…' : `${unnumberedStudents.length}명 번호 확정`}
          </button>}
          <button onClick={() => setShowUpload(true)} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 14px', borderRadius: 10, border: '1.5px solid #6366f1', background: 'white', color: '#6366f1', cursor: 'pointer', fontWeight: 700, fontSize: 13, minHeight: 'unset' }}>
            <Upload size={15} /> 엑셀 업로드
          </button>
          <button className="btn btn-primary" onClick={() => setModal({})}><Plus size={15} /> 학생 등록</button>
        </div>
      </div>

      {numberMessage && <p role="status" style={{ color: '#3730a3', fontSize: 13, margin: '0 0 12px' }}>{numberMessage}</p>}
      {(unnumberedStudents.length > 0 || missingLevelStudents.length > 0) && <p role="status" style={{ padding: '10px 14px', borderRadius: 10, background: '#fffbeb', color: '#92400e', fontSize: 13, margin: '0 0 14px' }}>
        {unnumberedStudents.length > 0 && <>번호 미확정 {unnumberedStudents.length}명: 위의 ‘번호 확정’을 누르면 학생별 고정 번호로 저장됩니다. </>}
        {missingLevelStudents.length > 0 && <>단계 미설정·형식 오류 {missingLevelStudents.length}명: 해당 학생의 ‘수정’에서 PK001·GK003·GR101 형식으로 단계를 입력해 주세요.</>}
      </p>}

      <div className="card" style={{ marginBottom: 14, padding: 12, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <input aria-label="학생 검색" value={search} onChange={e => setSearch(e.target.value)} placeholder="이름, 학년, 반, 레벨 검색..." style={{ flex: '1 1 230px', minWidth: 0 }} />
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: '#475569', whiteSpace: 'nowrap' }}>보기 기준
          <select value={viewMode} onChange={e => setViewMode(e.target.value as typeof viewMode)} style={{ minHeight: 44, minWidth: 140, border: '1px solid #cbd5e1', borderRadius: 9, padding: '0 10px', color: '#334155', background: 'white' }}>
            <option value="level">단계별</option><option value="name">가나다순</option><option value="grade">학년별</option>
          </select>
        </label>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' as React.CSSProperties['WebkitOverflowScrolling'], touchAction: 'auto', display: 'block' }}>
          <table style={{ touchAction: 'auto', display: 'table', width: '100%', minWidth: 'fit-content' }}>
            <thead>
              <tr>
                <th>번호</th>
                <th>학생</th>
                <th>학년</th>
                <th>단계</th>
                <th>진도</th>
                <th>수업 요일</th>
                <th>시간</th>
                <th>반</th>
                <th>달러</th>
                <th>비밀번호</th>
                <th>QR</th>
                <th>관리</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s, index) => {
                const group = groupLabel(s);
                const previousGroup = index > 0 ? groupLabel(filtered[index - 1]) : null;
                return <Fragment key={s.id}>
                  {group && group !== previousGroup && <tr><th colSpan={12} scope="rowgroup" style={{ background: '#eef2ff', color: '#312e81', textAlign: 'left', padding: '11px 16px', fontSize: 13 }}>{group} · {groupCounts.get(group)}명</th></tr>}
                <tr>
                  <td><span style={{ display: 'inline-block', padding: '5px 8px', borderRadius: 8, background: levelNumbers.has(s.id) ? '#eef2ff' : '#fffbeb', color: levelNumbers.has(s.id) ? '#3730a3' : '#92400e', fontSize: 12, fontWeight: 800, whiteSpace: 'nowrap' }}>{levelNumbers.get(s.id) || proposedNumbers.get(s.id) || '–'}</span>{!levelNumbers.has(s.id) && proposedNumbers.has(s.id) && <small style={{ display: 'block', color: '#92400e' }}>미확정</small>}{!proposedNumbers.has(s.id) && <button type="button" onClick={() => setModal(s)} style={{ display: 'block', marginTop: 4, padding: '4px 7px', border: '1px solid #fcd34d', borderRadius: 6, background: '#fffbeb', color: '#92400e', fontSize: 11, cursor: 'pointer' }}>단계 입력</button>}</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#dbeafe', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#1e40af', flexShrink: 0 }}>{s.name[0]}</div>
                      <span style={{ fontWeight: 600 }}>{s.name}</span>
                    </div>
                  </td>
                  <td><span style={{ background: '#f1f5f9', padding: '3px 8px', borderRadius: 6, fontSize: 12 }}>{s.grade}</span></td>
                  <td><span style={{ fontSize: 12, color: '#64748b' }}>{s.level || '-'}</span></td>
                  <td><span style={{ fontSize: 12, color: '#64748b' }}>{s.progress || '-'}</span></td>
                  <td>
                    <div style={{ display: 'flex', gap: 3 }}>
                      {(s.scheduleDays || []).length > 0
                        ? (s.scheduleDays || []).map(d => (
                          <span key={d} style={{ background: '#eff0ff', color: '#6366f1', padding: '2px 6px', borderRadius: 5, fontSize: 11, fontWeight: 600 }}>
                            {DAY_LABELS[d as keyof typeof DAY_LABELS] || d}
                          </span>
                        ))
                        : <span style={{ color: '#94a3b8', fontSize: 12 }}>미설정</span>
                      }
                    </div>
                  </td>
                  <td style={{ fontSize: 11, color: '#64748b' }}>
                    {s.scheduleTimes && Object.keys(s.scheduleTimes).length > 0
                      ? (s.scheduleDays || []).map(d => s.scheduleTimes![d] ? (
                        <div key={d} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                          <span style={{ fontWeight: 700, color: '#6366f1', minWidth: 14 }}>{DAY_LABELS[d as keyof typeof DAY_LABELS]}</span>
                          <span>{s.scheduleTimes![d]}</span>
                        </div>
                      ) : null)
                      : (s.scheduleTime || '-')}
                  </td>
                  <td><span className="badge badge-blue">{s.classGroup}</span></td>
                  <td><span style={{ fontWeight: 800, color: '#7c3aed' }}>${s.dollars}</span></td>
                  <td>
                    {editPinId === s.id ? (
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                        <input
                          type="text" value={editPinValue} maxLength={4}
                          onChange={e => setEditPinValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
                          style={{ width: 56, textAlign: 'center', fontFamily: 'monospace', fontSize: 15, padding: '4px 6px', borderRadius: 6, border: '1.5px solid #6366f1' }}
                          autoFocus
                          onKeyDown={e => {
                            if (e.key === 'Enter') { dispatch({ type: 'UPDATE_STUDENT', payload: { ...s, pin: editPinValue || '1111' } }); setEditPinId(null); }
                            if (e.key === 'Escape') setEditPinId(null);
                          }}
                        />
                        <button onClick={() => { dispatch({ type: 'UPDATE_STUDENT', payload: { ...s, pin: editPinValue || '1111' } }); setEditPinId(null); }} style={{ background: '#d1fae5', border: 'none', cursor: 'pointer', padding: '5px 7px', borderRadius: 6, fontSize: 12, fontWeight: 700, color: '#15803d', minHeight: 'unset' }}>✓</button>
                        <button onClick={() => setEditPinId(null)} style={{ background: '#fee2e2', border: 'none', cursor: 'pointer', padding: '5px 7px', borderRadius: 6, fontSize: 12, fontWeight: 700, color: '#991b1b', minHeight: 'unset' }}>✕</button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span style={{ fontFamily: 'monospace', fontSize: 14, color: '#475569', letterSpacing: 2 }}>{s.pin || '1111'}</span>
                        <button onClick={() => { setEditPinId(s.id); setEditPinValue(s.pin || '1111'); }} style={{ background: '#eff0ff', border: 'none', cursor: 'pointer', padding: '4px 6px', borderRadius: 6, minHeight: 'unset' }}>
                          <KeyRound size={11} color="#6366f1" />
                        </button>
                      </div>
                    )}
                  </td>
                  <td>
                    <button onClick={() => setQrStudent(s)} style={{ background: '#eff0ff', border: 'none', cursor: 'pointer', padding: '6px 8px', borderRadius: 6, display: 'flex', alignItems: 'center' }}>
                      <QrCode size={13} color="#6366f1" />
                    </button>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button onClick={() => setModal(s)} style={{ background: '#eff6ff', border: 'none', cursor: 'pointer', padding: '6px 8px', borderRadius: 6 }}><Edit2 size={13} color="#3b82f6" /></button>
                      <button onClick={() => del(s)} style={{ background: '#fef2f2', border: 'none', cursor: 'pointer', padding: '6px 8px', borderRadius: 6 }}><Trash2 size={13} color="#ef4444" /></button>
                    </div>
                  </td>
                </tr>
                </Fragment>;
              })}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && <div style={{ padding: 40, textAlign: 'center', color: '#94a3b8' }}>검색 결과 없음</div>}
      </div>

      {modal !== false && <StudentModal student={modal} onSave={save} onClose={() => setModal(false)} />}
      {showUpload && <ExcelUploadModal existingStudents={state.students} onImport={importStudents} onUpdateLevels={updateStudentLevels} onClose={() => setShowUpload(false)} />}
      {qrStudent && <StudentQRModal student={qrStudent} onClose={() => setQrStudent(null)} />}
    </div>
  );
}
