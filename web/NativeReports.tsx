import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { DateInput } from '@astryxdesign/core/DateInput';
import type { DateInputProps } from '@astryxdesign/core/DateInput';
import { FormLayout } from '@astryxdesign/core/FormLayout';
import { Heading } from '@astryxdesign/core/Heading';
import { Link } from '@astryxdesign/core/Link';
import { Selector } from '@astryxdesign/core/Selector';
import { Spinner } from '@astryxdesign/core/Spinner';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Button, LedgerTable, Section } from '@mifos/kasturi';
import { request, RequestError } from './api';

const reportsManual = 'https://docs.mifos.org/mifosx/user-manual/for-all-users/reports';
const reportFields = `${reportsManual}/standard-reports-field-descriptions`;
const manageReports = 'https://docs.mifos.org/mifosx/user-manual/for-administrators-mifos-x-platform/administration/system/manage-reports';
const receiptSource = 'https://github.com/openMF/web-app/blob/eba51e08eac1bd415dd62ac5e556b87c38cd0bef/src/app/savings/common-resolvers/savings-transaction-reciept.resolver.ts#L25';
const cashManagement = 'https://docs.mifos.org/mifosx/user-manual/for-administrators-mifos-x-platform/administration/organization/daily-teller-cash-management';
const categories = ['Clients', 'Loans', 'Savings', 'Funds', 'Accounting', 'XBRL'] as const;
const allCategories = 'All categories';
const categoryOptions = [allCategories, ...categories, { value: 'Organization', label: 'Organization operations' }];

type ReportReference = {
  name: string;
  category: typeof categories[number] | 'Organization';
  description: string;
  parameters: string;
  formats: string;
  source?: string;
};

const legacyFormats = 'HTML. Legacy Pentaho also documents PDF, Excel and CSV.';

const references: ReportReference[] = [
  {
    name: 'Client Listing', category: 'Clients',
    description: 'Review branch clients, account references, lifecycle statuses and activation dates.',
    parameters: 'Office', formats: legacyFormats,
  },
  {
    name: 'Client Loans Listing', category: 'Clients',
    description: 'Review client and loan statuses, repayment frequency and amortization details.',
    parameters: 'Office, currency, loan purpose and fund', formats: legacyFormats,
  },
  {
    name: 'Active Loans – Details', category: 'Loans',
    description: 'Review outstanding principal, interest and fees for active loans.',
    parameters: 'Office, currency, product, purpose, fund and loan officer', formats: legacyFormats,
  },
  {
    name: 'Aging Detail', category: 'Loans',
    description: 'Review loans in arrears and overdue principal and interest by office.',
    parameters: 'Office', formats: legacyFormats,
  },
  {
    name: 'Portfolio at Risk', category: 'Loans',
    description: 'Review overdue loan principal by arrears band and the portfolio at risk.',
    parameters: 'Office, currency, fund, loan purpose and PAR calculation', formats: legacyFormats,
  },
  {
    name: 'Client Savings Summary', category: 'Savings',
    description: 'Review client savings balances and activation dates for the selected product and period.',
    parameters: 'Office, savings product and date range', formats: legacyFormats,
  },
  {
    name: 'Savings Account Dormancy Report', category: 'Savings',
    description: 'Find savings accounts for a selected dormancy status.',
    parameters: 'Office and savings dormancy status', formats: 'CSV',
  },
  {
    name: 'Savings Transaction Receipt', category: 'Savings',
    description: 'The native transaction screen requests this named report for one savings transaction.',
    parameters: 'Native transaction ID (R_transactionId)', formats: 'PDF via the legacy Pentaho receipt definition',
    source: receiptSource,
  },
  {
    name: 'Funds Disbursed Between Dates Summary by Office', category: 'Funds',
    description: 'Review amounts disbursed by office, fund and currency in the selected period.',
    parameters: 'Office, currency, fund and date range', formats: legacyFormats,
  },
  {
    name: 'Balance Sheet', category: 'Accounting',
    description: 'Review the balances of asset, liability and equity accounts at the reporting cutoff.',
    parameters: 'Office and end date', formats: legacyFormats,
  },
  {
    name: 'Income Statement', category: 'Accounting',
    description: 'Review income-account balances and the net balance for a reporting period.',
    parameters: 'Office and date range', formats: legacyFormats,
  },
  {
    name: 'Trial Balance', category: 'Accounting',
    description: 'Review debits and credits by general ledger account for a period.',
    parameters: 'Office and date range', formats: legacyFormats,
  },
  {
    name: 'General Ledger Report', category: 'Accounting',
    description: 'Review entries associated with a selected general ledger account and period.',
    parameters: 'Office, GL account and date range', formats: legacyFormats,
  },
  {
    name: 'XBRL reporting', category: 'XBRL',
    description: 'Mifos documents XBRL for financial-inclusion reporting. The target taxonomy and applicability require separate review.',
    parameters: 'Defined by the approved XBRL report and taxonomy', formats: 'XBRL',
    source: `${reportsManual}/xbrl-reporting`,
  },
  {
    name: 'Daily Teller Cash Report', category: 'Organization',
    description: 'Compare teller and cashier cash allocation, receipts, payouts and settlement on the selected date.',
    parameters: 'Office, currency, teller, cashier and as-of date', formats: legacyFormats,
    source: cashManagement,
  },
];

