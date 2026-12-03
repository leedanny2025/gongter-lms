'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ShoppingBag } from 'lucide-react';
import { useStore } from '@/lib/store';
import type { PurchaseRequest } from '@/lib/types';
import styles from './shop.module.css';

const card: React.CSSProperties = { background: 'white', borderRadius: 18, padding: 20, boxShadow: '0 2px 10px rgba(15,23,42,.06)' };
const field: React.CSSProperties = { width: '100%', minHeight: 44, border: '1px solid #cbd5e1', borderRadius: 10, padding: '10px 12px', fontSize: 16, boxSizing: 'border-box' };
const labels: Record<PurchaseRequest['status'], string> = { pending: '선생님 확인 중', approved: '구매 승인 완료', delivered: '구매 승인 완료', rejected: '신청 반려', cancelled: '신청 취소', refunded: '구매 취소 · 환급' };
const statusIcons: Record<PurchaseRequest['status'], string> = { pending: '📝', approved: '🎉', delivered: '🎉', rejected: '💭', cancelled: '↩️', refunded: '💸' };
const statusMessages: Record<PurchaseRequest['status'], string> = {
  pending: '신청서가 도착했어요. 선생님이 확인하고 있어요!',
  approved: '구매가 승인됐어요!',
  delivered: '구매가 승인됐어요!',
  rejected: '이번 신청은 반려됐어요. 선생님께 물어보세요.',
  cancelled: '내가 신청을 취소했어요.',
  refunded: '구매가 취소되고 달러가 돌아왔어요.',
};
const formatDate = (value: string) => new Date(value).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

function OrderCard({ request, index, count, onOpen, onCancel, busy }: { request: PurchaseRequest; index: number; count: number; onOpen?: () => void; onCancel?: () => void; busy?: boolean }) {
  const progress = request.status === 'pending' ? 1 : request.status === 'approved' || request.status === 'delivered' ? 2 : 0;
  return <article data-status={request.status} className={styles.order} aria-label={`${request.itemName}, ${labels[request.status]}`}
    role={onOpen ? 'button' : undefined} tabIndex={onOpen ? 0 : undefined} aria-haspopup={onOpen ? 'dialog' : undefined}
    onClick={onOpen} onKeyDown={onOpen ? event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen(); } } : undefined}>
    <div className={styles.orderTop}><span>ORDER CARD <b>{String(index + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}</b></span><b className={styles.status}>{labels[request.status]}</b></div>
    <div className={styles.orderHero}><span className={styles.itemIcon} aria-hidden="true">{statusIcons[request.status]}</span><div><small>내가 신청한 물품</small><h3>{request.itemName}</h3><p>{request.quantity}개 · {formatDate(request.requestedAt)} 신청</p></div></div>
    <div className={styles.cardMessage}>{statusMessages[request.status]}</div>
    {progress > 0 && <div className={styles.steps} aria-label={`구매 진행 상태: ${labels[request.status]}`}><span data-done={progress >= 1}><i>{progress >= 1 ? '✓' : '·'}</i>신청</span><span data-done={progress >= 2}><i>{progress >= 2 ? '✓' : '·'}</i>승인</span></div>}
    <div className={styles.orderFooter}><div><small>{request.approvedCost != null ? '승인된 금액' : '신청한 금액'}</small><strong>${request.approvedCost ?? request.cost}</strong></div>{request.approvedCost != null && request.approvedCost !== request.cost && <span>처음 신청 ${request.cost}</span>}</div>
    {request.note && <p className={styles.note}>💌 내 메모 · {request.note}</p>}
    {onOpen && <span className={styles.openHint}>자세히 보기 ↗</span>}
    {request.status === 'pending' && onCancel && <button type="button" disabled={busy} onClick={onCancel} className={styles.cancel}>신청 취소</button>}
  </article>;
}

