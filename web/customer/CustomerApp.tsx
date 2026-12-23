import { useCallback, useEffect, useState } from 'react';
import type { ComponentProps, FormEvent, ReactNode } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { FormLayout } from '@astryxdesign/core/FormLayout';
import { List, ListItem } from '@astryxdesign/core/List';
import { VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Theme } from '@astryxdesign/core/theme';
import { AppShell, Button, LedgerTable, Money, PhoneShell, Section, StatusChip, TenantProvider } from '@mifos/kasturi';
import type { LedgerColumn, Portal, StatusChipProps } from '@mifos/kasturi';
import { kasturiTheme } from '@mifos/kasturi/theme';
import { customerRead, CustomerError, signIn, signOut, verifyCode } from './api';
import type {
  Account, AccountKind, Bank, CustomerProfile, Decimal, HistoryPage, LoanDetail, LoanSummary,
  LoginChallenge, SavingsDetail, SavingsSummary,
} from './api';

type Route = { screen: 'accounts' } | { screen: 'profile' } | { screen: 'detail'; kind: AccountKind; id: number };
const tabs: NonNullable<ComponentProps<typeof PhoneShell>['tabs']> = [
  { id: 'accounts', label: 'Accounts', icon: 'kasturi:book-open', href: '#accounts' },
  { id: 'profile', label: 'Profile', icon: 'kasturi:users', href: '#profile' },
];
const portals: Portal[] = [{
  id: 'banking', label: 'Banking', icon: 'kasturi:landmark', desc: 'Customer banking',
  nav: [['Banking', tabs.map(({ id, label }) => [id, label])]],
}];

function routeFromHash(): Route {
  if (location.hash === '#profile') return { screen: 'profile' };
  const match = /^#(savings|loans)\/([1-9]\d*)$/.exec(location.hash);
  if (match && Number.isSafeInteger(Number(match[2]))) {
    return { screen: 'detail', kind: match[1] as AccountKind, id: Number(match[2]) };
  }
  return { screen: 'accounts' };
}

const navigate = (path: string) => { location.hash = path; };

