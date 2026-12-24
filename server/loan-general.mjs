// The order and keys follow the pinned Mifos Loan General financial summary.
const summaryFields = [
  ['Principal', 'totalPrincipal', 'principalPaid', 'principalWaived', 'principalWrittenOff', 'principalOutstanding', 'principalOverdue'],
  ['Interest', 'interestCharged', 'interestPaid', 'interestWaived', 'interestWrittenOff', 'interestOutstanding', 'interestOverdue'],
  ['Fees', 'feeChargesCharged', 'feeChargesPaid', 'feeChargesWaived', 'feeChargesWrittenOff', 'feeChargesOutstanding', 'feeChargesOverdue'],
  ['Penalties', 'penaltyChargesCharged', 'penaltyChargesPaid', 'penaltyChargesWaived', 'penaltyChargesWrittenOff', 'penaltyChargesOutstanding', 'penaltyChargesOverdue'],
  ['Total', 'totalExpectedRepayment', 'totalRepayment', 'totalWaived', 'totalWrittenOff', 'totalOutstanding', 'totalOverdue'],
];

export const loanGeneralDecimals = new Set([
  'proposedPrincipal', 'approvedPrincipal', 'principal', 'balloonRepaymentAmount', 'principalAdjustments',
  ...summaryFields.flatMap(([, ...keys]) => keys),
]);

const field = (label, value, format = 'text') => ({ label, value: value ?? null, format });
const money = (label, value) => field(label, value, 'money');

function loanSummary(summary, transactions) {
  const showCreditAdjustments = Array.isArray(transactions) &&
    transactions.some(transaction => transaction.type?.code === 'loanTransactionType.chargeback');
  return {
    showCreditAdjustments,
    rows: summaryFields.map(([label, original, paid, waived, writtenOff, outstanding, overdue]) => ({
      label,
      original: summary[original] ?? null,
      paid: summary[paid] ?? null,
      waived: summary[waived] ?? (label === 'Principal' ? '0' : null),
      writtenOff: summary[writtenOff] ?? null,
      outstanding: summary[outstanding] ?? null,
      overdue: summary[overdue] ?? null,
      ...(showCreditAdjustments && {
        adjustments: label === 'Principal' || label === 'Total' ? summary.principalAdjustments ?? '0' : '0',
      }),
    })),
  };
}

export function loanGeneralView(loan, nativeDate) {
  const { currency, status, summary, timeline } = loan;
  const purpose = loan.loanPurposeName;
  const officer = field('Loan Officer', loan.loanOfficerName || 'Unassigned');
  const currencyField = field('Currency', [currency.name, currency.code].filter(Boolean).join(' '));
  const externalId = loan.externalId
    ? field('External Id', loan.externalId, 'identifier') : field('External Id', 'Not Available');
  const date = nativeDate(timeline?.actualDisbursementDate);
  const disbursement = date ? field('Disbursement Date', date, 'date') : field('Disbursement Date', 'Not Available');
  const proposed = money('Proposed Amount', loan.proposedPrincipal);
  const approved = money('Approved Amount', loan.approvedPrincipal);
  const disbursed = money('Disburse Amount', loan.principal);
  const writeOffReason = loan.writeOffReason ?? summary?.writeoffReason;

  return {
    accountNo: loan.accountNo,
    productName: loan.loanProductName,
    status: status.value,
    currency: currency.code,
    performance: summary ? [
      field('Number of Repayments', loan.numberOfRepayments, 'integer'),
      field('Maturity Date', nativeDate(timeline?.expectedMaturityDate), 'date'),
    ] : null,
    summary: summary ? loanSummary(summary, loan.transactions) : null,
    details: summary ? [
      disbursement, field('Loan Purpose', purpose || 'Not Available'), officer, currencyField, externalId,
      proposed, approved, disbursed,
      ...(typeof writeOffReason === 'string' && writeOffReason ? [field('Write-off Reason', writeOffReason)] : []),
    ] : [disbursement, currencyField, officer, externalId],
    purpose: summary ? null : [
      field('Loan Purpose', purpose || 'Not Provided'), proposed,
      ...(status.waitingForDisbursal || date ? [approved] : []),
      ...(date ? [disbursed] : []),
      ...(Number(loan.balloonRepaymentAmount) > 0 ? [money('Balloon Repayment Amount', loan.balloonRepaymentAmount)] : []),
      field('Arrears By', 'Not Provided'),
    ],
  };
}
