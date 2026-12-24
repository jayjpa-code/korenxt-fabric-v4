import type { ReactNode } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Section, useTenant } from '@mifos/kasturi';
import { formatDate } from '@mifos/kasturi/format';
import type { ClientPortfolioRecord } from './api';
import { ClientPortfolio } from './ClientPortfolio';

function Fields({ entries }: { entries: [string, ReactNode][] }) {
  return <dl className="fabric-client-fields">
    {entries.map(([label, value]) => <div key={label}>
      <dt><Text color="secondary">{label}</Text></dt>
      <dd>{value ?? '—'}</dd>
    </div>)}
  </dl>;
}

export function ClientGeneral({ record, readAt, writesEnabled }: { record: ClientPortfolioRecord; readAt: string; writesEnabled: boolean }) {
  const { client, general, portfolio } = record;
  const tenant = useTenant({});
  const identity: [string, ReactNode][] = [
    ['Office', client.officeName],
    ['Client', <code data-kasturi-id="">{client.accountNo}</code>],
    ['External Id', general.externalId && <code data-kasturi-id="">{general.externalId}</code>],
    ...(general.activationDate
      ? [['Activation Date', formatDate(general.activationDate, { tenant })] as [string, string]]
      : []),
    ['Staff', general.staffName ?? 'Unassigned'],
  ];
  const other: [string, ReactNode][] = [
    ...(general.groups.length ? [['Member Of', general.groups.join(', ')] as [string, string]] : []),
    ...(general.clientType ? [['Client Type', general.clientType] as [string, string]] : []),
    ['Mobile Number', general.mobileNo],
    ['Email', general.emailAddress],
  ];

  return <VStack gap={4}>
    <Section title="General" asOf={readAt} padding={0}>
      <div className="fabric-client-general">
        <Fields entries={identity} />
        <Fields entries={other} />
      </div>
    </Section>
    <ClientPortfolio clientId={client.id} portfolio={portfolio} writesEnabled={writesEnabled} />
    <Banner status="info" title="Additional views unavailable"
      description="Performance History, Upcoming Charges, fixed and recurring deposits, shares, and collaterals are unavailable in this review." />
  </VStack>;
}
