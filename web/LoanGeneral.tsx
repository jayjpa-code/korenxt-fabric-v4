import { LedgerTable, Section } from '@mifos/kasturi';
import type { LedgerColumn } from '@mifos/kasturi';
import type { LoanGeneralRecord } from './api';
import { GeneralFields, GeneralFieldValue } from './GeneralFields';

function LoanSummary({ summary, currency }: { summary: NonNullable<LoanGeneralRecord['summary']>; currency: string }) {
  function amountColumn(key: string, header: string): LedgerColumn {
    return {
      key,
      header,
      // Typed LedgerTable cells bypass render and expect a JavaScript number.
      render: value => <GeneralFieldValue field={{ label: header, value: value as string | null, format: 'money' }}
        currency={currency} />,
    };
  }
  const columns: LedgerColumn[] = [
    { key: 'label', header: '', list: 'title' },
    amountColumn('original', 'Original'),
    ...(summary.showCreditAdjustments ? [amountColumn('adjustments', 'Credit Adjustments')] : []),
    amountColumn('paid', 'Paid'),
    amountColumn('waived', 'Waived'),
    amountColumn('writtenOff', 'Written Off'),
    { ...amountColumn('outstanding', 'Outstanding'), list: 'amount' },
    amountColumn('overdue', 'Over Due'),
  ];
  return <Section title="Loan Summary" padding={0}>
    <LedgerTable className="fabric-loan-summary" caption="Loan Summary" columns={columns}
      rows={summary.rows.map(row => ({ id: row.label, ...row }))}
      isSelectable={false} />
  </Section>;
}

export function LoanGeneral({ record }: { record: LoanGeneralRecord }) {
  const { currency, performance, summary, details, purpose } = record;
  return <div className="fabric-account-general">
    {performance && <GeneralFields heading="Performance History" fields={performance} currency={currency} />}
    {summary && <LoanSummary summary={summary} currency={currency} />}
    <GeneralFields heading="Loan Details" fields={details} currency={currency} />
    {purpose && <GeneralFields heading="Loan Purpose" fields={purpose} currency={currency} />}
  </div>;
}
