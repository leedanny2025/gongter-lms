'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PurchaseRequest } from '@/lib/types';
import { useStore } from '@/lib/store';
import styles from './purchase-request-board.module.css';

const labels: Record<PurchaseRequest['status'], string> = { pending: '신청 접수', approved: '승인 완료', delivered: '승인 완료', rejected: '반려', cancelled: '학생 취소', refunded: '구매 취소 · 환급' };

export default function PurchaseRequestBoard() {
  const { state, refresh } = useStore();
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [costs, setCosts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [historyPage, setHistoryPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const response = await fetch('/api/purchase-requests?view=admin', { cache: 'no-store' });
    if (!response.ok) { setMessage('요청 목록을 불러오지 못했습니다.'); return; }
    setRequests((await response.json()).requests);
  }, []);
  useEffect(() => { const initial = setTimeout(() => void load(), 0); const timer = setInterval(() => void load(), 15000); return () => { clearTimeout(initial); clearInterval(timer); }; }, [load]);

  async function review(request: PurchaseRequest, action: 'approve' | 'reject') {
    setBusy(request.id); setMessage('');
    try {
      const response = await fetch('/api/purchase-requests', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id: request.id, approvedCost: costs[request.id] ?? request.cost }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '처리하지 못했습니다.');
      setMessage(action === 'approve' ? `${request.studentName}의 구매를 승인하고 달러를 차감했습니다.` : `${request.studentName}의 요청을 반려했습니다.`);
      await load();
      await refresh();
      setSelectedId(null);
    } catch (error) { setMessage(error instanceof Error ? error.message : '다시 시도해 주세요.'); }
    finally { setBusy(''); }
  }

  const pending = requests.filter(r => r.status === 'pending');
  const history = requests.filter(r => r.status !== 'pending')
    .sort((a, b) => (b.reviewedAt || b.requestedAt).localeCompare(a.reviewedAt || a.requestedAt));
  const historyPageCount = Math.ceil(history.length / 4);
  const currentHistoryPage = Math.min(historyPage, Math.max(0, historyPageCount - 1));
  const visibleHistory = history.slice(currentHistoryPage * 4, currentHistoryPage * 4 + 4);
  const selectedRequest = requests.find(request => request.id === selectedId && request.status === 'pending');

  function requestRow(request: PurchaseRequest) {
    return <button type="button" key={request.id} className={styles.activeRow} onClick={() => setSelectedId(request.id)} aria-haspopup="dialog" aria-label={`${request.studentName} ${request.itemName} ${labels[request.status]} 상세 보기`}>
      <strong>{request.studentName}</strong><span>{request.itemName} · {request.quantity}개</span><b data-status={request.status}>{labels[request.status]}</b><small>상세 보기 ↗</small>
    </button>;
  }

  function requestCard(request: PurchaseRequest) {
    const student = state.students.find(s => s.id === request.studentId);
    return <article className={styles.request}>
      <div className={styles.requestInfo}>
        <div className={styles.requestTitle}><strong>{request.studentName}</strong><span>보유 ${student?.dollars ?? '—'}</span><b data-status={request.status}>{labels[request.status]}</b></div>
        <p>{request.itemName} · {request.quantity}개 · ${request.approvedCost ?? request.cost}</p>
        {request.note && <p className={styles.note}>신청 메모: {request.note}</p>}
        <small>{new Date(request.requestedAt).toLocaleString('ko-KR')} 신청</small>
      </div>
      {request.status === 'pending' && <div className={styles.actions}>
        <label>최종 금액 <input aria-label={`${request.studentName} 최종 달러 금액`} type="number" min="1" step="1" value={costs[request.id] ?? String(request.cost)} onChange={e => setCosts({ ...costs, [request.id]: e.target.value })} /></label>
        <button type="button" disabled={!!busy} className={styles.primary} onClick={() => void review(request, 'approve')}>구매 승인</button>
        <button type="button" disabled={!!busy} className={styles.secondary} onClick={() => void review(request, 'reject')}>반려</button>
      </div>}
    </article>;
  }

  return <section className={`card ${styles.board}`} aria-label="학생 구매 신청서">
    <div className={styles.header}><div><h2>학생 구매 신청서</h2><p>신청을 승인하면 달러가 차감되고 구매가 완료됩니다.</p></div><button type="button" onClick={() => void load()} className={styles.refresh}>새로고침</button></div>
    <div className={styles.counts}><span>확인할 신청 <b>{pending.length}</b>건</span></div>
    <div className={styles.section}><h3>신청 확인</h3>{pending.length ? <div className={styles.list}>{pending.map(requestRow)}</div> : <p className={styles.empty}>새 구매 신청이 없습니다.</p>}</div>
    {history.length > 0 && <div className={styles.section}>
      <div className={styles.historyHeader}><h3>구매 신청 완료 내역 <span>{history.length}건</span></h3><span>한 번에 최대 4건</span></div>
      <div className={styles.list}>{visibleHistory.map(request => <div key={request.id} className={styles.finishedRow}><strong>{request.studentName}</strong><span>{request.itemName} · {request.quantity}개</span><small>{new Date(request.reviewedAt || request.requestedAt).toLocaleDateString('ko-KR')}</small><b>{labels[request.status]}</b></div>)}</div>
      {historyPageCount > 1 && <nav className={styles.historyPager} aria-label="구매 신청 완료 내역 페이지">
        <button type="button" disabled={currentHistoryPage === 0} onClick={() => setHistoryPage(currentHistoryPage - 1)}>이전</button>
        <span aria-live="polite">{currentHistoryPage + 1} / {historyPageCount}</span>
        <button type="button" disabled={currentHistoryPage === historyPageCount - 1} onClick={() => setHistoryPage(currentHistoryPage + 1)}>다음</button>
      </nav>}
    </div>}
    {message && <p role="status" className={styles.message}>{message}</p>}
    {selectedRequest && <div className={styles.overlay} onClick={() => setSelectedId(null)}><div className={styles.dialog} role="dialog" aria-modal="true" aria-label={`${selectedRequest.studentName} 구매 신청 상세`} onClick={event => event.stopPropagation()}><div className={styles.dialogHeader}><strong>구매 신청 상세</strong><button type="button" aria-label="닫기" onClick={() => setSelectedId(null)}>×</button></div>{requestCard(selectedRequest)}</div></div>}
  </section>;
}
