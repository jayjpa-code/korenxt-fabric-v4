import { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { FormLayout } from '@astryxdesign/core/FormLayout';
import { Heading } from '@astryxdesign/core/Heading';
import { Icon } from '@astryxdesign/core/Icon';
import { Link } from '@astryxdesign/core/Link';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Spinner } from '@astryxdesign/core/Spinner';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Theme } from '@astryxdesign/core/theme';
import { AppShell, Button, KasturiPortals, KpiTile, LedgerTable, Money, Section, StatusChip, TenantProvider, useTenant } from '@mifos/kasturi';
import type { LedgerColumn, LedgerRow, StatusChipProps } from '@mifos/kasturi';
import { kasturiTheme } from '@mifos/kasturi/theme';
import { request, RequestError } from './api';
import type { Account, AccountKind, AccountRecord, BankProfile, Client, ClientPortfolioRecord, ClientRecord, LoanGeneralRecord, SavingsAction, SavingsGeneralRecord, SavingsHistoryRecord, SavingsTransactionRecord, Session } from './api';
import { ClientGeneral } from './ClientGeneral';
import { SavingsActions } from './SavingsActions';
import type { SavingsAttempt } from './SavingsActions';
import { SavingsGeneral } from './SavingsGeneral';
import { SavingsTransactionDetails } from './SavingsTransactionDetails';
import { SavingsTransactions } from './SavingsTransactions';
import { LoanGeneral } from './LoanGeneral';
import { BspReporting } from './BspReporting';
import { Finance } from './Finance';
import { NativeReports } from './NativeReports';

type Navigate = (path: string, replace?: boolean) => void;
type StaffSession = Session & { user: NonNullable<Session['user']> };
type Load<T> = { data: T; readAt: string; error?: never } | { data?: never; readAt?: never; error: Error };

const nativeSavingsActions = ['deposit', 'withdrawal'] as const satisfies readonly SavingsAction[];

function savingsLockKey(bankId: string, accountPath: string) {
  return `fabric:savings-review:${bankId}:${accountPath}`;
}

function readSavingsLock(key: string): SavingsAttempt | undefined {
  try {
    const saved = sessionStorage.getItem(key);
    if (!saved) return;
    if (saved === 'deposit' || saved === 'withdrawal') return { command: saved, stage: 'unknown' };
    const { command, requestReference } = JSON.parse(saved);
    if (command === 'deposit' || command === 'withdrawal') {
      return { command, stage: 'unknown', requestReference: typeof requestReference === 'string' ? requestReference : undefined };
    }
  } catch {
    // The in-memory review state still protects the current page.
  }
}

function storeSavingsLock(key: string, attempt?: SavingsAttempt) {
  try {
    if (attempt) sessionStorage.setItem(key, JSON.stringify({
      command: attempt.command, requestReference: attempt.requestReference,
    }));
    else sessionStorage.removeItem(key);
  } catch {
    // The in-memory review state still protects the current page.
  }
}

const clientPortal = KasturiPortals.find(({ id }) => id === 'clients')!;
const accountingPortal = KasturiPortals.find(({ id }) => id === 'accounting')!;
const financePages = [
  { id: 'finance', title: 'Finance', path: '/finance', Page: Finance },
  { id: 'reports', title: 'Native reports', path: '/finance/reports', Page: NativeReports },
  { id: 'bsp', title: 'BSP reporting', path: '/finance/bsp', Page: BspReporting },
];
const portals: typeof KasturiPortals = [
  { ...clientPortal, nav: [['Find', [['clients', 'All clients']]]] },
  { ...accountingPortal, label: 'Finance', desc: 'Journals, accounts and reporting',
    nav: [['Finance workspace', financePages.map(({ id, title }) => [id, title])]] },
];

function useRead<T>(path: string | null) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{ path: string; revision: number; result: Load<T> }>();
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const complete = (result: Load<T>) => {
      if (!controller.signal.aborted) setState({ path, revision, result });
    };
    request<T>(path, { signal: controller.signal }).then(
      (data) => complete({ data, readAt: new Date().toISOString() }),
      (error: Error) => complete({ error }),
    );
    return () => controller.abort();
  }, [path, revision]);
  const current = path && state?.path === path ? state : undefined;
  return {
    result: current?.result,
    loading: Boolean(path && current?.revision !== revision),
    refresh: () => setRevision((previous) => previous + 1),
  };
}

