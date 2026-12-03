import type { PurchaseRecord, PurchaseRequest, ShopItem, Student } from './types';

type Snapshot = Record<string, unknown>;

export class PurchaseRequestError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

function validPositiveInt(value: unknown, max = 100000): number {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > max) throw new PurchaseRequestError('달러 금액이나 수량을 확인해 주세요.');
  return number;
}

export function createPurchaseRequest(data: Snapshot, studentId: string, input: Record<string, unknown>, id: string, now: string) {
  const students = (data.students || {}) as Record<string, Student>;
  const student = students[studentId];
  if (!student) throw new PurchaseRequestError('학생 정보를 찾을 수 없습니다.', 404);
  const quantity = validPositiveInt(input.quantity, 20);
  const itemId = typeof input.itemId === 'string' ? input.itemId : '';
  const items = (data.shopItems || {}) as Record<string, ShopItem>;
  let itemName: string;
  let total: number;
  if (itemId && itemId !== 'direct') {
    const item = items[itemId];
    if (!item) throw new PurchaseRequestError('상품을 찾을 수 없습니다. 목록을 새로고침해 주세요.');
    itemName = item.name;
    total = validPositiveInt(item.cost) * quantity;
  } else {
    itemName = typeof input.itemName === 'string' ? input.itemName.trim().slice(0, 80) : '';
    if (!itemName) throw new PurchaseRequestError('구매할 물품을 입력해 주세요.');
    total = validPositiveInt(input.cost) * quantity;
  }
  if (total > 1000000) throw new PurchaseRequestError('달러 금액이 너무 큽니다.');
  const request: PurchaseRequest = {
    id, studentId, studentName: student.name, itemId: itemId || 'direct', itemName,
    quantity, cost: total, note: typeof input.note === 'string' ? input.note.trim().slice(0, 200) : undefined,
    status: 'pending', requestedAt: now,
  };
  return { ...data, purchaseRequests: { ...(data.purchaseRequests as Record<string, PurchaseRequest> || {}), [id]: request } };
}

export function reviewPurchaseRequest(data: Snapshot, id: string, action: 'approve' | 'reject' | 'cancel' | 'revoke', actorId: string | null, approvedCost: unknown, now: string) {
  const requests = (data.purchaseRequests || {}) as Record<string, PurchaseRequest>;
  const current = requests[id];
  if (!current) throw new PurchaseRequestError('요청을 찾을 수 없습니다.', 404);
  if (action === 'revoke') {
    if (!['approved', 'delivered'].includes(current.status) || !current.purchaseId) throw new PurchaseRequestError('취소할 수 없는 구매입니다.', 409);
    const students = (data.students || {}) as Record<string, Student>;
    const student = students[current.studentId];
    const purchases = (data.purchases || {}) as Record<string, PurchaseRecord>;
    const purchase = purchases[current.purchaseId];
    if (!student || !purchase) throw new PurchaseRequestError('구매 기록을 찾을 수 없습니다.', 409);
    const nextPurchases = { ...purchases };
    delete nextPurchases[current.purchaseId];
    return { ...data,
      students: { ...students, [student.id]: { ...student, dollars: student.dollars + purchase.cost } },
      purchases: nextPurchases,
      purchaseRequests: { ...requests, [id]: { ...current, status: 'refunded', reviewedAt: now } },
    };
  }
  if (current.status !== 'pending') throw new PurchaseRequestError('이미 처리된 요청입니다.', 409);
  if (action === 'cancel' && current.studentId !== actorId) throw new PurchaseRequestError('본인의 요청만 취소할 수 있습니다.', 403);
  if (action === 'cancel' || action === 'reject') {
    return { ...data, purchaseRequests: { ...requests, [id]: { ...current, status: action === 'cancel' ? 'cancelled' : 'rejected', reviewedAt: now } } };
  }
  const cost = validPositiveInt(approvedCost);
  const students = (data.students || {}) as Record<string, Student>;
  const student = students[current.studentId];
  if (!student) throw new PurchaseRequestError('학생 정보를 찾을 수 없습니다.', 404);
  if ((Number(student.dollars) || 0) < cost) throw new PurchaseRequestError(`달러가 부족합니다. 현재 잔액 $${student.dollars}`, 409);
  const purchaseId = `request-${id}`;
  const purchases = (data.purchases || {}) as Record<string, PurchaseRecord>;
  if (purchases[purchaseId]) throw new PurchaseRequestError('이미 구매 처리된 요청입니다.', 409);
  const purchase: PurchaseRecord = { id: purchaseId, studentId: student.id, studentName: student.name,
    itemId: current.itemId, itemName: current.itemName, cost, purchasedAt: now };
  return { ...data,
    students: { ...students, [student.id]: { ...student, dollars: student.dollars - cost } },
    purchases: { ...purchases, [purchaseId]: purchase },
    purchaseRequests: { ...requests, [id]: { ...current, status: 'approved', approvedCost: cost, purchaseId, reviewedAt: now } },
  };
}
