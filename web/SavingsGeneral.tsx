import { useState } from 'react';
import { Text } from '@astryxdesign/core/Text';
import { Button, Money, Section, useTenant } from '@mifos/kasturi';
import { formatDate, formatMoney } from '@mifos/kasturi/format';
import type { SavingsGeneralField, SavingsGeneralRecord } from './api';

function ExternalIdentifier({ value }: { value: string }) {
  const [expanded, setExpanded] = useState(false);
  const short = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)
    ? value.slice(-12) : value.slice(-20);
  return <>
    <code data-kasturi-id="">{expanded ? value : short}</code>
    {short !== value && <Button label={expanded ? 'Show short ID' : 'Show full ID'}
      variant="ghost" size="sm" onClick={() => setExpanded(!expanded)} />}
  </>;
}

function FieldValue({ field, currency }: { field: SavingsGeneralField; currency: string }) {
  const tenant = useTenant({ currency });
  const { value, format } = field;
  if (value == null) return '—';
  if (format === 'identifier') return <ExternalIdentifier value={String(value)} />;
  if (format === 'date') return formatDate(String(value), { tenant });
  if (format === 'money') {
    const formatter = new Intl.NumberFormat(tenant.locale, {
      style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: 2, maximumFractionDigits: 2,
    });
    // Intl accepts an exact numeric string. This avoids rounded binary64 values before display.
    const exact = formatter.format(value as number).replace('-', '−');
    const amount = Number(value);
    return exact === formatMoney(amount, { tenant, precision: 2 })?.text
      ? <Money amount={amount} currency={currency} precision={2} variant="column" />
      : <span className="fabric-general-exact">{exact}</span>;
  }
  if (format === 'integer') return new Intl.NumberFormat(tenant.locale).format(value as number);
  if (format === 'rate' || format === 'decimal') {
    const display = new Intl.NumberFormat(tenant.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (format === 'rate' && value === '0') return '0 %';
    return `${display.format(value as number)}${format === 'rate' ? ' %' : ''}`;
  }
  return value;
}

function Fields({ heading, fields, currency }: { heading: string; fields: SavingsGeneralField[]; currency: string }) {
  return <Section title={heading} padding={0}>
    <dl className="fabric-client-fields">
      {fields.map(field => <div key={field.label}>
        <dt><Text color="secondary">{field.label}</Text></dt>
        <dd data-format={field.format}><FieldValue field={field} currency={currency} /></dd>
      </div>)}
    </dl>
  </Section>;
}

export function SavingsGeneral({ record }: { record: SavingsGeneralRecord }) {
  const { currency, overview, details, performance, summary } = record;
  return <div className="fabric-savings-general">
    {overview && <Fields heading="Account Overview" fields={overview} currency={currency} />}
    <div className="fabric-client-general">
      <div>
        <Fields heading="Savings Details" fields={details} currency={currency} />
        {performance && <Fields heading="Performance History" fields={performance} currency={currency} />}
      </div>
      <Fields heading="Account Summary" fields={summary} currency={currency} />
    </div>
  </div>;
}