function useRoute() {
  const [location, setLocation] = useState(window.location.pathname + window.location.search);
  useEffect(() => {
    const update = () => setLocation(window.location.pathname + window.location.search);
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);
  const navigate: Navigate = (path, replace = false) => {
    if (replace) window.history.replaceState(null, '', path);
    else if (window.location.pathname + window.location.search !== path) window.history.pushState(null, '', path);
    setLocation(path);
    window.scrollTo(0, 0);
  };
  return { url: new URL(location, window.location.origin), navigate };
}

function RecordLink({ to, navigate, children }: { to: string; navigate: Navigate; children: ReactNode }) {
  return <Link href={to} weight="semibold" onClick={(event) => {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    navigate(to);
  }}>{children}</Link>;
}

function useBankTheme(profile?: BankProfile) {
  const [logoReady, setLogoReady] = useState(false);
  useEffect(() => {
    if (!profile) return;
    const page = document.documentElement;
    page.lang = profile.locale;
    document.title = `${profile.name} · KoreNXT Fabric`;
    const tokens = [
      ['--fabric-primary', profile.appearance?.primary],
      ['--fabric-interactive', profile.appearance?.interactive],
      ['--fabric-canvas', profile.appearance?.canvas],
    ] as const;
    for (const [name, value] of tokens) {
      if (value && /^#[a-f\d]{6}$/i.test(value)) page.style.setProperty(name, value);
    }
    let active = true;
    if (profile.logoAvailable) {
      const mark = new Image();
      mark.onload = () => {
        if (!active) return;
        page.dataset.fabricLogo = '';
        setLogoReady(true);
      };
      mark.src = '/brand/logo';
    }
    return () => {
      active = false;
      setLogoReady(false);
      delete page.dataset.fabricLogo;
      for (const [name] of tokens) page.style.removeProperty(name);
    };
  }, [profile]);
  return logoReady;
}

function statusProps(status: string): StatusChipProps {
  const normalized = status.trim().toLowerCase();
  const tone = /^(active|approved|current)$/.test(normalized) ? 'success'
    : /pending|submitted|awaiting/.test(normalized) ? 'warning' : 'neutral';
  return { tone, label: status || 'Unavailable', size: 'sm' };
}

function useAmount(amount: Account['balance'], currency?: string) {
  const tenant = useTenant({ currency });
  const format = new Intl.NumberFormat(tenant.locale, { style: 'currency', currency: tenant.currency });
  const numeric = amount == null ? null : Number(amount);
  // Intl takes decimal strings directly. If conversion would change the display,
  // retain the precise decimal instead of passing it to Money as a binary64 value.
  const exact = amount != null && typeof amount === 'string' && format.format(amount as unknown as number) !== format.format(numeric!)
    ? format.format(amount as unknown as number).replace('-', '−') : undefined;
  return { exact, numeric, currency: tenant.currency };
}

function Amount({ value, currency }: { value: Account['balance']; currency?: string }) {
  const amount = useAmount(value, currency);
  return amount.exact
    ? <span className="kasturi-money" data-kasturi-money="" data-variant="column">{amount.exact}</span>
    : <Money amount={amount.numeric} currency={amount.currency} variant="column" />;
}

function BalanceFigure({ label, value, currency }: { label: string; value: Account['balance']; currency?: string }) {
  const amount = useAmount(value, currency);
  return amount.exact
    ? <VStack padding={4} gap={1}><Text type="supporting" color="secondary">{label}</Text><Heading level={3}><Amount value={value} currency={currency} /></Heading></VStack>
    : <KpiTile variant="flush" label={label} amount={amount.numeric} currency={amount.currency} scale="none" />;
}

function Failure({ error, retry }: { error: Error; retry?: () => void }) {
  const status = error instanceof RequestError ? error.status : undefined;
  const title = status === 403 ? 'Access denied' : status === 401 ? 'Sign-in required' : status === 404 ? 'Record unavailable' : 'Request could not be completed';
  return <Banner role="alert" status="error" title={title}
    description={error instanceof RequestError ? error.message : 'Check the connection and try again.'}
    endContent={retry && status !== 403 && status !== 404 ? <Button label="Retry" variant="secondary" onClick={retry} /> : undefined} />;
}

function Loading({ label }: { label: string }) {
  return <HStack role="status" gap={2} vAlign="center"><Spinner size="sm" aria-label="" /><Text color="secondary">{label}</Text></HStack>;
}

function SignIn({ session, logoReady, onSignedIn }: { session: Session; logoReady: boolean; onSignedIn: (value: Session) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error>();
  const preview = session.mode === 'preview';
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!preview && (!username.trim() || !password)) {
      setError(new RequestError(400, 'Enter your username and password.'));
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      onSignedIn(await request<Session>('/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(preview ? {} : { username, password }),
      }));
    } catch (reason) {
      setError(reason instanceof Error ? reason : new Error('Sign-in failed.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="fabric-entry">
      <VStack gap={4} width="100%">
        <HStack gap={3} vAlign="center">
          {logoReady ? <img className="fabric-entry-mark" src="/brand/logo" alt="" /> : <Icon icon="kasturi:landmark" size="lg" color="accent" />}
          <Heading level={2} accessibilityLevel={1}>{session.profile.name}</Heading>
        </HStack>
        <Section title={preview ? 'Staff workspace preview' : 'Staff sign-in'}
          description={preview ? 'Explore Client 360, Finance and Reports with synthetic sample records.' : 'Sign in with your assigned staff account.'}>
          <form onSubmit={submit}>
            <VStack gap={4}>
              {!preview && <FormLayout defaultOptionality="required">
                <TextInput label="Username" value={username} onChange={setUsername} htmlName="username" autoComplete="username" autoCapitalize="none" hasAutoCorrect={false} hasSpellCheck={false} hasAutoFocus />
                <TextInput label="Password" value={password} onChange={setPassword} htmlName="password" type="password" autoComplete="current-password" />
              </FormLayout>}
              {error && <Failure error={error} />}
              <Button type="submit" label={preview ? 'Open preview' : 'Sign in'} busyLabel="Opening workspace…" variant="primary" isLoading={busy} />
            </VStack>
          </form>
        </Section>
        <Text type="supporting" color="secondary">Powered by KoreNXT</Text>
      </VStack>
    </main>
  );
}

function Directory({ initialQuery, navigate }: { initialQuery: string; navigate: Navigate }) {
  const [query, setQuery] = useState(initialQuery);
  useEffect(() => setQuery(initialQuery), [initialQuery]);
  const { result, loading, refresh } = useRead<{ clients: Client[] }>(`/clients?q=${encodeURIComponent(initialQuery)}`);
  const clients = result?.data?.clients ?? [];
  const columns: LedgerColumn[] = [
    { key: 'name', header: 'Client', render: (name, row) => <RecordLink to={`/clients/${row.id}`} navigate={navigate}>{String(name)}</RecordLink> },
    { key: 'number', header: 'Client number', type: 'id' },
    { key: 'office', header: 'Office' },
    { key: 'status', header: 'Status', type: 'status' },
  ];
  const rows = clients.map((client) => ({ id: String(client.id), name: client.displayName, number: client.accountNo, office: client.officeName, status: statusProps(client.status) }));
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = query.trim();
    if (term === initialQuery) refresh();
    else navigate(term ? `/clients?q=${encodeURIComponent(term)}` : '/clients');
  }
  return (
    <Section title="All clients" count={result?.data ? rows.length : undefined} padding={0}>
      <form onSubmit={search} role="search">
        <HStack padding={3} gap={2} vAlign="end" wrap="wrap">
          <TextInput type="search" label="Client name" placeholder="Search by client name" value={query}
            onChange={(value) => setQuery(value.slice(0, 100))} startIcon="search" width={260} />
          <Button type="submit" variant="primary" label="Search" />
          {(initialQuery || query) && <Button variant="ghost" label="Clear" onClick={() => { setQuery(''); navigate('/clients'); }} />}
        </HStack>
      </form>
      {result?.error ? <Failure error={result.error} retry={refresh} /> : <LedgerTable caption="Client directory" columns={columns}
        rows={rows} isLoading={loading} isSelectable={false} empty={{ title: 'No clients found', body: 'Try a different client name.' }} />}
    </Section>
  );
}

function ClientDetails({ record, navigate, readAt }: { record: ClientRecord; navigate: Navigate; readAt: string }) {
  const accounts = [
    ...record.savings.map((account) => ({ account, kind: 'savings', type: 'Savings' })),
    ...record.loans.map((account) => ({ account, kind: 'loans', type: 'Loan' })),
  ];
  const rows = accounts.map(({ account, kind, type }) => ({
    id: `${kind}-${account.id}`, name: account.productName, kind: type, number: account.accountNo, status: statusProps(account.status),
    balance: account.balance, currency: account.currency, href: `/clients/${record.client.id}/${kind}/${account.id}`,
  }));
  const columns: LedgerColumn[] = [
    { key: 'name', header: 'Account', render: (name, row) => <RecordLink to={String(row.href)} navigate={navigate}>{String(name)}</RecordLink> },
    { key: 'kind', header: 'Type' },
    { key: 'number', header: 'Number', type: 'id' },
    { key: 'status', header: 'Status', type: 'status' },
    { key: 'balance', header: 'Balance', list: 'amount', render: (value, row) => <Amount value={value as Account['balance']} currency={row.currency} /> },
  ];
  const { savings, loans } = record.restricted ?? {};
  return <>
    <Section title="Relationship" asOf={readAt} padding={0}>
      <div className="fabric-figures">
        {!savings && record.savings.length === 1
          ? <BalanceFigure label="Savings ledger balance" value={record.savings[0].balance} currency={record.savings[0].currency} />
          : <KpiTile variant="flush" label="Visible savings accounts" amount={record.savings.length} unit=" " />}
        {!loans && record.loans.length === 1
          ? <BalanceFigure label="Loan outstanding balance" value={record.loans[0].balance} currency={record.loans[0].currency} />
          : <KpiTile variant="flush" label="Visible loan accounts" amount={record.loans.length} unit=" " />}
      </div>
    </Section>
    <Section title="Accounts" count={rows.length} padding={0}>
      {savings && <Banner status="warning" role="status" title="Your role cannot open some savings accounts." />}
      {loans && <Banner status="warning" role="status" title="Your role cannot open some loan accounts." />}
      <LedgerTable className="fabric-money-ledger" caption="Linked accounts" columns={columns} rows={rows} isSelectable={false} empty={{ title: 'No accounts are visible for this client' }} />
    </Section>
  </>;
}

function AccountDetails({ account, kind, readAt, transactionPath, navigate }: {
  account: Account; kind: AccountKind; readAt: string; transactionPath?: string; navigate: Navigate;
}) {
  const savings = kind === 'savings';
  const label = savings ? 'Ledger balance' : 'Outstanding balance';
  const list = account.transactions;
  const transactions: LedgerRow[] = (list ?? []).map((transaction) => ({
    id: String(transaction.id), date: transaction.date, type: transaction.type,
    ref: String(transaction.id), amount: transaction.amount, currency: account.currency,
  }));
  const columns: LedgerColumn[] = [
    { key: 'date', header: 'Date', type: 'date' },
    transactionPath
      ? { key: 'ref', header: 'Reference', list: 'title', render: value => (
        <RecordLink to={`${transactionPath}/${String(value)}`} navigate={navigate}>
          <code data-kasturi-id="">Transaction {String(value)}</code>
        </RecordLink>
      ) }
      : { key: 'ref', header: 'Reference', type: 'id' },
    { key: 'type', header: 'Type' },
    { key: 'amount', header: 'Amount', list: 'amount', render: (value, row) => <Amount value={value as Account['balance']} currency={row.currency} /> },
  ];
  return <>
    <Section title={savings ? 'Balance' : 'Position'} asOf={readAt} padding={0}>
      <div className="fabric-figures">
        <BalanceFigure label={label} value={account.balance} currency={account.currency} />
      </div>
    </Section>
    {savings && <Section title="Recent transactions" count={list?.length} padding={0}>
      <LedgerTable className="fabric-money-ledger" caption="Recent transactions" columns={columns} rows={transactions} isSelectable={false}
        empty={{ title: list ? 'No transactions to display' : 'Transaction history is unavailable' }} />
    </Section>}
  </>;
}

function Workspace({ session, url, navigate, onSignedOut }: {
  session: StaffSession; url: URL; navigate: Navigate; onSignedOut: () => void;
}) {
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<Error>();
  const [savingsAttempts, setSavingsAttempts] = useState<Partial<Record<string, SavingsAttempt>>>({});
  async function signOut() {
    setSigningOut(true);
    setSignOutError(undefined);
    try {
      await request<void>('/session', { method: 'DELETE' });
      onSignedOut();
    } catch (reason) {
      setSignOutError(reason instanceof Error ? reason : new Error('Sign-out failed.'));
    } finally {
      setSigningOut(false);
    }
  }
  const savingsRoute = /^\/clients\/([1-9]\d*)\/(savings)\/([1-9]\d*)\/actions\/(deposit|withdrawal)\/?$/.exec(url.pathname);
  const transactionRoute = /^\/clients\/([1-9]\d*)\/(savings)\/([1-9]\d*)\/transactions\/([1-9]\d*)\/?$/.exec(url.pathname);
  const historyRoute = /^\/clients\/([1-9]\d*)\/(savings)\/([1-9]\d*)\/transactions\/?$/.exec(url.pathname);
  const savingsGeneralRoute = /^\/clients\/([1-9]\d*)\/(savings)\/([1-9]\d*)\/general\/?$/.exec(url.pathname);
  const loanGeneralRoute = /^\/clients\/([1-9]\d*)\/(loans)\/([1-9]\d*)\/general\/?$/.exec(url.pathname);
  const accountGeneralRoute = savingsGeneralRoute ?? loanGeneralRoute;
  const generalRoute = /^\/clients\/([1-9]\d*)\/general\/?$/.exec(url.pathname);
  const route = savingsRoute ?? transactionRoute ?? historyRoute ?? accountGeneralRoute ?? generalRoute
    ?? /^\/clients\/([1-9]\d*)(?:\/(savings|loans)\/([1-9]\d*))?\/?$/.exec(url.pathname);
  const directory = /^\/(?:clients\/?)?$/.test(url.pathname);
  const page = financePages.find(({ path }) => path === url.pathname.replace(/\/$/, ''));
  const kind = route?.[2] as AccountKind | undefined;
  const clientRequest = useRead<ClientRecord>(route && !kind && !generalRoute ? `/clients/${route[1]}` : null);
  const profileRequest = useRead<ClientPortfolioRecord>(generalRoute ? `/clients/${generalRoute[1]}?view=general-portfolio` : null);
  const accountPath = route && kind ? `/clients/${route[1]}/${kind}/${route[3]}` : null;
  const accountRequest = useRead<AccountRecord>(accountGeneralRoute || transactionRoute || historyRoute ? null : accountPath);
  const historyRequest = useRead<SavingsHistoryRecord>(historyRoute ? `${accountPath}?view=transactions` : null);
  const savingsGeneralRequest = useRead<SavingsGeneralRecord>(savingsGeneralRoute ? `${accountPath}?view=general` : null);
  const loanGeneralRequest = useRead<LoanGeneralRecord>(loanGeneralRoute ? `${accountPath}?view=general` : null);
  const transactionRequest = useRead<SavingsTransactionRecord>(
    transactionRoute ? `${accountPath}/transactions/${transactionRoute[4]}` : null,
  );
  const savingsActions = nativeSavingsActions.filter((action) => session.user.savingsActions?.includes(action));
  const command = savingsRoute?.[4] as SavingsAction | undefined;
  const lockKey = accountPath && kind === 'savings' ? savingsLockKey(session.profile.id, accountPath) : null;
  const client = clientRequest.result?.data;
  const profile = profileRequest.result?.data;
  const clientIdentity = client?.client ?? profile?.client;
  const history = historyRequest.result?.data;
  const account = history?.account ?? accountRequest.result?.data?.account;
  const savingsGeneral = savingsGeneralRequest.result?.data;
  const loanGeneral = loanGeneralRequest.result?.data;
  const transaction = transactionRequest.result?.data;
  const accountIdentity = account ?? savingsGeneral ?? loanGeneral;
  const accountType = kind === 'savings' ? 'Savings account' : 'Loan account';
  const actionTitle = command === 'deposit' ? 'Deposit Money To Saving Account' : 'Withdraw Money From Saving Account';
  const title = page?.title ?? (command ? actionTitle : transactionRoute ? 'Savings transaction'
    : accountIdentity?.productName ?? clientIdentity?.displayName
      ?? (directory ? 'Client directory' : kind ? accountType : route ? 'Client 360' : 'Page unavailable'));
  const status = accountIdentity?.status ?? clientIdentity?.status;
  const crumbs = ['FABCore', 'Clients', 'All clients'];
  if (route) crumbs.push('Client 360');
  if (generalRoute) crumbs.push('General');
  if (kind) crumbs.push(accountType);
  if (accountGeneralRoute) crumbs.push('General');
  if (historyRoute || transactionRoute) crumbs.push('Transactions');
  if (transactionRoute) crumbs.push('Transaction details');
  if (command) crumbs.push(actionTitle);
  const meta = savingsGeneral?.holder ? [accountType, `Client Name: ${savingsGeneral.holder}`, savingsGeneral.holderAccountNo, savingsGeneral.currency].filter((value): value is string => Boolean(value))
    : transaction ? [accountType, transaction.accountNo, transaction.currency]
    : accountIdentity ? [accountType, accountIdentity.currency ?? session.profile.currency]
    : clientIdentity ? [clientIdentity.officeName] : [session.profile.name];
  const current = transactionRoute ? transactionRequest : historyRoute ? historyRequest
    : loanGeneralRoute ? loanGeneralRequest : savingsGeneralRoute ? savingsGeneralRequest
    : kind ? accountRequest : generalRoute ? profileRequest : clientRequest;
  const financeCrumbs = ['FABCore', 'Finance'];
  if (page && page.id !== 'finance') financeCrumbs.push(page.title);
  const preview = session.mode === 'preview';
  const showAccountTabs = !preview && Boolean(kind) && !command && !transactionRoute;
  const returnToAccount = Boolean(command || transactionRoute);
  const writesEnabled = session.user.savingsWritesEnabled === true;
  const deniedAction = Boolean(command && (!writesEnabled || !savingsActions.includes(command)));
  return <AppShell
    portal={page ? 'accounting' : 'clients'} nav={page?.id ?? 'clients'} portals={portals}
    onNavigate={(_, nav) => {
      const destination = nav === 'clients' ? '/clients' : financePages.find(({ id }) => id === nav)?.path;
      if (destination) navigate(destination);
    }}
    institution={{ name: session.profile.name }} user={session.user}
    environment={`${preview ? 'Preview' : 'Synthetic · Connected'} · Powered by KoreNXT`}
    version={session.build?.slice(0, 12)}
    crumbs={page ? financeCrumbs : crumbs} title={title} titleId={transaction ? String(transaction.id) : accountIdentity?.accountNo ?? clientIdentity?.accountNo}
    tabs={showAccountTabs ? [accountType, 'General', ...(kind === 'savings' ? ['Transactions'] : [])]
      : !preview && route && !kind ? ['Client 360', 'General'] : undefined}
    tab={historyRoute ? 2 : generalRoute || accountGeneralRoute ? 1 : 0}
    onTabChange={(index) => {
      if (showAccountTabs && accountPath) navigate(`${accountPath}${['', '/general', '/transactions'][index] ?? ''}`);
      else if (route) navigate(`/clients/${route[1]}${index === 1 ? '/general' : ''}`);
    }}
    status={status ? statusProps(status) : undefined} meta={meta}
    actions={<>
      {route && <Button label={transactionRoute ? 'Transactions' : returnToAccount ? 'Savings account' : kind ? 'Client 360' : 'Client directory'}
        variant="ghost" icon={<Icon icon="kasturi:arrow-left" />}
        onClick={() => navigate(returnToAccount && accountPath ? `${accountPath}${transactionRoute ? '/transactions' : ''}` : kind ? `/clients/${route[1]}` : '/clients')} />}
      {kind && (accountIdentity || transaction) && <Button label="Refresh" variant="secondary" icon={<Icon icon="kasturi:refresh-cw" />} isLoading={current.loading} busyLabel="Refreshing…" onClick={current.refresh} />}
      <Button label="Sign out" variant="ghost" icon={<Icon icon="kasturi:log-out" />} isLoading={signingOut} busyLabel="Signing out…" onClick={signOut} />
    </>}
  >
    {preview && <Banner status="warning" title="Preview uses synthetic sample records." />}
    {signOutError && <Failure error={signOutError} />}
    {page && <page.Page key={page.id} preview={preview} />}
    {directory && <Directory initialQuery={url.searchParams.get('q') ?? ''} navigate={navigate} />}
    {route && current.result?.error && <Failure error={current.result.error} retry={current.refresh} />}
    {route && !current.result && <Loading label={transactionRoute ? 'Loading transaction…' : kind ? 'Loading account details…' : 'Loading Client 360…'} />}
    {client && clientRequest.result?.readAt && <ClientDetails record={client} navigate={navigate} readAt={clientRequest.result.readAt} />}
    {profile && profileRequest.result?.readAt && <ClientGeneral key={profile.client.id} record={profile} readAt={profileRequest.result.readAt} writesEnabled={writesEnabled} />}
    {savingsGeneral && <SavingsGeneral key={accountPath} record={savingsGeneral} />}
    {loanGeneral && <LoanGeneral key={accountPath} record={loanGeneral} />}
    {transaction && <SavingsTransactionDetails record={transaction} />}
    {deniedAction && <Banner status="warning" role="alert" title="Savings action unavailable"
      description={writesEnabled ? 'This action requires a staff role with the native permission.' : 'Savings commands are unavailable on this review instance.'} />}
    {writesEnabled && !deniedAction && kind === 'savings' && accountPath && lockKey && account && savingsActions.length > 0 && <SavingsActions
      key={accountPath} accountPath={accountPath} account={account} actions={savingsActions} command={command}
      attempt={savingsAttempts[accountPath] ?? readSavingsLock(lockKey)}
      onAttempt={(attempt) => {
        storeSavingsLock(lockKey, attempt);
        setSavingsAttempts((current) => ({ ...current, [accountPath]: attempt }));
        if (attempt?.stage === 'accepted' && command && window.location.pathname === url.pathname) navigate(`${accountPath}/transactions`);
      }}
      onConfirmed={() => storeSavingsLock(lockKey)}
      onSelect={(action) => navigate(`${accountPath}/actions/${action}`)}
      onClose={() => navigate(`${accountPath}/transactions`)}
      onViewTransaction={(id) => navigate(`${accountPath}/transactions/${id}`)}
      refreshAccount={historyRoute ? historyRequest.refresh : accountRequest.refresh} refreshing={current.loading} />}
    {history && accountPath && <SavingsTransactions key={accountPath} record={history} accountPath={accountPath} navigate={navigate} />}
    {!command && !historyRoute && kind && account && accountRequest.result?.readAt && <AccountDetails account={account} kind={kind}
      readAt={accountRequest.result.readAt} transactionPath={!preview && kind === 'savings' && accountPath
        ? `${accountPath}/transactions` : undefined} navigate={navigate} />}
    {!directory && !route && !page && <Section title="Page unavailable"><RecordLink to="/clients" navigate={navigate}>Client directory</RecordLink></Section>}
  </AppShell>;
}

export function App() {
  const { url, navigate } = useRoute();
  const initial = useRead<Session>('/session');
  const [updated, setUpdated] = useState<Session>();
  const session = updated ?? initial.result?.data;
  const logoReady = useBankTheme(session?.profile);
  return <Theme theme={kasturiTheme} mode="light">
    {session ? <TenantProvider locale={session.profile.locale} currency={session.profile.currency} timeZone={session.profile.timeZone} className="fabric-app">
      {session.user
        ? <Workspace session={{ ...session, user: session.user }} url={url} navigate={navigate} onSignedOut={() => { setUpdated({ ...session, user: null }); navigate('/', true); }} />
        : <SignIn session={session} logoReady={logoReady} onSignedIn={(value) => { setUpdated(value); if (url.pathname === '/') navigate('/clients', true); }} />}
    </TenantProvider> : <main className="fabric-entry">
      {initial.result?.error ? <Failure error={initial.result.error} retry={initial.refresh} /> : <Loading label="Opening staff workspace…" />}
    </main>}
  </Theme>;
}
