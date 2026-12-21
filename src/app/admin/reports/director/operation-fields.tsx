import { operationCountFields, operationNoteFields, type ReportOperations } from '@/lib/director-report';
import styles from './reports.module.css';

export function OperationCounts({ value, onChange }: { value: ReportOperations; onChange: (value: ReportOperations) => void }) {
  return <section className={styles.formSection}>
    <h3>운영 현황</h3><p>첫 장에 들어갈 인원을 입력하세요. 총 인원은 미리보기에서 자동으로 집계됩니다.</p>
    <div className={styles.operationCountInputs}>{operationCountFields.map(field => <label key={field.key}>{field.label}
      <input type="number" min={0} max={9999} step={1} value={value[field.key] ?? ''} onChange={event => onChange({ ...value, [field.key]: event.target.value === '' ? null : Number(event.target.value) })} placeholder="미입력" />
    </label>)}</div>
  </section>;
}

export function OperationNotes({ value, onChange }: { value: ReportOperations; onChange: (value: ReportOperations) => void }) {
  return <div className={styles.operationNoteInputs}>{operationNoteFields.map(field => <label key={field.key} className={styles.field}>{field.label}
    <textarea rows={3} maxLength={field.maxLength} value={value[field.key]} onChange={event => onChange({ ...value, [field.key]: event.target.value })} placeholder={field.placeholder} />
  </label>)}</div>;
}
