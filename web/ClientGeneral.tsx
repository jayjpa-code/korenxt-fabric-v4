import type { ReactNode } from 'react';
import { Text } from '@astryxdesign/core/Text';
import { Section, useTenant } from '@mifos/kasturi';
import { formatDate } from '@mifos/kasturi/format';
import type { ClientProfileRecord } from './api';

function Fields({ entries }: { entries: [string, ReactNode][] }) {
  return <dl className="fabric-client-fields">
    {entries.map(([label, value]) => <div key={label}>
      <dt><Text color="secondary">{label}</Text></dt>
      <dd>{value ?? '—'}</dd>
    </div>)}
  </dl>;
}

export function ClientGeneral({ record, readAt }: { record: ClientProfileRecord; readAt: string }) {
  const { client, general } = record;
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

  return <Section title="General" asOf={readAt} padding={0}>
    <div className="fabric-client-general">
      <Fields entries={identity} />
      <Fields entries={other} />
    </div>
  </Section>;
}
