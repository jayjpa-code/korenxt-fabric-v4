import { useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Link } from '@astryxdesign/core/Link';
import { HStack } from '@astryxdesign/core/Stack';
import { LedgerTable, Money, Section, StatusChip, useTenant } from '@mifos/kasturi';
import type { LedgerColumn, LedgerRow } from '@mifos/kasturi';
import { formatMoney } from '@mifos/kasturi/format';
import type { ClientPortfolioGroup, ClientPortfolioLoan, ClientPortfolioRecord, ClientPortfolioSavings, SavingsAction } from './api';

function PortfolioAmount({ value, currency }: { value: unknown; currency?: string }) {
  const tenant = useTenant({ currency });
  if (typeof value !== 'string') return '—';
  const format = new Intl.NumberFormat(tenant.locale, {
    ...(currency && { style: 'currency', currency }),
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  });
  const exact = format.format(value as unknown as number).replace('-', '−');
  const number = Number(value);
  return currency && formatMoney(number, { tenant, precision: 2 })?.text === exact
    ? <Money amount={number} currency={currency} precision={2} variant="column" />
    : <span style={{ whiteSpace: 'nowrap' }}>{exact}</span>;
}

function amountColumn(key: string, header: string, list?: 'amount'): LedgerColumn {
  // LedgerTable's built-in money column expects a number and takes precedence over a custom renderer.
  return { key, header, list, render: (value, row) => <PortfolioAmount value={value} currency={row.currency} /> };
}

function accountNumber(value: unknown, row: LedgerRow) {
  const label = row.inArrears ? `${row.status} · In arrears` : String(row.status);
  const tone = row.inArrears || /pending|submitted/i.test(label) ? 'warning' : row.active ? 'success' : 'neutral';
  return <HStack gap={2} wrap="wrap">
    <Link href={String(row.href)} weight="semibold"><code data-kasturi-id="">{String(value)}</code></Link>
    <StatusChip tone={tone} label={label} size="sm" />
  </HStack>;
}

const accountColumn: LedgerColumn = { key: 'accountNo', header: 'Account No', render: accountNumber, list: 'title' };
const closedDate: LedgerColumn = { key: 'closedDate', header: 'Closed Date', type: 'date' };
const actionLabels: Record<SavingsAction, string> = { deposit: 'Deposit', withdrawal: 'Withdrawal' };

function PortfolioSection({
  data, clientId, kind, writesEnabled,
}: { data: ClientPortfolioGroup<ClientPortfolioSavings | ClientPortfolioLoan>; clientId: number; kind: 'loans' | 'savings'; writesEnabled?: boolean }) {
  const [closed, setClosed] = useState(false);
  const savings = kind === 'savings';
  const title = savings ? 'Saving Accounts' : 'Loan Accounts';
  const rows: LedgerRow[] = data.rows.filter(account => account.closed === closed).map(account => ({
    ...account,
    id: String(account.id),
    currency: account.currency ?? undefined,
    href: `/clients/${clientId}/${kind}/${account.id}/general`,
    actions: writesEnabled && 'actions' in account && account.actions.length ? account.actions : null,
  }));
  const savingsActions: LedgerColumn = { key: 'actions', header: 'Actions', render: (actions, row) =>
    Array.isArray(actions) && <HStack gap={2} wrap="wrap">{(actions as SavingsAction[]).map(action => (
      <Link key={action} href={`/clients/${clientId}/savings/${row.id}/actions/${action}`}
        aria-label={`${actionLabels[action]} for ${row.accountNo}`}>{actionLabels[action]}</Link>
    ))}</HStack> };
  const columns: LedgerColumn[] = savings ? [accountColumn, { key: 'productName', header: 'Savings Product' },
    ...(closed ? [closedDate] : [
      { key: 'lastActive', header: 'Last Active', type: 'date' } as LedgerColumn,
      amountColumn('balance', 'Balance', 'amount'), savingsActions,
    ])] : [accountColumn, { key: 'productName', header: 'Loan Product' }, amountColumn('originalLoan', 'Original Loan'),
    amountColumn('loanBalance', 'Loan Balance', 'amount'), amountColumn('amountPaid', 'Amount Paid'),
    { key: 'loanType', header: 'Type' }, ...(closed ? [closedDate] : [])];
  const unavailable = data.restricted || data.incomplete;
  return <Section title={title} padding={0} actions={[{
    label: closed ? 'View Active Accounts' : 'View Closed Accounts', onClick: () => setClosed(!closed),
  }]}>
    {data.restricted && <Banner status="warning" title="Some accounts are restricted by your role" />}
    {data.incomplete && <Banner status="warning" title="Some account data is unavailable" />}
    <LedgerTable className="fabric-money-ledger" caption={title} columns={columns} rows={rows} isSelectable={false}
      empty={{ title: unavailable ? 'No authorized accounts to display' : `No ${closed ? 'closed' : 'open'} accounts` }} />
  </Section>;
}

export function ClientPortfolio({ clientId, portfolio, writesEnabled }: {
  clientId: number; portfolio: ClientPortfolioRecord['portfolio']; writesEnabled: boolean;
}) {
  return <>
    <PortfolioSection clientId={clientId} kind="loans" data={portfolio.loans} />
    <PortfolioSection clientId={clientId} kind="savings" data={portfolio.savings} writesEnabled={writesEnabled} />
  </>;
}