function ReferenceReports() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(allCategories);
  const searchWords = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = references.filter((report) => {
    const searchText = `${report.name} ${report.category} ${report.description} ${report.parameters} ${report.formats}`.toLowerCase();
    return (category === allCategories || report.category === category) && searchWords.every((word) => searchText.includes(word));
  });

  return <Section title="Native report reference" count={`${matches.length} of ${references.length}`}>
      <VStack gap={4}>
        <Banner status="info" title="Reference preview"
          description="Browse documented Mifos reports. Bank availability depends on the installed definition, permitted office and role, and a compatible report provider." />
        <FormLayout direction="horizontal" defaultOptionality="optional" className="fabric-report-filters">
          <TextInput type="search" label="Search reports" placeholder="Report name or parameter" value={query} onChange={setQuery} hasClear />
          <Selector label="Category" options={categoryOptions} value={category} onChange={setCategory} />
        </FormLayout>
        <Text role="status" type="supporting">{matches.length} {matches.length === 1 ? 'reference' : 'references'} found</Text>
        {matches.length > 0 ? <ul className="fabric-report-list">
          {matches.map((report) => <li className="fabric-report-item" key={report.name}>
            <VStack gap={2}>
              <HStack gap={2} vAlign="center" wrap="wrap">
                <Heading level={3}>{report.name}</Heading>
                <Text type="supporting">{report.category}</Text>
              </HStack>
              <Text>{report.description}</Text>
              <div className="fabric-report-metadata">
                <VStack gap={0.5}><Text weight="semibold">Documented inputs</Text><Text type="supporting">{report.parameters}</Text></VStack>
                <VStack gap={0.5}><Text weight="semibold">Documented output</Text><Text type="supporting">{report.formats}</Text></VStack>
              </div>
              <Link href={report.source ?? reportFields}>Reference documentation</Link>
            </VStack>
          </li>)}
        </ul> : <VStack gap={2} hAlign="start">
          <Heading level={3}>No reports match</Heading>
          <Text type="supporting">Try another search term or choose another category.</Text>
          <Button variant="secondary" label="Clear filters" onClick={() => { setQuery(''); setCategory(allCategories); }} />
        </VStack>}
      </VStack>
    </Section>;
}

type InstalledReport = {
  key: string;
  id: number;
  name: string;
  type: string;
  category: string | null;
  description: string;
  period: 'range' | 'as-of';
};

type ReportOffice = { id: number; name: string };

type ReportResult = {
  name: string;
  reportId: number;
  office: ReportOffice;
  readAt: string;
  currency: string | null;
  parameters: { from?: string; to?: string };
  columns: string[];
  rows: (string | null)[][];
};

type Catalogue = { status: 'loading' } | { status: 'loaded'; reports: InstalledReport[]; office?: ReportOffice } | { status: 'failed'; error: unknown };
type Run = { status: 'idle' } | { status: 'running' } | { status: 'failed'; error: unknown }
  | { status: 'complete'; result: ReportResult; exportPath: string };