export default function StudentShopPage() {
  const { id } = useParams<{ id: string }>();
  const { state, refresh } = useStore();
  const student = state.students.find(s => s.id === id);
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [selected, setSelected] = useState('direct');
  const [itemName, setItemName] = useState('');
  const [cost, setCost] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [needsLogin, setNeedsLogin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [openRequestId, setOpenRequestId] = useState<string | null>(null);
  const historyRef = useRef<HTMLElement>(null);
  const cardsRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const response = await fetch(`/api/purchase-requests?studentId=${encodeURIComponent(id)}`, { cache: 'no-store' });
    if (response.status === 401) { setNeedsLogin(true); setLoading(false); return; }
    if (!response.ok) { setMessage('요청 내역을 불러오지 못했어요.'); setLoading(false); return; }
    setNeedsLogin(false);
    setRequests((await response.json()).requests);
    setLoading(false);
  }, [id]);
  useEffect(() => { const initial = setTimeout(() => void load(), 0); const timer = setInterval(() => void load(), 15000); return () => { clearTimeout(initial); clearInterval(timer); }; }, [load]);

  const item = state.shopItems.find(i => i.id === selected);
  const total = (selected === 'direct' ? Number(cost) : item?.cost || 0) * quantity;

  async function send(action: 'request' | 'cancel', requestId?: string) {
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/purchase-requests', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action === 'request' ? { action, studentId: id, itemId: selected, itemName, cost, quantity, note } : { action, studentId: id, id: requestId }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || '저장하지 못했어요.');
      setMessage(action === 'request' ? '구매 신청서가 접수됐어요. 아래 구매 내역에서 상태를 확인해 주세요.' : '요청을 취소했어요.');
      if (action === 'request') { setItemName(''); setCost(''); setNote(''); setQuantity(1); }
      if (action === 'cancel') setOpenRequestId(null);
      await load();
      await refresh();
      if (action === 'request') historyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (error) { setMessage(error instanceof Error ? error.message : '다시 시도해 주세요.'); }
    finally { setBusy(false); }
  }

  const activeRequests = requests.filter(request => request.status === 'pending');
  const finishedRequests = requests.filter(request => request.status !== 'pending');
  const openRequest = activeRequests.find(request => request.id === openRequestId);

  return <div style={{ display: 'grid', gap: 16, maxWidth: 650, margin: '0 auto' }}>
    <div style={card}>
      <h1 style={{ margin: '0 0 6px', fontSize: 21, display: 'flex', alignItems: 'center', gap: 8 }}><ShoppingBag size={23} color="#4f46e5" /> 새 구매 신청</h1>
      <p style={{ margin: '0 0 18px', color: '#64748b', fontSize: 14 }}>보유 달러 <strong style={{ color: '#4f46e5' }}>${student?.dollars ?? 0}</strong> · 관리자 승인 후 차감돼요.</p>
      {requests.length > 0 && <button type="button" className={styles.historyShortcut} onClick={() => historyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>내 구매 내역 {requests.length}건 · 확인 대기 {activeRequests.length}건 · 진행 완료 {finishedRequests.length}건 ↓</button>}
      {needsLogin ? <p style={{ color: '#b91c1c' }}>학생 로그인이 필요해요. <Link href="/student">학생 로그인으로 이동</Link></p> : <>
        <label style={{ display: 'block', fontWeight: 700, marginBottom: 7 }}>구매할 물품</label>
        <select value={selected} onChange={e => setSelected(e.target.value)} style={field}>
          <option value="direct">직접 입력</option>
          {state.shopItems.map(i => <option key={i.id} value={i.id}>{i.name} · ${i.cost}</option>)}
        </select>
        {selected === 'direct' && <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
          <input aria-label="물품 이름" placeholder="물품 이름" value={itemName} maxLength={80} onChange={e => setItemName(e.target.value)} style={field} />
          <input aria-label="예상 달러 가격" placeholder="예상 달러 가격" type="number" min="1" step="1" value={cost} onChange={e => setCost(e.target.value)} style={field} />
        </div>}
        <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: '110px 1fr', gap: 10 }}>
          <label style={{ fontWeight: 700, alignSelf: 'center' }}>수량</label>
          <input aria-label="수량" type="number" min="1" max="20" step="1" value={quantity} onChange={e => setQuantity(Number(e.target.value))} style={field} />
        </div>
        <input aria-label="요청 메모" placeholder="메모 (선택)" value={note} maxLength={200} onChange={e => setNote(e.target.value)} style={{ ...field, marginTop: 12 }} />
        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span style={{ fontWeight: 800, color: '#334155' }}>예상 합계 ${Number.isFinite(total) ? total : 0}</span>
          <button disabled={busy || !Number.isSafeInteger(total) || total < 1 || (selected === 'direct' && !itemName.trim())} onClick={() => void send('request')}
            style={{ border: 0, borderRadius: 10, background: '#4f46e5', color: 'white', padding: '12px 18px', fontWeight: 800, opacity: busy ? .5 : 1 }}>구매 요청</button>
        </div>
      </>}
      {message && <p role="status" style={{ margin: '12px 0 0', color: '#4f46e5', fontSize: 14 }}>{message}</p>}
    </div>
    <section ref={historyRef} className={styles.historySection} aria-label="내 구매 내역">
      <div className={styles.historyHeader}><div><span className={styles.eyebrow}>MY ORDER CARDS ✦</span><h2>진행 중인 구매</h2><p>카드를 누르면 신청 내용을 자세히 볼 수 있어요.</p></div><div className={styles.headerActions}><button type="button" onClick={() => void load()} className={styles.refresh}>새로고침</button>{activeRequests.length > 1 && <div className={styles.cardControls}><button type="button" aria-label="이전 구매 카드" onClick={() => cardsRef.current?.scrollBy({ left: -320, behavior: 'smooth' })}>←</button><button type="button" aria-label="다음 구매 카드" onClick={() => cardsRef.current?.scrollBy({ left: 320, behavior: 'smooth' })}>→</button></div>}</div></div>
      {needsLogin ? <p className={styles.empty}>로그인하면 내 구매 내역을 볼 수 있어요.</p> : loading ? <p className={styles.empty}>구매 내역을 불러오는 중이에요.</p> : activeRequests.length === 0 ? <div className={styles.emptyCard}><span aria-hidden="true">🎁</span><strong>지금 진행 중인 신청이 없어요!</strong><p>위에서 구매 신청을 하면 여기에 카드가 생겨요.</p><div aria-hidden="true">📝 신청 <i /> 🎉 승인 완료</div></div> : <div ref={cardsRef} className={styles.orders} aria-label="진행 중인 구매 카드 목록">{activeRequests.map((request, index) => <OrderCard key={request.id} request={request} index={index} count={activeRequests.length} onOpen={() => setOpenRequestId(request.id)} />)}</div>}
      {activeRequests.length > 1 && <p className={styles.swipeHint}>← 좌우로 넘겨서 다른 구매 카드 보기 →</p>}
      {!needsLogin && finishedRequests.length > 0 && <div className={styles.finished}><h3>진행 완료 <span>{finishedRequests.length}건</span></h3><div className={styles.finishedList}>{finishedRequests.map(request => <div key={request.id} className={styles.finishedRow}><span aria-hidden="true">{statusIcons[request.status]}</span><strong>{request.itemName}</strong><small>{formatDate(request.reviewedAt || request.requestedAt)}</small><b>{labels[request.status]}</b></div>)}</div></div>}
    </section>
    {openRequest && <div className={styles.overlay} onClick={() => setOpenRequestId(null)}><div className={styles.dialog} role="dialog" aria-modal="true" aria-label={`${openRequest.itemName} 구매 신청 상세`} onClick={event => event.stopPropagation()}><div className={styles.dialogHeader}><strong>구매 신청 상세</strong><button type="button" aria-label="닫기" onClick={() => setOpenRequestId(null)}>×</button></div><OrderCard request={openRequest} index={activeRequests.findIndex(request => request.id === openRequest.id)} count={activeRequests.length} onCancel={openRequest.status === 'pending' ? () => void send('cancel', openRequest.id) : undefined} busy={busy} /></div></div>}
  </div>;
}
