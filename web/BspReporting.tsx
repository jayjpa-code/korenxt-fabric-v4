import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { FormLayout } from '@astryxdesign/core/FormLayout';
import { Link } from '@astryxdesign/core/Link';
import { Selector } from '@astryxdesign/core/Selector';
import { VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Button, LedgerTable, Section } from '@mifos/kasturi';
import type { LedgerColumn, LedgerRow } from '@mifos/kasturi';
import { request, RequestError } from './api';

const bsp = 'https://www.bsp.gov.ph';
const morb = `${bsp}/Regulations/MORB/202606_MORB/Part%2001`;
const reportingGovernance = `${morb}/Part%20I_06_Reporting%20Governance.pdf`;
const frpMemorandum = `${bsp}/Regulations/Issuances/2026/M-2026-048.pdf`;

const profiles = [
  { value: 'standalone', label: 'Stand-alone rural bank' },
  { value: 'subsidiary', label: 'Rural bank subsidiary' },
  { value: 'unknown', label: 'Bank profile unverified' },
];

// Public guidance within the review periods. A bank-approved schedule is needed for filing.
const frpTransition = {
  reviewStarts: '2026-12-31',
  salarySupplementEnds: '2027-03-31',
  version15Through: '2027-05-31',
  version16Starts: '2027-06-30',
};

const wrapCell = (value: unknown) => <Text textWrap="wrap" style={{ whiteSpace: 'normal' }}>{String(value)}</Text>;

const columns: LedgerColumn[] = [
  { key: 'report', header: 'Report', list: 'title', width: '21%', render: wrapCell },
  { key: 'applicability', header: 'Applicability', width: '34%', render: wrapCell },
  { key: 'evidence', header: 'Evidence to verify', width: '32%', render: wrapCell },
  { key: 'source', header: 'BSP source', render: (value) => value as ReactNode },
];

function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function frpGuidance(referenceDate: string) {
  if (!referenceDate) return 'Enter a valid reference period end to see version guidance.';
  if (referenceDate >= frpTransition.version16Starts) return 'FRP v16 from the 30 June 2027 reference period under M-2026-048.';
  if (referenceDate >= frpTransition.reviewStarts && referenceDate <= frpTransition.version15Through) {
    return 'FRP v15 through the 31 May 2027 reference period under M-2026-048.';
  }
  return 'Confirm the historical FRP package for this reference date.';
}

function isMonthEnd(referenceDate: string) {
  const nextDay = new Date(`${referenceDate}T00:00:00Z`);
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  return nextDay.getUTCDate() === 1;
}

function source(label: string, url: string) {
  return <Link href={url} target="_blank" rel="noopener noreferrer">{label}</Link>;
}

