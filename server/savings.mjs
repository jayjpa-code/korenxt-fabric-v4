import { ApiError } from './fineract.mjs';

const paymentReferences = ['accountNumber', 'checkNumber', 'routingCode', 'receiptNumber', 'bankNumber'];
const inputFields = new Set(['transactionDate', 'transactionAmount', 'paymentTypeId', 'note', ...paymentReferences]);
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export function parseSavingsTransaction(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
    || Object.keys(input).some(field => !inputFields.has(field))) {
    throw new ApiError(400, 'The savings transaction includes unsupported fields.');
  }
  const { transactionDate, transactionAmount, paymentTypeId, note } = input;
  if (typeof transactionDate !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(transactionDate)) {
    throw new ApiError(400, 'Enter a transaction date in YYYY-MM-DD format.');
  }
  const date = new Date(`${transactionDate}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== transactionDate) {
    throw new ApiError(400, 'Enter a valid transaction date.');
  }
  if (typeof transactionAmount !== 'string' || transactionAmount.length > 64
    || !/^\d+(?:\.\d+)?$/.test(transactionAmount) || !/[1-9]/.test(transactionAmount)) {
    throw new ApiError(400, 'Enter a positive transaction amount as a decimal.');
  }
  if (!Number.isSafeInteger(paymentTypeId) || paymentTypeId < 1 || paymentTypeId > 2_147_483_647) {
    throw new ApiError(400, 'Select a valid payment type.');
  }
  for (const field of paymentReferences) {
    const value = input[field];
    if (value !== undefined && (typeof value !== 'string' || value.length > 50)) {
      throw new ApiError(400, 'Payment references must be text of at most 50 characters.');
    }
  }
  if (note !== undefined && (typeof note !== 'string' || note.length > 1000)) {
    throw new ApiError(400, 'The transaction note must be text of at most 1000 characters.');
  }
  return input;
}

export function parseSavingsIdempotencyKey(value) {
  if (typeof value !== 'string' || !uuid.test(value)) {
    throw new ApiError(400, 'Supply a valid Idempotency-Key UUID for this transaction.');
  }
  return value;
}
