import { useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { LedgerTable, Section } from '@mifos/kasturi';
import type { LedgerColumn, LedgerRow } from '@mifos/kasturi';

const accounts: LedgerRow[] = [
  { id: '1001', code: '1001', name: 'Cash on hand', type: 'Asset' },
  { id: '1101', code: '1101', name: 'Loans receivable', type: 'Asset' },
  { id: '2001', code: '2001', name: 'Savings deposits', type: 'Liability' },
];

// Kasturi renders negative accounting amounts as Dr and positive as Cr.
const journal: LedgerRow[] = [
  { id: 'deposit-1', date: '2026-12-15', reference: 'DEMO-JE-001', name: 'Cash on hand', code: '1001', debit: 2450, credit: null, accountingAmount: -2450 },
  { id: 'deposit-2', date: '2026-12-15', reference: 'DEMO-JE-001', name: 'Savings deposits', code: '2001', debit: null, credit: 2450, accountingAmount: 2450 },
  { id: 'loan-1', date: '2026-12-16', reference: 'DEMO-JE-002', name: 'Loans receivable', code: '1101', debit: 12500, credit: null, accountingAmount: -12500 },
  { id: 'loan-2', date: '2026-12-16', reference: 'DEMO-JE-002', name: 'Cash on hand', code: '1001', debit: null, credit: 12500, accountingAmount: 12500 },
];

const journalColumns: LedgerColumn[] = [
  { key: 'name', header: 'GL account', list: 'title' },
  { key: 'code', header: 'GL code' },
  { key: 'reference', header: 'Journal reference' },
  { key: 'date', header: 'Business date', type: 'date' },
  { key: 'debit', header: 'Debit', type: 'money', list: 'hidden' },
  { key: 'credit', header: 'Credit', type: 'money', list: 'hidden' },
  { key: 'accountingAmount', header: 'Debit / Credit', type: 'money', drcr: true, table: 'hidden', list: 'amount' },
];

const accountColumns: LedgerColumn[] = [
  { key: 'name', header: 'Account' },
  { key: 'code', header: 'GL code' },
  { key: 'type', header: 'Account type' },
];

export function Finance({ preview }: { preview: boolean }) {
  const [search, setSearch] = useState('');
  if (!preview) {
    return <Section title="Native accounting">
      <Banner status="info" title="Journal entries and chart of accounts are unavailable"
        description="This build has no scoped accounting connection. Journal search and general ledger balances require native Finance permissions and an authorized connection." />
    </Section>;
  }

  const term = search.trim().toLocaleLowerCase();
  const matches = (row: LedgerRow, keys: string[]) => keys.some((key) => String(row[key]).toLocaleLowerCase().includes(term));
  const entries = journal.filter((entry) => matches(entry, ['reference', 'code', 'name', 'date']));
  const matchingAccounts = accounts.filter((account) => matches(account, ['code', 'name', 'type']));

  return <>
    <Banner status="info" title="Sample accounting entries" description="Review the layout and filters using fictional PHP entries." />
    <div className="fabric-workspace-filter">
      <TextInput label="Search journal and chart of accounts" value={search} onChange={setSearch}
        placeholder="Reference, account, code or date" />
      <Text type="supporting" color="secondary" role="status">{entries.length} journal lines · {matchingAccounts.length} accounts</Text>
    </div>
    <Section title="Journal entries" padding={0}>
      <LedgerTable caption="Sample journal entries" columns={journalColumns} rows={entries} currency="PHP" isSelectable={false}
        empty={{ title: 'No matching journal lines', body: 'Try another reference or account.' }} />
    </Section>
    <Section title="Chart of accounts" padding={0}>
      <LedgerTable caption="Sample chart of accounts" columns={accountColumns} rows={matchingAccounts} isSelectable={false}
        empty={{ title: 'No matching accounts', body: 'Try another GL code or name.' }} />
    </Section>
  </>;
}
