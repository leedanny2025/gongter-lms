import assert from 'node:assert/strict';
import { createPurchaseRequest, reviewPurchaseRequest, PurchaseRequestError } from '../src/lib/purchase-requests.ts';

const now = '2026-10-06T00:00:00.000Z';
const original = {
  students: { s12345: { id: 's12345', name: '테스트 학생', dollars: 20 } },
  shopItems: { pencil: { id: 'pencil', name: '연필', cost: 3 } },
  purchases: {},
};
const requested = createPurchaseRequest(original, 's12345', { itemId: 'pencil', quantity: 2, cost: 1 }, 'req-1', now);
assert.equal(requested.purchaseRequests['req-1'].cost, 6, 'catalog price comes from database');
assert.equal(requested.students.s12345.dollars, 20, 'request does not deduct dollars');

const approved = reviewPurchaseRequest(requested, 'req-1', 'approve', null, 5, now);
assert.equal(approved.students.s12345.dollars, 15);
assert.equal(approved.purchases['request-req-1'].cost, 5);
assert.equal(approved.purchaseRequests['req-1'].status, 'approved');
assert.throws(() => reviewPurchaseRequest(approved, 'req-1', 'approve', null, 5, now), error => error instanceof PurchaseRequestError && error.status === 409);
const refunded = reviewPurchaseRequest(approved, 'req-1', 'revoke', null, 0, now);
assert.equal(refunded.students.s12345.dollars, 20);
assert.equal(refunded.purchaseRequests['req-1'].status, 'refunded');
assert.equal(refunded.purchases['request-req-1'], undefined);
assert.throws(() => reviewPurchaseRequest(refunded, 'req-1', 'revoke', null, 0, now), error => error instanceof PurchaseRequestError && error.status === 409);

const direct = createPurchaseRequest(original, 's12345', { itemId: 'direct', itemName: '간식', cost: 8, quantity: 1 }, 'req-2', now);
assert.throws(() => reviewPurchaseRequest(direct, 'req-2', 'cancel', 's-other', 0, now), error => error instanceof PurchaseRequestError && error.status === 403);
assert.equal(reviewPurchaseRequest(direct, 'req-2', 'cancel', 's12345', 0, now).students.s12345.dollars, 20);
assert.equal(reviewPurchaseRequest(direct, 'req-2', 'reject', null, 0, now).purchaseRequests['req-2'].status, 'rejected');
assert.throws(() => reviewPurchaseRequest(direct, 'req-2', 'approve', null, 21, now), error => error instanceof PurchaseRequestError && error.status === 409);
console.log('purchase request tests passed');
