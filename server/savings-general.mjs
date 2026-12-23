const zero = /^-?0+(?:\.0+)?(?:e[+-]?\d+)?$/i;

function nonzero(value) {
  return value != null && !zero.test(value);
}

function negative(value) {
  return String(value).startsWith('-') && nonzero(value);
}

const field = (label, value, format = 'text') => ({ label, value: value ?? null, format });
const money = (label, value) => field(label, value, 'money');

export function savingsGeneralView(account, nativeDate) {
  const { currency, status, subStatus, summary } = account;
  const active = status.value === 'Active';
  const pendingOrRejected = status.submittedAndPendingApproval || status.rejected;
  const rate = account.nominalAnnualInterestRate;
  const externalId = account.externalId ? field('External Id', account.externalId, 'identifier')
    : field('External Id', 'Not Provided');
  const activatedDate = nativeDate(account.timeline?.activatedOnDate);
  const activated = activatedDate ? field('Activated On', activatedDate, 'date')
    : field('Activated On', 'Not Activated');
  const currencyLabel = field('Currency', currency.name ? `${currency.name} [${currency.code}]` : currency.code);
  const officer = field('Field Officer', account.fieldOfficerName || 'Unassigned');
  const earnedInterest = summary.totalInterestEarned;
  const unpostedInterest = summary.interestNotPosted;
  const showEarnedInterest = earnedInterest !== undefined && !negative(earnedInterest);
  const negativeUnposted = negative(unpostedInterest);
  const details = pendingOrRejected
    ? [officer, money('Balance', summary.accountBalance)]
    : [externalId, activated, officer, currencyLabel, field('Nominal Interest Rate', nonzero(rate) ? rate : '0', 'rate')];
  const performance = [
    nonzero(summary.totalDeposits) && money('Total Deposits', summary.totalDeposits),
    showEarnedInterest && money('Total Interest Earned', earnedInterest),
  ].filter(Boolean);
  const accountSummary = active ? [
    nonzero(summary.totalWithdrawals) && money('Total Withdrawals', summary.totalWithdrawals),
    nonzero(summary.totalWithdrawalFees) && money('Withdrawals Fees', summary.totalWithdrawalFees),
    nonzero(summary.totalAnnualFees) && money('Annual Fees', summary.totalAnnualFees),
    showEarnedInterest && money('Interest Earned', earnedInterest),
    nonzero(summary.totalInterestPosted) && money('Interest Posted', summary.totalInterestPosted),
    unpostedInterest !== undefined && !negativeUnposted && money('Interest Earned Not Posted', unpostedInterest),
    nonzero(summary.totalOverdraftInterestDerived) && money('Interest On Overdraft', summary.totalOverdraftInterestDerived),
    negativeUnposted && money('Overdraft Interest Not Posted', unpostedInterest),
    nonzero(rate) && field('Nominal Interest Rate', rate, 'rate'),
    field('Interest Compounding Period', account.interestCompoundingPeriodType?.value),
    field('Interest Posting Period', account.interestPostingPeriodType?.value),
    field('Interest Calculated Using', account.interestCalculationType?.value),
    field('Days in Year', account.interestCalculationDaysInYearType?.value),
    account.withdrawalFee && money('Withdrawal Fee', account.withdrawalFee.amount),
    account.lastActiveTransactionDate && field('Last Active Transaction Date', nativeDate(account.lastActiveTransactionDate), 'date'),
    subStatus?.id && field('Substatus', subStatus.value),
    account.daysToInactive && field('Days to Inactive', account.daysToInactive, 'integer'),
    account.daysToDormancy && field('Days to Dormancy', account.daysToDormancy, 'integer'),
    account.daysToEscheat && field('Days to Escheat', account.daysToEscheat, 'integer'),
    account.annualFee && money('Annual Fee', account.annualFee.amount),
    account.allowOverdraft && money('Overdraft Limit', account.overdraftLimit),
    account.allowOverdraft && money('Minimum Overdraft Required for Interest Calculation', account.minOverdraftForInterestCalculation),
    nonzero(account.minBalanceForInterestCalculation) && field('Min Balance Required for Interest Calculation', account.minBalanceForInterestCalculation, 'decimal'),
    nonzero(account.minRequiredBalance) && field('Minimum Required Balance', account.minRequiredBalance, 'decimal'),
    account.enforceMinRequiredBalance && field('Enforce Minimum Required Balance', 'Yes'),
    summary.lastInterestCalculationDate && field('Interest Recalculation Date', nativeDate(summary.lastInterestCalculationDate), 'date'),
    nonzero(account.onHoldFunds) && money('On Hold Funds', account.onHoldFunds),
    account.withHoldTax && field('Withhold Tax Group', account.taxGroup?.name),
  ].filter(Boolean) : [externalId, activated, currencyLabel];

  return {
    accountNo: account.accountNo,
    productName: account.savingsProductName,
    status: subStatus?.block ? subStatus.value : status.value,
    holder: account.clientName,
    holderAccountNo: account.clientAccountNo,
    currency: currency.code,
    overview: pendingOrRejected ? null : [money('Current Balance', summary.accountBalance), money('Available Balance', summary.availableBalance)],
    details,
    performance: pendingOrRejected ? null : performance,
    summary: accountSummary,
  };
}
