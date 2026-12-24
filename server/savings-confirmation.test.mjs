import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchesSavingsPosting } from '../web/savings-confirmation.ts';

const intent = { accountId: 3, currency: 'PHP', date: '2026-12-23', amount: '90071992547409.9300', paymentTypeId: 4 };
const transaction = { id: 18, date: intent.date, amount: '90071992547409.930000', type: 'Deposit', paymentTypeId: 4 };
const account = { id: 3, currency: 'PHP', transactions: [transaction] };

test('savings confirmation preserves the exact native intent and decimal scale', () => {
  assert.equal(matchesSavingsPosting(account, 'deposit', 18, intent), true);
  assert.equal(matchesSavingsPosting(account, 'withdrawal', 18, intent), false);
  assert.equal(matchesSavingsPosting(account, 'deposit', 19, intent), false);
  assert.equal(matchesSavingsPosting({ ...account, id: 2 }, 'deposit', 18, intent), false);
  assert.equal(matchesSavingsPosting({ ...account, currency: 'USD' }, 'deposit', 18, intent), false);
  for (const difference of [
    { amount: '90071992547409.940000' },
    { amount: 90071992547409.93 },
    { date: '2026-12-22' },
    { paymentTypeId: undefined },
    { paymentTypeId: 7 },
  ]) {
    const readback = { ...account, transactions: [{ ...transaction, ...difference }] };
    assert.equal(matchesSavingsPosting(readback, 'deposit', 18, intent), false);
  }
});
