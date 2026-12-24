const closedLoans = new Set([
  'loanStatusType.closed.written.off',
  'loanStatusType.closed.obligations.met',
  'loanStatusType.closed.reschedule.outstanding.amount',
  'loanStatusType.withdrawn.by.client',
  'loanStatusType.rejected',
]);

const closedSavings = new Set([
  'savingsAccountStatusType.withdrawn.by.applicant',
  'savingsAccountStatusType.closed',
  'savingsAccountStatusType.pre.mature.closure',
  'savingsAccountStatusType.rejected',
]);

export const clientPortfolioDecimals = new Set(['accountBalance', 'originalLoan', 'loanBalance', 'amountPaid']);

function decimal(value) {
  return typeof value === 'string' && /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value) ? value : null;
}

export function clientPortfolioRow(kind, linked, account, savingsActions = [], nativeDate) {
  const savings = kind === 'savings';
  if (savings && (account.depositType?.value ?? linked.depositType?.value) !== 'Savings') return undefined;
  const nativeStatus = linked.status?.code ? linked.status : account.status;
  const accountNo = linked.accountNo ?? account.accountNo;
  const productName = linked.productName ?? (savings ? account.savingsProductName : account.loanProductName);
  if (typeof nativeStatus?.code !== 'string' || typeof accountNo !== 'string' || typeof productName !== 'string') return undefined;
  const closed = (savings ? closedSavings : closedLoans).has(nativeStatus.code);
  const active = !closed && nativeStatus.active === true;
  const currency = linked.currency?.code ?? account.currency?.code;
  const row = {
    id: account.id,
    accountNo,
    productName,
    status: nativeStatus.value ?? account.status?.value ?? 'Unknown',
    closed,
    active,
    closedDate: nativeDate(linked.timeline?.closedOnDate ?? account.timeline?.closedOnDate),
    currency: /^[A-Z]{3}$/.test(currency ?? '') ? currency : null,
  };
  if (savings) {
    const block = account.subStatus;
    return {
      ...row,
      lastActive: nativeDate(linked.lastActiveTransactionDate ?? account.lastActiveTransactionDate),
      balance: decimal(linked.accountBalance ?? account.summary?.accountBalance),
      actions: active && account.status?.active === true && block && !block.block ? savingsActions.filter(action => (
        (action === 'deposit' && !block.blockCredit) || (action === 'withdrawal' && !block.blockDebit)
      )) : [],
    };
  }
  return {
    ...row,
    originalLoan: closed ? null : decimal(linked.originalLoan),
    loanBalance: decimal(linked.loanBalance),
    amountPaid: closed ? null : decimal(linked.amountPaid),
    loanType: linked.loanType?.value ?? account.loanType?.value ?? null,
    inArrears: Boolean(linked.inArrears ?? account.inArrears),
  };
}
