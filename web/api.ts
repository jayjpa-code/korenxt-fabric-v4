export type Mode = 'preview' | 'connected';
export type AccountKind = 'savings' | 'loans';
export type SavingsAction = 'deposit' | 'withdrawal';

export interface BankProfile {
  id: string;
  name: string;
  locale: string;
  currency: string;
  timeZone: string;
  logoAvailable?: boolean;
  appearance?: { primary?: string; interactive?: string; canvas?: string };
}

export interface StaffUser {
  name: string;
  role: string;
  savingsActions?: SavingsAction[];
  savingsWritesEnabled?: boolean;
}

export interface Session {
  mode: Mode;
  profile: BankProfile;
  user: StaffUser | null;
  build?: string;
}

export interface Client {
  id: number;
  displayName: string;
  accountNo: string;
  officeName: string;
  status: string;
}

export interface Transaction {
  id: number;
  paymentTypeId?: number;
  date: string;
  type: string;
  amount: string | number | null;
}

export interface SavingsTransactionRecord {
  id: number;
  accountNo: string;
  transactionType: string;
  date: string;
  currency: string;
  currencyLabel: string;
  amount: string;
  runningBalance: string | null;
  reversed: boolean;
  reversal: boolean;
  note: string | null;
  paymentDetails: {
    paymentType: string | null;
    accountNumber: string | null;
    checkNumber: string | null;
    routingCode: string | null;
    receiptNumber: string | null;
    bankNumber: string | null;
  } | null;
}

export interface SavingsHistoryRecord {
  account: Account;
  history: {
    id: number;
    date: string;
    type: string;
    amount: string | null;
    runningBalance: string | null;
    externalId: string | null;
    debit: boolean;
    accrual: boolean;
    reversed: boolean;
  }[];
}

export interface Account {
  id: number;
  accountNo: string;
  productName: string;
  status: string;
  balance: string | number | null;
  currency?: string;
  transactions?: Transaction[];
}

export interface ClientRecord {
  client: Client;
  savings: Account[];
  loans: Account[];
  restricted?: { savings: boolean; loans: boolean };
}

export interface ClientProfileRecord {
  client: Client;
  general: {
    externalId: string | null;
    activationDate: string | null;
    staffName: string | null;
    groups: string[];
    clientType: string | null;
    mobileNo: string | null;
    emailAddress: string | null;
  };
}

interface ClientPortfolioAccount {
  id: number;
  accountNo: string;
  productName: string;
  status: string;
  active: boolean;
  closed: boolean;
  closedDate: string | null;
  currency: string | null;
}

export interface ClientPortfolioLoan extends ClientPortfolioAccount {
  originalLoan: string | null;
  loanBalance: string | null;
  amountPaid: string | null;
  loanType: string | null;
  inArrears: boolean;
}

export interface ClientPortfolioSavings extends ClientPortfolioAccount {
  lastActive: string | null;
  balance: string | null;
  actions: SavingsAction[];
}

export interface ClientPortfolioGroup<T> {
  rows: T[];
  restricted: boolean;
  incomplete?: boolean;
}

export interface ClientPortfolioRecord extends ClientProfileRecord {
  portfolio: {
    loans: ClientPortfolioGroup<ClientPortfolioLoan>;
    savings: ClientPortfolioGroup<ClientPortfolioSavings>;
  };
}

export interface AccountRecord {
  account: Account;
  kind: AccountKind;
}

export interface AccountGeneralField {
  label: string;
  value: string | number | null;
  format: 'text' | 'identifier' | 'date' | 'money' | 'rate' | 'decimal' | 'integer';
}

export interface SavingsGeneralRecord {
  accountNo: string;
  productName: string;
  status: string;
  holder?: string;
  holderAccountNo?: string;
  currency: string;
  overview: AccountGeneralField[] | null;
  details: AccountGeneralField[];
  performance: AccountGeneralField[] | null;
  summary: AccountGeneralField[];
}

type LoanSummaryRow = {
  label: string;
  original: string | null;
  paid: string | null;
  waived: string | null;
  writtenOff: string | null;
  outstanding: string | null;
  overdue: string | null;
  adjustments?: string;
};

export interface LoanGeneralRecord {
  accountNo: string;
  productName: string;
  status: string;
  currency: string;
  performance: AccountGeneralField[] | null;
  summary: { showCreditAdjustments: boolean; rows: LoanSummaryRow[] } | null;
  details: AccountGeneralField[];
  purpose: AccountGeneralField[] | null;
}

export class RequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: 'same-origin',
    headers: { Accept: 'application/json', ...options?.headers },
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new RequestError(response.status, data?.message || 'The request could not be completed.');
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}
