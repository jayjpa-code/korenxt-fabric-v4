import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { DateInput } from '@astryxdesign/core/DateInput';
import type { DateInputProps } from '@astryxdesign/core/DateInput';
import { Selector } from '@astryxdesign/core/Selector';
import { HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Button, LedgerTable, Money, Section, useTenant } from '@mifos/kasturi';
import type { LedgerColumn, LedgerRow } from '@mifos/kasturi';
import { request, RequestError } from './api';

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

function FinancePreview() {
  const [search, setSearch] = useState('');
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

interface JournalEntry {
  id: string;
  date: string;
  reference: string;
  account: string;
  code: string;
  side: 'debit' | 'credit';
  amount: string;
  currency: string;
  reversed: boolean;
  submittedOnDate: string | null;
  type: string | null;
  createdBy: string | null;
}

interface JournalPage {
  office: { id: number; name: string };
  offset: number;
  limit: number;
  total: number;
  readAt: string;
  entries: JournalEntry[];
}

interface AccountsResult {
  readAt: string;
  accounts: { id: string; code: string; name: string; type: string; usage: string; disabled: boolean;
    manualEntriesAllowed: boolean | null }[];
}

interface JournalFilters {
  reference: string;
  from?: DateInputProps['value'];
  to?: DateInputProps['value'];
  submittedOnDateFrom?: DateInputProps['value'];
  submittedOnDateTo?: DateInputProps['value'];
  glAccountId: string;
  entryFilter: string;
}

const defaultJournalFilters: JournalFilters = { reference: '', glAccountId: '', entryFilter: 'all' };
const journalEntryTypes = [
  { value: 'all', label: 'All' },
  { value: 'manual', label: 'Manual Entries' },
  { value: 'system', label: 'System Entries', disabled: true },
];

type ReadResult<T> = { data: T; error?: never } | { data?: never; error: unknown };

function useFinanceRead<T>(path: string) {
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{ path: string; attempt: number; result: ReadResult<T> }>();

  useEffect(() => {
    const controller = new AbortController();
    const settle = (result: ReadResult<T>) => {
      if (!controller.signal.aborted) setResponse({ path, attempt, result });
    };
    request<T>(path, { signal: controller.signal }).then(
      (data) => settle({ data }),
      (error: unknown) => settle({ error }),
    );
    return () => controller.abort();
  }, [path, attempt]);

  const result = response?.path === path && response.attempt === attempt ? response.result : undefined;
  return { result, loading: result === undefined, retry: () => setAttempt((previous) => previous + 1) };
}

function ledgerError(error: unknown, retry: () => void) {
  const status = error instanceof RequestError ? error.status : undefined;
  switch (status) {
    case 401: return { title: 'Sign-in required', body: 'Sign in again to view native accounting records.' };
    case 403: return { title: 'Access denied', body: 'Your staff account does not have permission to view these native records.' };
    case 404: return { title: 'Records unavailable', body: 'The native records are unavailable for this scope.' };
    default: return { title: 'Native records could not be loaded', body: 'Check your connection and try again.', actionLabel: 'Retry', onAction: retry };
  }
}

function JournalAmount({ entry, showSide = false }: { entry: JournalEntry; showSide?: boolean }) {
  const { locale, numberingSystem } = useTenant();
  const settings = { style: 'currency', currency: entry.currency, numberingSystem } as const;
  const defaultPrecision = new Intl.NumberFormat(locale, settings).resolvedOptions().maximumFractionDigits ?? 2;
  const precision = Math.max(defaultPrecision, entry.amount.split('.')[1]?.length ?? 0);
  const formatter = new Intl.NumberFormat(locale, { ...settings, minimumFractionDigits: precision, maximumFractionDigits: precision });
  const exact = formatter.format(entry.amount as unknown as number);
  const approximate = Number(entry.amount);
  const nativeMoney = precision === defaultPrecision && exact === formatter.format(approximate);
  return <span style={{ display: 'block', textAlign: 'end' }}>
    {nativeMoney ? <Money amount={approximate} currency={entry.currency} variant="inline" isStruck={entry.reversed} isMuted={entry.reversed} />
      : <span className="kasturi-money" data-kasturi-money="" data-variant="inline">
          {entry.reversed ? <s>{exact}</s> : exact}
        </span>}
    {showSide && (entry.side === 'debit' ? ' Debit' : ' Credit')}
  </span>;
}

interface ConnectedJournalRow extends LedgerRow {
  entry: JournalEntry;
}

const connectedJournalColumns: LedgerColumn[] = [
  { key: 'id', header: 'Entry ID' },
  { key: 'office', header: 'Office' },
  { key: 'reference', header: 'Transaction ID' },
  { key: 'date', header: 'Transaction Date', type: 'date' },
  { key: 'type', header: 'Type' },
  { key: 'createdBy', header: 'Created By' },
  { key: 'submittedOnDate', header: 'Submitted on date', type: 'date' },
  { key: 'code', header: 'Account Code' },
  { key: 'name', header: 'Account Name', list: 'title' },
  { key: 'currency', header: 'Currency' },
  { key: 'debit', header: 'Debit', list: 'hidden', render: (_, row) => {
    const { entry } = row as ConnectedJournalRow;
    return entry.side === 'debit' ? <JournalAmount entry={entry} /> : '—';
  } },
  { key: 'credit', header: 'Credit', list: 'hidden', render: (_, row) => {
    const { entry } = row as ConnectedJournalRow;
    return entry.side === 'credit' ? <JournalAmount entry={entry} /> : '—';
  } },
  { key: 'amount', header: 'Debit / Credit', table: 'hidden', list: 'amount', render: (_, row) =>
    <JournalAmount entry={(row as ConnectedJournalRow).entry} showSide /> },
];

const connectedAccountColumns: LedgerColumn[] = [
  { key: 'name', header: 'Account' },
  { key: 'code', header: 'GL Code' },
  { key: 'type', header: 'Type' },
  { key: 'status', header: 'Disabled', type: 'status' },
  { key: 'manualEntriesAllowed', header: 'Manual Entries Allowed' },
  { key: 'usage', header: 'Used as' },
];

function ConnectedFinance() {
  const [filters, setFilters] = useState<JournalFilters>(defaultJournalFilters);
  const [query, setQuery] = useState<JournalFilters & { offset: number; limit: string }>({
    ...defaultJournalFilters, offset: 0, limit: '50',
  });
  const [rangeError, setRangeError] = useState('');
  const [chartFilter, setChartFilter] = useState('');
  const parameters = new URLSearchParams({ offset: String(query.offset), limit: query.limit });
  if (query.reference) parameters.set('reference', query.reference);
  if (query.from) parameters.set('from', query.from);
  if (query.to) parameters.set('to', query.to);
  if (query.submittedOnDateFrom) parameters.set('submittedOnDateFrom', query.submittedOnDateFrom);
  if (query.submittedOnDateTo) parameters.set('submittedOnDateTo', query.submittedOnDateTo);
  if (query.glAccountId) parameters.set('glAccountId', query.glAccountId);
  if (query.entryFilter === 'manual') parameters.set('manualEntriesOnly', 'true');

  const journal = useFinanceRead<JournalPage>(`/finance/journal?${parameters}`);
  const chart = useFinanceRead<AccountsResult>('/finance/accounts');
  const page = journal.result?.data;
  const catalog = chart.result?.data;
  const rows: ConnectedJournalRow[] = (page?.entries ?? []).map((entry) => ({
    entry,
    id: entry.id,
    date: entry.date,
    reference: entry.reference,
    name: entry.account,
    code: entry.code,
    office: page?.office.name,
    type: entry.type,
    createdBy: entry.createdBy,
    submittedOnDate: entry.submittedOnDate,
    currency: entry.currency,
    state: entry.reversed ? 'reversed' : undefined,
  }));
  const chartSearch = chartFilter.trim().toLocaleLowerCase();
  const chartRows: LedgerRow[] = (catalog?.accounts ?? [])
    .filter(({ name, code, type, usage }) => [name, code, type, usage]
      .some((value) => value.toLocaleLowerCase().includes(chartSearch)))
    .map((account) => ({
      ...account,
      status: account.disabled ? { label: 'Disabled', tone: 'neutral' } : { label: 'Enabled', tone: 'success' },
      manualEntriesAllowed: account.manualEntriesAllowed === null ? null : account.manualEntriesAllowed ? 'Yes' : 'No',
    }));
  const glAccounts = (catalog?.accounts ?? []).map(({ id, name, code }) => ({ value: id, label: `${name} — ${code}` }));

  function changeDate(field: 'from' | 'to' | 'submittedOnDateFrom' | 'submittedOnDateTo', date: DateInputProps['value']) {
    setRangeError('');
    setFilters((current) => ({ ...current, [field]: date }));
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { from, to, submittedOnDateFrom, submittedOnDateTo } = filters;
    if (from && to && from > to) {
      setRangeError('Transaction Date From must be on or before Transaction Date To.');
      return;
    }
    if (Boolean(submittedOnDateFrom) !== Boolean(submittedOnDateTo)) {
      setRangeError('Enter both submitted-on dates to filter the native journal.');
      return;
    }
    if (submittedOnDateFrom && submittedOnDateTo && submittedOnDateFrom > submittedOnDateTo) {
      setRangeError('Submitted on Date From must be on or before Submitted on Date To.');
      return;
    }
    setQuery((current) => ({ ...filters, reference: filters.reference.trim(), offset: 0, limit: current.limit }));
  }

  const canGoBack = Boolean(page && page.offset > 0);
  const canGoForward = Boolean(page && page.offset + page.limit < page.total);

  return <>
    <Section title="Search Journal Entries" asOf={page?.readAt} asOfState={journal.loading ? 'refreshing' : undefined}>
      <form className="fabric-workspace-filter" onSubmit={applyFilters} aria-label="Filter journal entries">
        <HStack gap={2} wrap="wrap">
          <Selector label="Office Name" options={page ? [{ value: String(page.office.id), label: page.office.name }] : []}
            value={page ? String(page.office.id) : undefined} isReadOnly placeholder={journal.loading ? 'Checking office…' : 'Office unavailable'} />
          <Selector label="GL Account Name or Code" options={[{ value: '', label: 'All accounts' }, ...glAccounts]}
            isDisabled={!catalog} disabledMessage="The native chart of accounts is unavailable to this session."
            value={filters.glAccountId} onChange={(glAccountId) => setFilters((current) => ({ ...current, glAccountId }))} hasSearch />
          <Selector label="Filter" options={journalEntryTypes} value={filters.entryFilter}
            onChange={(entryFilter) => setFilters((current) => ({ ...current, entryFilter }))}
            description="System Entries filtering is unavailable in this Fineract version." />
        </HStack>
        <HStack gap={2} wrap="wrap">
          <DateInput label="Transaction Date From" value={filters.from} onChange={(value) => changeDate('from', value)} />
          <DateInput label="Transaction Date To" value={filters.to} onChange={(value) => changeDate('to', value)} />
          <TextInput label="Transaction ID" value={filters.reference}
            onChange={(reference) => setFilters((current) => ({ ...current, reference }))} />
        </HStack>
        <HStack gap={2} wrap="wrap">
          <DateInput label="Submitted on Date From" value={filters.submittedOnDateFrom}
            onChange={(value) => changeDate('submittedOnDateFrom', value)} />
          <DateInput label="Submitted on Date To" value={filters.submittedOnDateTo}
            onChange={(value) => changeDate('submittedOnDateTo', value)} />
        </HStack>
        {rangeError && <Banner status="error" role="alert" title={rangeError} />}
        <Button type="submit" label="Apply filters" variant="secondary" />
      </form>
      <Text type="supporting" color="secondary" role="status">
        {journal.loading ? 'Loading journal entries…'
          : page && (page.entries.length ? `${page.office.name} · Lines ${page.offset + 1}–${page.offset + page.entries.length} of ${page.total}` : `${page.office.name} · No journal lines on this page`)}
      </Text>
      <LedgerTable caption="Native journal entries" columns={connectedJournalColumns} rows={rows} isSelectable={false}
        isLoading={journal.loading} error={journal.result && !page ? ledgerError(journal.result.error, journal.retry) : undefined}
        empty={{ title: 'No matching journal lines', body: 'Try another reference or date range.' }} />
      {!journal.result?.error && <HStack gap={2} wrap="wrap">
        <Selector label="Items per page" options={['10', '25', '50', '100']} value={query.limit}
          onChange={(limit) => setQuery((current) => ({ ...current, limit, offset: 0 }))} />
        <Button label="First page" variant="secondary" isDisabled={!canGoBack} disabledReason="This is the first page."
          onClick={() => setQuery((current) => ({ ...current, offset: 0 }))} />
        <Button label="Previous page" variant="secondary" isDisabled={!canGoBack} disabledReason="No previous page is available."
          onClick={() => { if (page) setQuery((current) => ({ ...current, offset: Math.max(0, page.offset - page.limit) })); }} />
        <Button label="Next page" variant="secondary" isDisabled={!canGoForward} disabledReason="No next page is available."
          onClick={() => { if (page) setQuery((current) => ({ ...current, offset: page.offset + page.limit })); }} />
        <Button label="Last page" variant="secondary" isDisabled={!canGoForward} disabledReason="This is the last page."
          onClick={() => { if (page) setQuery((current) => ({ ...current, offset: Math.floor((page.total - 1) / page.limit) * page.limit })); }} />
      </HStack>}
    </Section>
    <Section title="Chart of accounts" asOf={catalog?.readAt} asOfState={chart.loading ? 'refreshing' : undefined}
      description="Native general ledger account definitions for this bank.">
      {catalog && <TextInput label="Filter" value={chartFilter} onChange={setChartFilter} hasClear />}
      {chart.loading && <Text type="supporting" color="secondary" role="status">Loading chart of accounts…</Text>}
      <LedgerTable caption="Native chart of accounts" columns={connectedAccountColumns} rows={chartRows} isSelectable={false}
        isLoading={chart.loading} error={chart.result && !catalog ? ledgerError(chart.result.error, chart.retry) : undefined}
        empty={{ title: chartSearch ? 'No matching general ledger accounts' : 'No general ledger accounts found' }} />
    </Section>
  </>;
}

export function Finance({ preview }: { preview: boolean }) {
  return preview ? <FinancePreview /> : <ConnectedFinance />;
}
