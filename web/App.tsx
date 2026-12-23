import {
  ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Building2, ChevronRight,
  CircleAlert, Database, Landmark, LoaderCircle, LogOut, RefreshCw, Search,
  ShieldCheck, UserRound, UsersRound, Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CSSProperties, FormEvent, MouseEvent, ReactNode } from 'react';
import { Theme } from '@astryxdesign/core/theme';
import { Money, StatusChip, TenantProvider } from '@mifos/kasturi';
import { kasturiTheme } from '@mifos/kasturi/theme';
import { request, RequestError } from './api';
import type { Account, AccountKind, AccountRecord, BankProfile, Client, ClientRecord, Mode, Session } from './api';

type Navigate = (path: string, replace?: boolean) => void;
type Loaded<T> = { path: string; data: T; error?: never } | { path: string; data?: never; error: Error };

function useRequest<T>(path: string, revision = 0) {
  const [result, setResult] = useState<Loaded<T>>();
  useEffect(() => {
    const controller = new AbortController();
    request<T>(path, { signal: controller.signal }).then(
      (data) => setResult({ path, data }),
      (error: Error) => {
        if (!controller.signal.aborted) setResult({ path, error });
      },
    );
    return () => controller.abort();
  }, [path, revision]);
  return result?.path === path ? result : undefined;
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
    else window.history.pushState(null, '', path);
    setLocation(path);
    window.scrollTo(0, 0);
  };
  return { url: new URL(location, window.location.origin), navigate };
}

function Link({ to, navigate, children, ...props }: {
  to: string;
  navigate: Navigate;
  children: ReactNode;
  className?: string;
  'aria-current'?: 'page';
  'aria-label'?: string;
}) {
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    navigate(to);
  }
  return <a {...props} href={to} onClick={follow}>{children}</a>;
}

function tenantStyle(profile: BankProfile): CSSProperties {
  const safeHex = (value?: string) => value && /^#[a-f\d]{6}$/i.test(value) ? value : undefined;
  return {
    '--primary': safeHex(profile.appearance?.primary),
    '--interactive': safeHex(profile.appearance?.interactive),
    '--canvas': safeHex(profile.appearance?.canvas),
  } as CSSProperties;
}

function Mark({ profile }: { profile: BankProfile }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="bank-mark" aria-hidden="true">
      {profile.logoAvailable && !failed
        ? <img src="/brand/logo" alt="" onError={() => setFailed(true)} />
        : <Landmark size={21} strokeWidth={1.8} />}
    </span>
  );
}

function BankIdentity({ profile }: { profile: BankProfile }) {
  return (
    <div className="bank-identity">
      <Mark key={profile.id} profile={profile} />
      <div><strong>{profile.name}</strong><span>Staff workspace</span></div>
    </div>
  );
}

function ModeChip({ mode }: { mode: Mode }) {
  return <span className={`mode-chip ${mode}`}><span />{mode === 'connected' ? 'Connected' : 'Preview'}</span>;
}

function Status({ status }: { status: string }) {
  const tone = /^(active|approved|current)$/i.test(status) ? 'success'
    : /pending|submitted|awaiting/i.test(status) ? 'warning' : 'neutral';
  return <StatusChip className="status" size="sm" tone={tone} label={status || 'Unavailable'} />;
}

function Initials({ name }: { name: string }) {
  const value = name.trim().split(/\s+/).slice(0, 2).map((part) => [...part][0]).join('');
  return <span className="initials" aria-hidden="true">{value || '•'}</span>;
}

function Balance({ amount, currency, profile }: { amount: Account['balance'] | undefined; currency?: string; profile: BankProfile }) {
  if (amount == null) return <Money className="balance unavailable" amount={null} currency={currency} />;
  if (typeof amount === 'number' || /^-?\d{1,12}(?:\.\d{1,2})?$/.test(amount)) {
    return <Money className="balance" amount={Number(amount)} currency={currency} />;
  }
  // Intl accepts decimal strings directly. Keep larger native values intact beyond binary64 precision.
  const format = new Intl.NumberFormat(profile.locale, { style: 'currency', currency: currency || profile.currency });
  return <span className="balance">{format.format(amount as unknown as number).replace('-', '−')}</span>;
}

