import { useState } from 'react';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { Link } from '@astryxdesign/core/Link';
import { Selector } from '@astryxdesign/core/Selector';
import { HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Button, LedgerTable, Section, useTenant } from '@mifos/kasturi';
import type { LedgerColumn, LedgerRow } from '@mifos/kasturi';
import type { SavingsHistoryRecord } from './api';

const filterStates = new Set(['Active', 'Closed', 'Transfer in progress', 'Transfer on hold', 'Premature Closed', 'Matured']);
const pageOptions = [50, 100, 200].map(value => ({ label: String(value), value: String(value) }));

export function SavingsTransactions({ record, accountPath, navigate }: {
  record: SavingsHistoryRecord; accountPath: string; navigate: (path: string) => void;
}) {
  const [hideReversed, setHideReversed] = useState(false);
  const [hideAccruals, setHideAccruals] = useState(false);
  const [pageSize, setPageSize] = useState(50);
  const [page, setPage] = useState(0);
  const tenant = useTenant({ currency: record.account.currency });
  const digits = new Intl.NumberFormat(tenant.locale, { style: 'currency', currency: tenant.currency })
    .resolvedOptions().maximumFractionDigits;
  const amounts = new Intl.NumberFormat(tenant.locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const rows = record.history.filter(entry => !(hideReversed && entry.reversed) && !(hideAccruals && entry.accrual));
  const lastPage = Math.max(0, Math.ceil(rows.length / pageSize) - 1);
  const displayedPage = Math.min(page, lastPage);
  const offset = displayedPage * pageSize;

  const displayAmount = (value: unknown) => value == null ? '—' : value === 'N/A' ? value
    : amounts.format(value as number);
  const open = (id: string) => `${accountPath}/transactions/${id}`;
  const columns: LedgerColumn[] = [
    { key: 'row', header: '#', list: 'hidden' },
    { key: 'id', header: 'Id', type: 'id', list: 'title' },
    { key: 'date', header: 'Transaction Date', type: 'date' },
    { key: 'externalId', header: 'External Id', type: 'id' },
    { key: 'type', header: 'Transaction Type' },
    { key: 'debit', header: 'Debit', render: displayAmount },
    { key: 'credit', header: 'Credit', render: displayAmount },
    { key: 'balance', header: 'Balance', list: 'amount', render: displayAmount },
    {
      key: 'action',
      header: 'Actions',
      render: (_, row) => <Link href={open(row.id)} onClick={event => {
        if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        navigate(open(row.id));
      }}>View transaction</Link>,
    },
  ];
  const ledgerRows: LedgerRow[] = rows.slice(offset, offset + pageSize).map((entry, index) => ({
    id: String(entry.id),
    row: String(index + 1),
    date: entry.date,
    externalId: entry.externalId,
    type: entry.reversed ? `${entry.type} · Reversed` : entry.type,
    debit: entry.debit ? entry.amount : 'N/A',
    credit: entry.debit ? 'N/A' : entry.amount,
    balance: entry.runningBalance,
    action: String(entry.id),
    ...(entry.reversed && { state: 'reversed' }),
  }));

  return <Section title="Transactions" count={rows.length} padding={0}>
    {record.history.length > 0 && filterStates.has(record.account.status) && <HStack gap={3} padding={3} wrap="wrap">
      <CheckboxInput label="Hide Reversed" value={hideReversed}
        onChange={value => { setHideReversed(value === true); setPage(0); }} />
      <CheckboxInput label="Hide Accruals" value={hideAccruals}
        onChange={value => { setHideAccruals(value === true); setPage(0); }} />
    </HStack>}
    <LedgerTable caption="Savings transactions" className="fabric-savings-transactions" columns={columns}
      rows={ledgerRows} isSelectable={false} empty={{ title: 'No transactions to display' }} />
    {rows.length > 0 && <HStack gap={2} padding={3} wrap="wrap" vAlign="end">
      <Selector label="Items per page" options={pageOptions} value={String(pageSize)}
        onChange={value => {
          if (pageOptions.some(option => option.value === value)) {
            setPageSize(Number(value));
            setPage(0);
          }
        }} />
      <Text type="supporting">{offset + 1}–{Math.min(rows.length, offset + pageSize)} of {rows.length}</Text>
      <Button label="First page" variant="ghost" onClick={() => setPage(0)} isDisabled={displayedPage === 0}
        disabledReason="Already on the first page" />
      <Button label="Previous page" variant="ghost" onClick={() => setPage(displayedPage - 1)} isDisabled={displayedPage === 0}
        disabledReason="Already on the first page" />
      <Button label="Next page" variant="ghost" onClick={() => setPage(displayedPage + 1)} isDisabled={displayedPage === lastPage}
        disabledReason="Already on the last page" />
      <Button label="Last page" variant="ghost" onClick={() => setPage(lastPage)} isDisabled={displayedPage === lastPage}
        disabledReason="Already on the last page" />
    </HStack>}
  </Section>;
}