function reportChecklist(profile: string, referenceDate: string): LedgerRow[] {
  const standalone = profile === 'standalone';
  const inSalaryWindow = referenceDate >= frpTransition.reviewStarts && referenceDate <= frpTransition.salarySupplementEnds;
  const v16 = referenceDate >= frpTransition.version16Starts;
  return [
    {
      id: 'frp', report: 'Financial Reporting Package (FRP)',
      applicability: `${frpGuidance(referenceDate)} Confirm the variant and solo or consolidated scope.`,
      evidence: 'Approved account and schedule mappings, ledger reconciliation, current XML schema and signed prooflist or certification as applicable.',
      source: source('M-2026-048', frpMemorandum),
    },
    {
      id: 'frp-simplified', report: 'Simplified FRP',
      applicability: 'BSP publishes a rural and cooperative bank format. Confirm the bank’s eligible variant and live reporting package.',
      evidence: 'Confirmed variant, approved source mapping and current applicable report package.',
      source: source('BSP FRP formats', `${bsp}/Pages/Regulations/GuidelinesOnTheEstablishmentOfBanks/FRPReportFormatsAndSchedules.aspx`),
    },
    {
      id: 'cocree', report: 'Credit and equity exposures (COCREE 2.0)',
      applicability: 'Rural and cooperative banks. Quarterly filing is due 25 business days after the reference period from 30 June 2026.',
      evidence: 'Granular exposure totals, validation and correction records for the prescribed BRMS package.',
      source: source('M-2026-020', `${bsp}/Regulations/Issuances/2026/M-2026-020.pdf`),
    },
    {
      id: 'weekly-reserves', report: 'Weekly Reserves Report',
      applicability: 'Rural and cooperative banks. Confirm the bank’s reserve-week calendar and PRIME instructions.',
      evidence: 'Daily reservable balances, weekly reconciliation and current report definition.',
      source: source('Circular 1229', `${bsp}/Regulations/Issuances/2026/1229.pdf`),
    },
    {
      id: 'liquidity', report: 'Minimum Liquidity Ratio (MLR)',
      applicability: standalone ? 'Stand-alone scenario. Review monthly solo reporting in peso-equivalent terms.' : 'Confirm whether the stand-alone MLR framework applies to the bank.',
      evidence: 'Daily liquid assets and qualifying liabilities, monthly reconciliation and sworn certification.',
      source: source('MORB §145', `${morb}/Part%20I_04_Risk%20Management.pdf`),
    },
    {
      id: 'capital', report: 'Capital Adequacy Ratio (CAR)',
      applicability: standalone ? 'Stand-alone scenario. Verify solo reporting and any required consolidation.' : 'Confirm the bank’s capital framework, reporting scope and template.',
      evidence: 'Eligible capital and risk-weighted assets reconciled to the applicable filing template.',
      source: source('MORB §127', `${morb}/Part%20I_02%20Capitalization%20and%20Risk-Based%20Capital.pdf`),
    },
    {
      id: 'quarterly-bs', report: 'Quarterly published or posted balance sheet',
      applicability: 'Confirm solo or consolidated scope, publication method and reporting deadline.',
      evidence: 'Reconciled published values and evidence of posting or publication.',
      source: source('MORB §175', reportingGovernance),
    },
    {
      id: 'annual-afs', report: 'Annual audited financial statements',
      applicability: 'Confirm the institution’s fiscal-year close and applicable reporting package.',
      evidence: 'Audited statements, attachments and reconciliation to prudential balances.',
      source: source('MORB §174', reportingGovernance),
    },
    {
      id: 'branch-accounts', report: 'Selected branch accounts (BRANCH)',
      applicability: 'Rural and cooperative banks are included in Circular 1177. Confirm the filing specification in force.',
      evidence: 'Branch scope, approved balances and source-to-report reconciliation.',
      source: source('Circular 1177', `${bsp}/Regulations/Issuances/2023/1177%28corrected%20copy%29.pdf`),
    },
    {
      id: 'salary-supplement', report: 'Salary-based general-purpose consumption loans',
      applicability: v16 ? 'Review within FRP v16 where applicable. M-2026-048 ends the separate return at the transition.'
        : inSalaryWindow ? 'This date is within the 31 December 2026 to 31 March 2027 supplemental reporting window. Confirm bank and product eligibility.'
          : 'Compare the reference period and product eligibility with the supplemental reporting window.',
      evidence: 'Eligible loan classification, reconciled report population and applicable control prooflist.',
      source: source('M-2026-048', frpMemorandum),
    },
    {
      id: 'afrd', report: 'Agriculture, fisheries and rural development financing',
      applicability: v16 ? 'Review the applicable FRP v16 schedule. M-2026-048 ends the separate return for covered banks at the transition.'
        : 'Verify qualification of credits and the separate return for the effective period.',
      evidence: 'Qualifying credit balances and reconciliation to the applicable FRP schedule.',
      source: <>{source('Circular 1174', `${bsp}/Regulations/Issuances/2023/1174.pdf`)}{' · '}{source('M-2026-048', frpMemorandum)}</>,
    },
  ];
}

type FinanceCatalogue = {
  reports: { key: string; name: string; description: string; period: 'range' | 'as-of' | 'none' }[];
};

type NativeEvidence = {
  reportId: number;
  name: string;
  office: { id: number; name: string };
  readAt: string;
  currency: string | null;
  parameters: { from?: string; to?: string };
  columns: string[];
  rows: (string | null)[][];
};