function usePhone() {
  const [phone, setPhone] = useState(() => matchMedia('(max-width: 639px)').matches);
  useEffect(() => {
    const query = matchMedia('(max-width: 639px)');
    const change = () => setPhone(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  return phone;
}

function unavailableStatus(code: string | null): StatusChipProps {
  const state = code?.split('.').slice(1).join(' ') || code;
  const label = state ? state[0].toUpperCase() + state.slice(1) : 'Unavailable';
  const tone = state === 'active' ? 'success' : /pending|submitted/.test(state ?? '') ? 'warning' : 'neutral';
  return { label, tone, size: 'sm' };
}

function NativeMoney({ amount, currency }: { amount: Decimal | undefined; currency: string | null | undefined }) {
  if (amount == null || !currency) return <Text color="secondary">Unavailable</Text>;
  const value = Number(amount);
  const canonical = amount.includes('.') ? amount.replace(/0+$/, '').replace(/\.$/, '') : amount;
  if (Number.isFinite(value) && String(value) === canonical) {
    const precision = Math.max(2, amount.split(".")[1]?.length ?? 0);
    if (precision <= 20) return <Money amount={value} currency={currency} scale="none" precision={precision} />;
  }
  return <span className="kasturi-money">{currency} {amount}</span>;
}

function Message({ error, retry }: { error: unknown; retry?: () => void }) {
  const status = error instanceof CustomerError ? error.status : undefined;
  const title = status === 403 ? 'Account access denied' : status === 404 ? 'Account unavailable' : 'Customer banking unavailable';
  return <Banner role="alert" status="error" title={title}
    description={status === 403 || status === 404 ? 'This record cannot be opened with the current customer account.' : 'Check your session or try the request again.'}
    endContent={retry && status !== 403 && status !== 404 ? <Button label="Retry" onClick={retry} /> : undefined} />;
}

function useRead<T>(path: string, onExpired: () => void) {
  const [state, setState] = useState<{ path: string; data?: T; error?: unknown }>();
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    customerRead<T>(path, controller.signal).then(
      data => { if (!controller.signal.aborted) setState({ path, data }); },
      error => {
        if (controller.signal.aborted) return;
        if (error instanceof CustomerError && error.status === 401) onExpired();
        else setState({ path, error });
      },
    );
    return () => controller.abort();
  }, [path, revision, onExpired]);

  return {
    ...(state?.path === path ? state : undefined),
    retry: () => { setState(undefined); setRevision(previous => previous + 1); },
  };
}

function SignIn({ onSignIn }: { onSignIn: (profile: CustomerProfile) => void }) {
  const [challenge, setChallenge] = useState<LoginChallenge>();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      if (challenge) {
        await verifyCode(challenge.challengeToken, token.trim());
        onSignIn(await customerRead<CustomerProfile>('/user/profile'));
      } else {
        setChallenge(await signIn(email.trim(), password));
        setPassword('');
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return <Section className="customer-sign-in" title={challenge ? 'Check your email' : 'Customer sign in'}
    description={challenge?.sentTo ? `Enter the code sent to ${challenge.sentTo}.` : undefined}>
    <form onSubmit={submit}>
      <VStack gap={4}>
        <FormLayout defaultOptionality="required">
          {challenge
            ? <TextInput label="Verification code" value={token} onChange={setToken} autoComplete="one-time-code" />
            : <>
              <TextInput label="Email" type="email" value={email} onChange={setEmail} autoComplete="username" />
              <TextInput label="Password" type="password" value={password} onChange={setPassword} autoComplete="current-password" />
            </>}
        </FormLayout>
        {failed && <Banner role="alert" status="error" title={challenge ? 'Could not verify this code' : 'Could not sign in'}
          description={challenge ? 'Check the code or start sign-in again.' : 'Check your details and try again.'} />}
        <Button type="submit" label={challenge ? 'Verify code' : 'Sign in'} variant="primary" isLoading={busy}
          isDisabled={challenge ? !token.trim() : !email.trim() || !password}
          disabledReason={challenge ? "Enter your verification code." : "Enter your email and password."} />
        {challenge && <Button label="Start again" type="button" onClick={() => {
          setChallenge(undefined); setToken(''); setFailed(false);
        }} isDisabled={busy} disabledReason="Wait for the verification request to finish." />}
      </VStack>
    </form>
  </Section>;
}

function Facts({ items }: { items: [string, ReactNode][] }) {
  return <dl className="customer-facts">{items.map(([label, content]) =>
    <div key={label}><dt>{label}</dt><dd>{content ?? 'Unavailable'}</dd></div>)}</dl>;
}

function Profile({ user }: { user: CustomerProfile }) {
  return <Section title="Profile">
    <Facts items={[
      ['Name', user.displayName], ['Customer account number', user.accountNo], ['Member since', user.memberSince],
      ['Email', user.maskedEmail], ['Mobile', user.maskedMobile],
    ]} />
  </Section>;
}

function AccountList({ heading, kind, rows }: { heading: string; kind: AccountKind; rows: (Account & { balance: Decimal })[] }) {
  return <Section title={heading} padding={rows.length ? 0 : 4}>
    {rows.length ? <List hasDividers>{rows.map(account => {
      const product = account.productName ?? 'Account';
      return <ListItem key={account.id} label={product} description={
        <span className="customer-list-label"><span>{account.accountNo ?? 'Account number unavailable'}</span>
          <StatusChip {...unavailableStatus(account.status)} /></span>}
        href={`#${kind}/${account.id}`}
        endContent={<NativeMoney amount={account.balance} currency={account.currency} />} />;
    })}</List> : <Text>No {heading.toLowerCase()} available.</Text>}
  </Section>;
}

function Accounts({ onExpired }: { onExpired: () => void }) {
  const { data, error, retry } = useRead<{ savings: SavingsSummary[]; loans: LoanSummary[] }>('/summary/accounts', onExpired);
  if (error) return <Message error={error} retry={retry} />;
  if (!data) return <Text role="status">Loading accounts…</Text>;
  return <>
    <AccountList heading="Savings" kind="savings" rows={data.savings.map(account => ({ ...account, balance: account.accountBalance }))} />
    <AccountList heading="Loans" kind="loans" rows={data.loans.map(account => ({ ...account, balance: account.loanBalance }))} />
  </>;
}

const historyColumns: LedgerColumn[] = [
  { key: 'type', header: 'Transaction', list: 'title' },
  { key: 'date', header: 'Date', type: 'date' },
  { key: 'amount', header: 'Amount', list: 'amount', render(value, row) {
    return <NativeMoney amount={value as Decimal} currency={row.currency} />;
  } },
];

function History({ path, onExpired }: { path: string; onExpired: () => void }) {
  const { data, error, retry } = useRead<HistoryPage>(`${path}/transactions`, onExpired);
  if (error) return <Message error={error} retry={retry} />;
  return <Section title="Recent activity" padding={0} footer={data && data.totalPages > 1
    ? <Text color="secondary">Showing the first page of recent transactions.</Text> : undefined}>
    <LedgerTable caption="Recent activity" className="customer-money-ledger" isSelectable={false} isLoading={!data}
      empty={{ title: 'No activity', body: 'This account has no recorded transactions.' }}
      columns={historyColumns} rows={data?.content.map(entry => ({
        id: String(entry.id), type: entry.type?.split('.').slice(-1)[0] ?? 'Transaction',
        date: entry.date, amount: entry.amount, currency: entry.currency ?? undefined,
      })) ?? []} />
  </Section>;
}

function AccountDetail({ kind, id, onExpired }: { kind: AccountKind; id: number; onExpired: () => void }) {
  const path = `/${kind}/${id}`;
  const { data, error, retry } = useRead<SavingsDetail | LoanDetail>(path, onExpired);
  if (error) return <Message error={error} retry={retry} />;
  if (!data) return <Text role="status">Loading account…</Text>;
  const amount = (value: Decimal) => <NativeMoney amount={value} currency={data.currency} />;
  const amounts: [string, ReactNode][] = 'balance' in data
    ? [['Ledger balance', amount(data.balance)], ['Available balance', amount(data.availableBalance)]]
    : [['Outstanding', amount(data.totalOutstanding)], ['Next due date', data.nextDueDate], ['Next due amount', amount(data.nextDueAmount)]];
  return <>
    <Section title={data.productName ?? 'Account details'}>
      <Facts items={[
        ['Account number', data.accountNo], ['Status', <StatusChip {...unavailableStatus(data.status)} />], ...amounts,
      ]} />
    </Section>
    <History path={path} onExpired={onExpired} />
  </>;
}

export function CustomerApp() {
  const [bank, setBank] = useState<Bank>();
  const [configError, setConfigError] = useState<unknown>();
  const [user, setUser] = useState<CustomerProfile | null>();
  const [sessionError, setSessionError] = useState<unknown>();
  const [working, setWorking] = useState(false);
  const [route, setRoute] = useState<Route>(routeFromHash);
  const phone = usePhone();

  useEffect(() => {
    const controller = new AbortController();
    fetch('/fabric/customer-profile', { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new CustomerError(response.status);
        setBank((await response.json()).bank);
      }).catch(error => { if (!controller.signal.aborted) setConfigError(error); });
    customerRead<CustomerProfile>('/user/profile', controller.signal).then(
      profile => { if (!controller.signal.aborted) setUser(profile); },
      error => {
        if (controller.signal.aborted) return;
        setUser(null);
        if (!(error instanceof CustomerError) || error.status !== 401) setSessionError(error);
      },
    );
    const update = () => setRoute(routeFromHash());
    window.addEventListener('hashchange', update);
    return () => { controller.abort(); window.removeEventListener('hashchange', update); };
  }, []);

  useEffect(() => {
    if (!bank) return;
    const root = document.documentElement;
    const palette = [
      ['--customer-primary', bank.appearance.primary],
      ['--customer-interactive', bank.appearance.interactive],
      ['--customer-canvas', bank.appearance.canvas],
    ];
    document.documentElement.lang = bank.locale;
    document.title = `${bank.name} · Customer banking`;
    for (const [key, color] of palette) {
      if (/^#[a-f\d]{6}$/i.test(color)) root.style.setProperty(key, color);
    }
    return () => palette.forEach(([key]) => root.style.removeProperty(key));
  }, [bank]);

  const expire = useCallback(() => { setUser(null); setSessionError(undefined); navigate('accounts'); }, []);

  async function logout() {
    setWorking(true);
    setSessionError(undefined);
    try {
      await signOut();
      expire();
    } catch (error) {
      if (error instanceof CustomerError && error.status === 401) expire();
      else setSessionError(error);
    } finally {
      setWorking(false);
    }
  }

  const title = !user ? bank?.name ?? 'Customer banking' : route.screen === 'accounts' ? 'Accounts'
    : route.screen === 'profile' ? 'Profile' : route.kind === 'savings' ? 'Savings account' : 'Loan account';
  const body = <div className="customer-layout">
    {configError || sessionError ? <Message error={configError || sessionError} /> : null}
    {bank && user === undefined && <Text role="status">Checking customer session…</Text>}
    {bank && user === null && <SignIn onSignIn={profile => { setSessionError(undefined); setUser(profile); }} />}
    {user && route.screen === 'accounts' && <Accounts onExpired={expire} />}
    {user && route.screen === 'profile' && <Profile user={user} />}
    {user && route.screen === 'detail' && <AccountDetail kind={route.kind} id={route.id} onExpired={expire} />}
    <Text type="supporting" color="secondary">Powered by KoreNXT</Text>
  </div>;
  const action = user ? <Button label="Sign out" onClick={logout} isLoading={working} /> : undefined;
  const signedInTitle = user && route.screen !== 'detail' ? user.displayName : bank?.name;

  return <Theme theme={kasturiTheme} mode="light">
    <TenantProvider locale={bank?.locale} currency={bank?.currency} timeZone={bank?.timeZone} className={bank?.logoAvailable ? "customer-app customer-app--with-logo" : "customer-app"}>
      {phone
        ? <PhoneShell title={title} subtitle={signedInTitle} institution={{ name: bank?.name }}
          back={user && route.screen === 'detail' ? { label: 'Back to accounts', href: '#accounts' } : undefined}
          actions={action} tabs={user ? tabs : undefined} tab={route.screen === 'profile' ? 'profile' : 'accounts'}>{body}</PhoneShell>
        : <AppShell title={title} institution={{ name: bank?.name }} user={user ? { name: user.displayName ?? undefined } : undefined}
          portal="banking" nav={route.screen === 'profile' ? 'profile' : 'accounts'} portals={portals} sidebar={user ? 'expanded' : 'collapsed'}
          onNavigate={(_, nav) => { if (user) navigate(nav); }} actions={action} environment="Synthetic review"
          meta={signedInTitle ? [signedInTitle] : undefined}
          crumbs={user && route.screen === 'detail' ? ['Accounts', title] : undefined}>{body}</AppShell>}
    </TenantProvider>
  </Theme>;
}