function validDate(value: string) {
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function ReportFailure({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const status = error instanceof RequestError ? error.status : undefined;
  const title = status === 403 ? 'Report access denied' : status === 401 ? 'Sign-in required' : 'Report unavailable';
  return <Banner role="alert" status="error" title={title}
    description={error instanceof RequestError ? error.message : 'Check the connection and try again.'}
    endContent={onRetry && status !== 401 && status !== 403 ? <Button variant="secondary" label="Retry" onClick={onRetry} /> : undefined} />;
}

function ReportResults({ result, exportPath }: { result: ReportResult; exportPath: string }) {
  const columns = result.columns.map((header, index) => ({ key: `column-${index}`, header }));
  const rows = result.rows.map((values, index) => ({
    id: String(index + 1), ...Object.fromEntries(columns.map(({ key }, column) => [key, values[column] ?? null])),
  }));
  const { from, to } = result.parameters;
  const period = from && to ? `${from} to ${to}` : to ? `As of ${to}` : undefined;

  return <Section title={result.name} asOf={result.readAt} count={result.rows.length}>
    <VStack gap={3}>
      <HStack gap={3} wrap="wrap" vAlign="center">
        <Text type="supporting">{[result.office.name, result.currency, period, `Report ID ${result.reportId}`].filter(Boolean).join(' · ')}</Text>
        <Link href={exportPath} download>Export CSV</Link>
      </HStack>
      <LedgerTable caption={result.name} columns={columns} rows={rows} layout="table" isSelectable={false}
        empty={{ title: 'No rows returned', body: 'The native report returned no records for this selection.' }} />
    </VStack>
  </Section>;
}

function RunReport({ report, office, onCancel }: { report: InstalledReport; office?: ReportOffice; onCancel: () => void }) {
  const [from, setFrom] = useState<DateInputProps['value']>();
  const [to, setTo] = useState<DateInputProps['value']>();
  const [showDateErrors, setShowDateErrors] = useState(false);
  const [run, setRun] = useState<Run>({ status: 'idle' });
  const active = useRef<AbortController>(null);
  const range = report.period === 'range';
  const fromDate = from ?? '';
  const toDate = to ?? '';
  const fromError = range && !validDate(fromDate) ? 'Enter a valid start date in YYYY-MM-DD format.' : undefined;
  const toError = !validDate(toDate) ? 'Enter a valid date in YYYY-MM-DD format.'
    : range && !fromError && fromDate > toDate ? 'The end date must be on or after the start date.' : undefined;

  useEffect(() => () => active.current?.abort(), []);

  function changeDate(setDate: (value: DateInputProps['value']) => void, value: DateInputProps['value']) {
    active.current?.abort();
    active.current = null;
    setDate(value);
    setRun({ status: 'idle' });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current) return;
    setShowDateErrors(true);
    if (fromError || toError) return;

    const controller = new AbortController();
    active.current = controller;
    setRun({ status: 'running' });
    const query = new URLSearchParams();
    if (range) query.set('from', fromDate);
    query.set('to', toDate);
    const path = `/finance/reports/${encodeURIComponent(report.key)}`;
    const reportPath = query.size ? `${path}?${query}` : path;
    query.set('format', 'csv');
    try {
      const result = await request<ReportResult>(reportPath, { signal: controller.signal });
      if (!controller.signal.aborted) setRun({ status: 'complete', result, exportPath: `/api${path}?${query}` });
    } catch (error) {
      if (!controller.signal.aborted) setRun({ status: 'failed', error });
    } finally {
      if (active.current === controller) active.current = null;
    }
  }

  return <VStack gap={4}>
    {report.description && <Text type="supporting">{report.description}</Text>}
    <form onSubmit={submit} noValidate aria-busy={run.status === 'running'}>
      <VStack gap={3} hAlign="start">
        <FormLayout direction="horizontal" defaultOptionality="required" className="fabric-report-filters">
          {range && <DateInput label="Start Date" value={from}
            onChange={(value) => changeDate(setFrom, value)}
            status={showDateErrors && fromError ? { type: 'error', message: fromError } : undefined} />}
          <DateInput label="End Date" value={to}
            onChange={(value) => changeDate(setTo, value)}
            status={showDateErrors && toError ? { type: 'error', message: toError } : undefined} />
          {office && <Selector label="Office" options={[{ value: String(office.id), label: office.name }]}
            value={String(office.id)} isReadOnly />}
        </FormLayout>
        <HStack gap={3} wrap="wrap">
          <Button type="button" variant="secondary" label="Cancel" onClick={onCancel} />
          <Button type="submit" label="Run Report" isLoading={run.status === 'running'} busyLabel="Running report…" />
        </HStack>
      </VStack>
    </form>
    {run.status === 'failed' && <ReportFailure error={run.error} />}
    {run.status === 'complete' && <ReportResults result={run.result} exportPath={run.exportPath} />}
  </VStack>;
}

const reportCatalogueColumns = [
  { key: 'name', header: 'Name' },
  { key: 'type', header: 'Type' },
  { key: 'category', header: 'Category' },
];

function ReportSelection({ reports, office }: { reports: InstalledReport[]; office?: ReportOffice }) {
  const [selected, setSelected] = useState<string>();
  const [filter, setFilter] = useState('');
  const report = reports.find(({ key }) => key === selected);
  if (report) return <Section title={report.name}>
    <RunReport key={report.key} report={report} office={office} onCancel={() => setSelected(undefined)} />
  </Section>;
  const search = filter.trim().toLocaleLowerCase();
  const rows = reports.filter(({ name, type, category }) => [name, type, category ?? '']
    .some((value) => value.toLocaleLowerCase().includes(search)))
    .map(({ id, ...details }) => ({ ...details, id: String(id) }));
  return <VStack gap={4}>
    <TextInput label="Filter" type="search" value={filter} onChange={setFilter} hasClear />
    <LedgerTable caption="Installed reports" columns={reportCatalogueColumns} rows={rows} isSelectable={false}
      onOpenRow={(row) => { if (typeof row.key === 'string') setSelected(row.key); }}
      empty={{ title: 'No matching installed reports' }} />
  </VStack>;
}

function ConnectedReports() {
  const [catalogue, setCatalogue] = useState<Catalogue>({ status: 'loading' });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    request<{ reports: InstalledReport[]; office?: ReportOffice }>('/finance/reports', { signal: controller.signal }).then(
      ({ reports, office }) => { if (!controller.signal.aborted) setCatalogue({ status: 'loaded', reports, office }); },
      (error: unknown) => { if (!controller.signal.aborted) setCatalogue({ status: 'failed', error }); },
    );
    return () => controller.abort();
  }, [revision]);

  function retry() {
    setCatalogue({ status: 'loading' });
    setRevision((value) => value + 1);
  }

  return <Section title="Installed reports" description="Reports available to your role and bank through the native reporting service.">
    {catalogue.status === 'loading' && <HStack role="status" gap={2} vAlign="center">
      <Spinner size="sm" aria-label="" /><Text>Loading installed reports</Text>
    </HStack>}
    {catalogue.status === 'failed' && <ReportFailure error={catalogue.error} onRetry={retry} />}
    {catalogue.status === 'loaded' && (catalogue.reports.length > 0
      ? <ReportSelection reports={catalogue.reports} office={catalogue.office} />
      : <Text role="status">No qualified reports are available for your role.</Text>)}
  </Section>;
}

export function NativeReports({ preview }: { preview: boolean }) {
  return <VStack gap={4} className="fabric-report-catalogue">
    {preview ? <ReferenceReports /> : <ConnectedReports />}
    <Section title="Manage Reports">
      <VStack gap={2}>
        <Text>Report administration uses the native Mifos workflow. Authorized administrators manage definitions, parameters and user reports there. Native core reports have restricted editing and are protected from deletion.</Text>
        <Link href={manageReports}>Manage Reports documentation</Link>
      </VStack>
    </Section>
  </VStack>;
}