type SourceState<T> = { state: 'loading' } | { state: 'ready'; value: T } | { state: 'error'; message: string };

const evidenceSources = [
  { key: 'balance-sheet', label: 'Balance Sheet' },
  { key: 'trial-balance', label: 'Trial Balance' },
] as const;

function sourceReadError(error: unknown, unavailable: string) {
  if (error instanceof RequestError) {
    if (error.status === 401) return 'Sign in again to read native reporting evidence.';
    if (error.status === 403) return 'Your role does not have permission to read this native source.';
    if (error.status === 404) return unavailable;
    if (error.status === 409) return 'The installed native report definition could not be qualified for this read.';
  }
  return 'The connection to the native reporting source failed.';
}

function ReportEvidence({ referenceDate, source }: { referenceDate: string; source: typeof evidenceSources[number] }) {
  const [read, setRead] = useState<SourceState<NativeEvidence>>();
  const pending = useRef<AbortController | null>(null);

  useEffect(() => () => pending.current?.abort(), []);

  async function load() {
    if (!referenceDate || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setRead({ state: 'loading' });
    try {
      const query = new URLSearchParams({ to: referenceDate });
      const result = await request<NativeEvidence>(`/finance/reports/${source.key}?${query}`, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (result?.parameters?.to !== referenceDate || !Array.isArray(result.rows)) {
        setRead({ state: 'error', message: 'The native response did not confirm the requested reference date and rows.' });
        return;
      }
      setRead({ state: 'ready', value: result });
    } catch (error) {
      if (!controller.signal.aborted) setRead({ state: 'error', message: sourceReadError(error, `The native ${source.label} is no longer available for this request.`) });
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }

  const result = read?.state === 'ready' ? read.value : undefined;

  return <VStack gap={3} hAlign="start">
    <Button label={`Read native ${source.label}`} busyLabel={`Reading ${source.label}…`} variant="secondary" onClick={load}
      isLoading={read?.state === 'loading'} isDisabled={!referenceDate} disabledReason="Enter a valid month-end reference date." />
    {referenceDate && !read && <Text type="supporting" color="secondary" role="status">
      No native source has been read for {referenceDate}. Read the report to verify its scope.
    </Text>}
    {read?.state === 'error' && <Banner status="error" role="alert" title="Native evidence unavailable" description={read.message} />}
    {result && <VStack gap={2} width="100%" role="status">
      <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'max-content minmax(0, 1fr)', gap: 'var(--spacing-2) var(--spacing-4)' }}>
        <dt><Text weight="semibold">Source report</Text></dt><dd style={{ margin: 0 }}><Text>{result.name}</Text></dd>
        <dt><Text weight="semibold">Report ID</Text></dt><dd style={{ margin: 0 }}><Text>{result.reportId}</Text></dd>
        <dt><Text weight="semibold">Reference date</Text></dt><dd style={{ margin: 0 }}><Text>{referenceDate}</Text></dd>
        <dt><Text weight="semibold">Office</Text></dt><dd style={{ margin: 0 }}><Text>{result.office.name} ({result.office.id})</Text></dd>
        <dt><Text weight="semibold">Currency</Text></dt><dd style={{ margin: 0 }}><Text>{result.currency ?? 'Unverified. The native report did not supply a currency.'}</Text></dd>
        <dt><Text weight="semibold">Read at</Text></dt><dd style={{ margin: 0, overflowWrap: 'anywhere' }}><Text><time dateTime={result.readAt}>{result.readAt}</time></Text></dd>
        <dt><Text weight="semibold">Rows received</Text></dt><dd style={{ margin: 0 }}><Text>{result.rows.length}</Text></dd>
      </dl>
      {result.rows.length === 0 && <Text type="supporting">The native report returned no rows for this scope. Account balances remain unverified.</Text>}
    </VStack>}
  </VStack>;
}

function ConnectedEvidence({ referenceDate }: { referenceDate: string }) {
  const [catalogue, setCatalogue] = useState<SourceState<FinanceCatalogue>>({ state: 'loading' });
  const [selected, setSelected] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    request<FinanceCatalogue>('/finance/reports', { signal: controller.signal }).then(
      (value) => { if (!controller.signal.aborted) setCatalogue({ state: 'ready', value }); },
      (error: unknown) => {
        if (!controller.signal.aborted) setCatalogue({ state: 'error', message: sourceReadError(error, 'The native report catalogue is unavailable.') });
      },
    );
    return () => controller.abort();
  }, []);

  const reports = catalogue.state === 'ready' ? catalogue.value?.reports : undefined;
  const qualifiedSources = evidenceSources.filter((candidate) => reports?.some(
    (report) => report.key === candidate.key && report.period === 'as-of',
  ));
  const sourceReport = qualifiedSources.find((candidate) => candidate.key === selected) ?? qualifiedSources[0];
  return <Section title="Native source evidence"
    description="Check the scope of an available native accounting report for internal preparation. BSP filings and approvals remain unavailable here.">
    {catalogue.state === 'loading' && <Text type="supporting" role="status">Checking the native report catalogue…</Text>}
    {catalogue.state === 'error' && <Banner status="error" role="alert" title="Native evidence unavailable" description={catalogue.message} />}
    {catalogue.state === 'ready' && !sourceReport && <Text type="supporting">An as-of Balance Sheet or Trial Balance is unavailable for this session.</Text>}
    {sourceReport && <VStack gap={3} hAlign="start">
      {qualifiedSources.length > 1 && <Selector label="Source report"
        options={qualifiedSources.map(({ key }) => ({ value: key, label: reports?.find((report) => report.key === key)?.name }))}
        value={sourceReport.key} onChange={setSelected} />}
      <ReportEvidence key={`${sourceReport.key}:${referenceDate}`} referenceDate={referenceDate} source={sourceReport} />
    </VStack>}
  </Section>;
}

