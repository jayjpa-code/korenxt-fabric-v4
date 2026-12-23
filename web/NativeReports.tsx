import { useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { FormLayout } from '@astryxdesign/core/FormLayout';
import { Heading } from '@astryxdesign/core/Heading';
import { Link } from '@astryxdesign/core/Link';
import { Selector } from '@astryxdesign/core/Selector';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Button, Section } from '@mifos/kasturi';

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

export function NativeReports({ preview }: { preview: boolean }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(allCategories);
  const searchWords = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = references.filter((report) => {
    const searchText = `${report.name} ${report.category} ${report.description} ${report.parameters} ${report.formats}`.toLowerCase();
    return (category === allCategories || report.category === category) && searchWords.every((word) => searchText.includes(word));
  });

  return <VStack gap={4} className="fabric-report-catalogue">
    <Section title="Native report reference" count={`${matches.length} of ${references.length}`}>
      <VStack gap={4}>
        <Banner status="info" title={preview ? 'Reference preview' : 'Installed report availability unverified'}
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
    </Section>
    <Section title="Manage Reports">
      <VStack gap={2}>
        <Text>Report administration uses the native Mifos workflow. Authorized administrators manage definitions, parameters and user reports there. Native core reports have restricted editing and are protected from deletion.</Text>
        <Text type="supporting">This reference has no report runner, export or administration actions.</Text>
        <Link href={manageReports}>Manage Reports documentation</Link>
      </VStack>
    </Section>
  </VStack>;
}
