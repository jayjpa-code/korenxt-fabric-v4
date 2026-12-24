import type { Account, SavingsAction } from './api';

export interface SavingsIntent {
  accountId: number;
  currency: string;
  date: string;
  amount: string;
  paymentTypeId: number;
}

function decimalValue(value: string | number | null) {
  if (typeof value !== 'string' || !/^\d+(?:\.\d+)?$/.test(value)) return null;
  const [whole, fraction = ''] = value.split('.');
  return whole.replace(/^0+(?=\d)/, '') + '.' + fraction.replace(/0+$/, '');
}

export function matchesSavingsPosting(
  account: Account, action: SavingsAction, nativeId: number, expected: SavingsIntent,
) {
  if (account.id !== expected.accountId || account.currency !== expected.currency) return false;
  const amount = decimalValue(expected.amount);
  const transaction = account.transactions?.find(entry => entry.id === nativeId);
  return Boolean(transaction
    && transaction.type.toLowerCase() === action
    && transaction.date === expected.date
    && transaction.paymentTypeId === expected.paymentTypeId
    && amount !== null
    && decimalValue(transaction.amount) === amount);
}