function Loading({ label }: { label: string }) {
  return <div className="notice loading" role="status"><LoaderCircle size={18} className="spin" />{label}</div>;
}

function Failure({ error, retry }: { error: Error; retry?: () => void }) {
  const status = error instanceof RequestError ? error.status : undefined;
  const title = status === 403 ? 'Access denied' : status === 401 ? 'Sign-in required' : status === 404 ? 'Record unavailable' : 'The request could not be completed';
  return (
    <div className="notice failure" role="alert">
      <CircleAlert size={21} />
      <div><strong>{title}</strong><p>{error instanceof RequestError ? error.message : 'Check the connection and try again.'}</p></div>
      {retry && status !== 403 && status !== 404 && <button className="button secondary" onClick={retry}>Retry</button>}
    </div>
  );
}

function SignIn({ session, onSignedIn }: { session: Session; onSignedIn: (value: Session) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error>();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(undefined);
    try {
      const value = await request<Session>('/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: form.get('username'), password: form.get('password') }),
      });
      onSignedIn(value);
    } catch (reason) {
      setError(reason instanceof Error ? reason : new Error('Sign-in failed.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="sign-in">
      <section className="sign-in-panel">
        <BankIdentity profile={session.profile} />
        <div className="sign-in-content">
          <ModeChip mode={session.mode} />
          <h1>{session.mode === 'preview' ? 'Staff workspace preview' : 'Staff sign-in'}</h1>
          <p className="lead">{session.mode === 'preview' ? 'Explore Client 360 with synthetic sample records.' : 'Sign in with your assigned staff account to access Client 360.'}</p>
          <form onSubmit={submit} className="sign-in-form">
            {session.mode === 'connected' && <>
              <label htmlFor="username">Username</label>
              <input id="username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus />
              <label htmlFor="password">Password</label>
              <input id="password" name="password" autoComplete="current-password" type="password" required />
            </>}
            {error && <Failure error={error} />}
            <button className="button primary sign-in-button" type="submit" disabled={busy}>
              {busy ? 'Opening workspace…' : session.mode === 'preview' ? 'Open preview' : 'Sign in'}
              {busy ? <LoaderCircle size={17} className="spin" /> : <ArrowRight size={17} />}
            </button>
          </form>
        </div>
        <div className="sign-in-footer"><ShieldCheck size={16} />Powered by KoreNXT</div>
      </section>
      <aside className="sign-in-side" aria-label="Workspace information">
        <div className="sign-in-illustration" aria-hidden="true"><span /><span /><span /><Landmark size={105} strokeWidth={0.75} /></div>
        <div className="sign-in-aside-copy"><span className="product-tag">KoreNXT Fabric</span><h2>Client 360</h2><p>Find a client and review their linked savings and loan accounts in FABCore.</p></div>
      </aside>
    </main>
  );
}

function Directory({ initialQuery, navigate }: { initialQuery: string; navigate: Navigate }) {
  const [query, setQuery] = useState(initialQuery);
  const [revision, setRevision] = useState(0);
  useEffect(() => setQuery(initialQuery), [initialQuery]);
  const result = useRequest<{ clients: Client[] }>(`/clients?q=${encodeURIComponent(initialQuery)}`, revision);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    if (value === initialQuery) setRevision((previous) => previous + 1);
    else navigate(value ? `/clients?q=${encodeURIComponent(value)}` : '/clients');
  }
  return (
    <>
      <div className="page-heading">
        <div><h1>Client directory</h1><p>Find a client to open their Client 360 record.</p></div>
      </div>
      <section className="surface" aria-label="Client directory">
        <form className="search-bar" role="search" onSubmit={submit}>
          <div className="search-field"><Search size={18} /><input aria-label="Client name" placeholder="Search by client name" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={100} /></div>
          <button className="button primary" type="submit">Search</button>
          {initialQuery && <button className="button secondary" type="button" onClick={() => navigate('/clients')}>Clear</button>}
        </form>
        {!result && <Loading label="Loading client directory…" />}
        {result?.error && <Failure error={result.error} retry={() => setRevision((previous) => previous + 1)} />}
        {result?.data && <ClientTable clients={result.data.clients} navigate={navigate} />}
      </section>
    </>
  );
}

function ClientTable({ clients, navigate }: { clients: Client[]; navigate: Navigate }) {
  if (clients.length === 0) return <div className="empty-state"><UsersRound size={26} /><strong>No clients found</strong><p>Try a different client name.</p></div>;
  return (
    <>
      <div className="result-count" role="status">{clients.length} {clients.length === 1 ? 'client' : 'clients'} shown</div>
      <table className="data-table client-table">
        <thead><tr><th scope="col">Client name</th><th scope="col">Client number</th><th scope="col">Office</th><th scope="col">Status</th><th scope="col"><span className="visually-hidden">View record</span></th></tr></thead>
        <tbody>{clients.map((client) => (
          <tr key={client.id}>
            <td data-label="Client name"><Link className="client-link" to={`/clients/${client.id}`} navigate={navigate}><Initials name={client.displayName} /><span>{client.displayName}</span></Link></td>
            <td data-label="Client number" className="tabular">{client.accountNo}</td>
            <td data-label="Office">{client.officeName}</td>
            <td data-label="Status"><Status status={client.status} /></td>
            <td className="row-action"><Link to={`/clients/${client.id}`} navigate={navigate} aria-label={`Open ${client.displayName}`}><ChevronRight size={18} /></Link></td>
          </tr>
        ))}</tbody>
      </table>
    </>
  );
}

function ClientView({ id, navigate, profile }: { id: string; navigate: Navigate; profile: BankProfile }) {
  const [revision, setRevision] = useState(0);
  const result = useRequest<ClientRecord>(`/clients/${id}`, revision);
  const record = result?.data;
  return (
    <>
      <Link className="back-link" to="/clients" navigate={navigate}><ArrowLeft size={16} />Client directory</Link>
      {result?.error && <Failure error={result.error} retry={() => setRevision((previous) => previous + 1)} />}
      {!result && <Loading label="Loading Client 360…" />}
      {record && <>
        <div className="page-heading client-heading">
          <div className="client-heading-name"><Initials name={record.client.displayName} /><div><p className="section-tag">Client 360</p><h1>{record.client.displayName}</h1></div></div>
          <Status status={record.client.status} />
        </div>
        <dl className="surface overview">
          <div><dt>Client number</dt><dd className="tabular">{record.client.accountNo}</dd></div>
          <div><dt>Office</dt><dd><Building2 size={16} />{record.client.officeName}</dd></div>
        </dl>
        <div className="account-groups">
          <AccountList kind="savings" accounts={record.savings} restricted={record.restricted?.savings} clientId={id} profile={profile} navigate={navigate} />
          <AccountList kind="loans" accounts={record.loans} restricted={record.restricted?.loans} clientId={id} profile={profile} navigate={navigate} />
        </div>
      </>}
    </>
  );
}

function AccountList({ kind, accounts, restricted, clientId, profile, navigate }: { kind: AccountKind; accounts: Account[]; restricted?: boolean; clientId: string; profile: BankProfile; navigate: Navigate }) {
  const savings = kind === 'savings';
  const heading = savings ? 'Savings accounts' : 'Loan accounts';
  return (
    <section className="surface account-group" aria-label={heading}>
      <h2><span className="section-icon">{savings ? <Wallet size={18} /> : <ArrowUpRight size={19} />}</span>{heading}<span className="count">{accounts.length}</span></h2>
      {restricted && <p className="account-empty" role="status"><ShieldCheck size={15} />Your role cannot open some {savings ? 'savings' : 'loan'} accounts.</p>}
      {accounts.length === 0 && !restricted && <p className="account-empty">No {savings ? 'savings' : 'loan'} accounts are visible for this client.</p>}
      {accounts.length > 0 && <ul>
        {accounts.map((account) => (
          <li key={account.id}><Link className="account-link" to={`/clients/${clientId}/${kind}/${account.id}`} navigate={navigate}>
            <div><strong>{account.productName}</strong><span className="account-id">{account.accountNo}</span></div>
            <div className="account-link-end"><Balance amount={account.balance} currency={account.currency} profile={profile} /><Status status={account.status} /></div>
            <ChevronRight size={17} />
          </Link></li>
        ))}
      </ul>}
    </section>
  );
}

function AccountView({ clientId, id, kind, profile, navigate }: { clientId: string; id: string; kind: AccountKind; profile: BankProfile; navigate: Navigate }) {
  const [revision, setRevision] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const result = useRequest<AccountRecord>(`/clients/${clientId}/${kind}/${id}`, revision);
  useEffect(() => {
    if (result) setRefreshing(false);
  }, [result]);
  const account = result?.data?.account;
  const savings = kind === 'savings';
  const refresh = () => {
    setRefreshing(true);
    setRevision((previous) => previous + 1);
  };
  return (
    <>
      <Link className="back-link" to={`/clients/${clientId}`} navigate={navigate}><ArrowLeft size={16} />Client 360</Link>
      {!result && <Loading label="Loading account details…" />}
      {result?.error && <Failure error={result.error} retry={refresh} />}
      {account && <>
        <div className="page-heading account-heading">
          <div><p className="section-tag">{savings ? 'Savings account' : 'Loan account'}</p><h1>{account.productName}</h1><p className="tabular">{account.accountNo}</p></div>
          <button className="button secondary" disabled={refreshing} onClick={refresh}><RefreshCw size={16} className={refreshing ? 'spin' : undefined} />{refreshing ? 'Refreshing…' : 'Refresh'}</button>
        </div>
        <dl className="surface overview account-overview">
          <div><dt>{savings ? 'Account balance' : 'Outstanding balance'}</dt><dd><Balance amount={account.balance} currency={account.currency} profile={profile} /></dd></div>
          <div><dt>Currency</dt><dd>{account.currency || profile.currency}</dd></div>
          <div><dt>Account status</dt><dd><Status status={account.status} /></dd></div>
        </dl>
        {savings && <section className="surface transaction-group" aria-label="Recent transactions">
          <h2><span className="section-icon"><ArrowDownRight size={18} /></span>Recent transactions</h2>
          {account.transactions?.length ? <table className="data-table transactions-table">
            <thead><tr><th scope="col">Date</th><th scope="col">Type</th><th scope="col">Reference</th><th scope="col" className="numeric">Amount</th></tr></thead>
            <tbody>{account.transactions.map((transaction) => (
              <tr key={transaction.id}><td data-label="Date">{transaction.date}</td><td data-label="Type">{transaction.type}</td><td data-label="Reference" className="tabular">{transaction.id}</td><td data-label="Amount" className="numeric"><Balance amount={transaction.amount} currency={account.currency} profile={profile} /></td></tr>
            ))}</tbody>
          </table> : <p className="account-empty">{account.transactions ? 'No transactions to display.' : 'Transaction history is unavailable.'}</p>}
        </section>}
      </>}
    </>
  );
}

function Workspace({ session, url, navigate, onSignedOut }: {
  session: Session & { user: NonNullable<Session['user']> };
  url: URL;
  navigate: Navigate;
  onSignedOut: () => void;
}) {
  const [isSigningOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<Error>();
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
  const match = /^\/clients\/(\d+)(?:\/(savings|loans)\/(\d+))?\/?$/.exec(url.pathname);
  const index = url.pathname === '/' || url.pathname === '/clients' || url.pathname === '/clients/';
  const kind = match?.[2] as AccountKind | undefined;
  return (
    <div className="workspace">
      <a className="skip-link" href="#workspace-main">Skip to content</a>
      <aside className="sidebar" aria-label="Staff navigation">
        <BankIdentity profile={session.profile} />
        <nav aria-label="FABCore">
          <p className="nav-label">FABCore</p>
          <Link className="nav-link active" aria-current={index ? 'page' : undefined} to="/clients" navigate={navigate}><UsersRound size={19} />Clients</Link>
        </nav>
        <div className="sidebar-footer"><span>Powered by <strong>KoreNXT</strong></span>{session.build && <span className="build">{session.build}</span>}</div>
      </aside>
      <div className="workspace-body">
        <header className="topbar">
          <div className="topbar-path"><Landmark size={17} /><span>FABCore</span><ChevronRight size={15} /><strong>{kind ? (kind === 'savings' ? 'Savings account' : 'Loan account') : match ? 'Client 360' : 'Clients'}</strong></div>
          <div className="topbar-user">
            <ModeChip mode={session.mode} />
            <div className="staff-identity"><span className="staff-icon"><UserRound size={17} /></span><div><strong>{session.user.name}</strong><span>{session.user.role}</span></div></div>
            <button className="button sign-out" onClick={signOut} disabled={isSigningOut}><LogOut size={16} /><span>{isSigningOut ? 'Signing out…' : 'Sign out'}</span></button>
          </div>
        </header>
        <main className="workspace-main" id="workspace-main" tabIndex={-1}>
          {session.mode === 'preview' && <p className="preview-banner"><Database size={16} />Preview uses synthetic sample records.</p>}
          {signOutError && <Failure error={signOutError} />}
          {index && <Directory initialQuery={url.searchParams.get('q') || ''} navigate={navigate} />}
          {match && !kind && <ClientView key={match[1]} id={match[1]} profile={session.profile} navigate={navigate} />}
          {match && kind && <AccountView key={url.pathname} clientId={match[1]} kind={kind} id={match[3]} profile={session.profile} navigate={navigate} />}
          {!index && !match && <div className="empty-state"><Search size={24} /><h1>Page unavailable</h1><Link className="back-link" to="/clients" navigate={navigate}><ArrowLeft size={16} />Client directory</Link></div>}
        </main>
      </div>
    </div>
  );
}

export function App() {
  const { url, navigate } = useRoute();
  const [revision, setRevision] = useState(0);
  const initial = useRequest<Session>('/session', revision);
  const [updated, setUpdated] = useState<Session>();
  const session = updated || initial?.data;
  useEffect(() => {
    if (session) {
      document.documentElement.lang = session.profile.locale;
      document.title = `${session.profile.name} · KoreNXT Fabric`;
    }
  }, [session]);
  if (!session) return <main className="startup">{initial?.error ? <Failure error={initial.error} retry={() => setRevision((previous) => previous + 1)} /> : <Loading label="Opening staff workspace…" />}</main>;
  return (
    <Theme theme={kasturiTheme} mode="light">
      <TenantProvider className="tenant" locale={session.profile.locale} currency={session.profile.currency} timeZone={session.profile.timeZone} style={tenantStyle(session.profile)}>
      {session.user
        ? <Workspace session={{ ...session, user: session.user }} url={url} navigate={navigate} onSignedOut={() => { setUpdated({ ...session, user: null }); navigate('/', true); }} />
        : <SignIn session={session} onSignedIn={(value) => { setUpdated(value); if (url.pathname === '/') navigate('/clients', true); }} />}
      </TenantProvider>
    </Theme>
  );
}
