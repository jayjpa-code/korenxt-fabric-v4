export type Decimal = string | null;
export type AccountKind = 'savings' | 'loans';

export interface Bank {
  id: string;
  name: string;
  locale: string;
  currency: string;
  timeZone: string;
  logoAvailable: boolean;
  appearance: { primary: string; interactive: string; canvas: string };
}

export interface CustomerProfile {
  displayName: string | null;
  accountNo: string | null;
  active: boolean | null;
  memberSince: string | null;
  maskedEmail: string | null;
  maskedMobile: string | null;
  kycVerified: boolean;
}

export interface Account {
  id: number;
  accountNo: string | null;
  productName: string | null;
  status: string | null;
  currency: string | null;
}

export interface SavingsSummary extends Account {
  accountBalance: Decimal;
  availableBalance: Decimal;
}

export interface LoanSummary extends Account {
  loanBalance: Decimal;
  amountPaid: Decimal;
}

export interface SavingsDetail extends Account {
  balance: Decimal;
  availableBalance: Decimal;
}

export interface LoanDetail extends Account {
  totalOutstanding: Decimal;
  nextDueDate: string | null;
  nextDueAmount: Decimal;
}

export interface Transaction {
  id: number;
  type: string | null;
  date: string | null;
  amount: Decimal;
  currency: string | null;
}

export interface HistoryPage {
  content: Transaction[];
  totalPages: number;
}

export interface LoginChallenge {
  challengeToken: string;
  sentTo: string;
}

export class CustomerError extends Error {
  constructor(readonly status: number) {
    super('The customer request could not be completed.');
  }
}

let fallbackDevice: string | undefined;
function deviceReference() {
  const key = 'fabon-device-reference';
  try {
    const saved = localStorage.getItem(key);
    if (saved && /^[a-f\d-]{36}$/i.test(saved)) return saved;
    const created = crypto.randomUUID();
    localStorage.setItem(key, created);
    return created;
  } catch {
    return fallbackDevice ??= crypto.randomUUID();
  }
}

const DECIMAL_FIELDS = new Set(['accountBalance', 'availableBalance', 'loanBalance', 'amountPaid',
  'balance', 'totalOutstanding', 'nextDueAmount', 'amount']);

type WithSource = (text: string, visit: (key: string, value: unknown, context?: { source?: string }) => unknown) => unknown;

export function decodeCustomerJson(text: string): unknown {
  return (JSON.parse as WithSource)(text, (key, value, context) => {
    if (DECIMAL_FIELDS.has(key) && typeof value === 'number') {
      return context?.source ?? (Number.isSafeInteger(value) ? String(value) : null);
    }
    return value;
  });
}

async function call<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch('/api/v1' + path, {
    ...options,
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json',
      'X-Device-Fingerprint': deviceReference(),
      ...(options?.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (!response.ok) throw new CustomerError(response.status);
  if (response.status === 204) return undefined as T;
  return decodeCustomerJson(await response.text()) as T;
}

let refresh: Promise<unknown> | undefined;
function refreshSession() {
  if (!refresh) {
    refresh = call('/authentication/refresh', { method: 'POST' }).finally(() => { refresh = undefined; });
  }
  return refresh;
}

export async function customerRead<T>(path: string, signal?: AbortSignal): Promise<T> {
  try {
    return await call<T>(path, { signal });
  } catch (error) {
    if (!(error instanceof CustomerError) || error.status !== 401) throw error;
    await refreshSession();
    return call<T>(path, { signal });
  }
}

export function signIn(email: string, password: string) {
  return call<LoginChallenge>('/authentication/login', { method: 'POST', body: JSON.stringify({ email, password }) });
}

export function verifyCode(challengeToken: string, token: string) {
  return call('/authentication/2fa', { method: 'POST', body: JSON.stringify({ challengeToken, token }) });
}

export async function signOut() {
  try {
    await call('/authentication/logout', { method: 'POST' });
  } catch (error) {
    if (!(error instanceof CustomerError) || error.status !== 401) throw error;
    await refreshSession();
    await call('/authentication/logout', { method: 'POST' });
  }
}