export function BspReporting({ preview }: { preview: boolean }) {
  const [selectedProfile, setSelectedProfile] = useState('standalone');
  const [dateInput, setDateInput] = useState('');
  const profile = preview ? selectedProfile : 'unknown';
  const enteredDate = dateInput.trim();
  const referenceDate = isCalendarDate(enteredDate) ? enteredDate : '';
  const frpReferenceDate = referenceDate && isMonthEnd(referenceDate) ? referenceDate : '';
  const guidance = referenceDate && !frpReferenceDate
    ? 'Use a month-end reference date for FRP version guidance.'
    : frpGuidance(frpReferenceDate);
  const rows = reportChecklist(profile, frpReferenceDate);

  return <VStack gap={4} width="100%">
    <Banner status="info" title={preview ? 'Synthetic review' : 'Public reporting guidance'}
      description={preview ? 'Evaluate a fictional bank profile and reporting period. Bank evidence and BSP filing are unavailable in this review.'
        : 'The bank’s regulatory authority, reporting profile and filing permissions are unverified. Use authorized native source metadata for internal preparation where available.'} />
    <Section title="Reporting context">
      <VStack gap={3}>
        <FormLayout defaultOptionality="required">
          {preview && <Selector label="Synthetic bank profile" options={profiles} value={profile} onChange={setSelectedProfile} width="min(100%, 24rem)" />}
          <TextInput label="Reference period end" description="Enter a date in YYYY-MM-DD format. FRP guidance uses month-end dates."
            htmlName="bspReferencePeriod" value={dateInput} onChange={setDateInput} placeholder="YYYY-MM-DD"
            autoComplete="off" hasSpellCheck={false} hasClear width="min(100%, 24rem)"
            status={enteredDate && !referenceDate ? { type: 'error', message: 'Enter a valid calendar date in YYYY-MM-DD format.' } : undefined} />
        </FormLayout>
        <div role="status"><Text type="supporting">{guidance}</Text></div>
      </VStack>
    </Section>
    {!preview && <ConnectedEvidence referenceDate={frpReferenceDate} />}
    <Section title="Report checklist" description="Evidence requirements for Finance and Compliance to verify against the bank’s current reporting profile." padding={0}>
      <div role="region" aria-label="Philippines regulatory reporting checklist">
        <LedgerTable columns={columns} rows={rows} isSelectable={false} />
      </div>
    </Section>
  </VStack>;
}
