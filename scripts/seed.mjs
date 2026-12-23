import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const base = 'http://fineract:8080/fineract-provider/api/v1';
const tenant = 'default';
const fixtureDateFormat = 'yyyy-MM-dd';
const locale = 'en';
const currencyCode = 'PHP';
const loanStrategy = 'mifos-standard-strategy';
const credentials = JSON.parse(readFileSync(0, 'utf8'));
const actors = [
  {
    username: 'v4-review-staff', role: 'V4 Review Staff', firstname: 'Review', lastname: 'Officer',
    password: credentials.staffPassword, permissions: ['READ_CLIENT', 'READ_SAVINGSACCOUNT', 'READ_LOAN'],
  },
  {
    username: 'v4-review-restricted', role: 'V4 Restricted Staff', firstname: 'Restricted', lastname: 'Officer',
    password: credentials.restrictedPassword, permissions: ['READ_CLIENT'],
  },
  {
    username: 'v4-qa-teller', role: 'V4 QA Teller', firstname: 'QA', lastname: 'Teller',
    password: credentials.tellerPassword, permissions: ['READ_CLIENT', 'READ_SAVINGSACCOUNT', 'DEPOSIT_SAVINGSACCOUNT'],
  },
];

const clients = [
  { firstname: 'Maya', lastname: 'Santos', externalId: 'V4-R1-OWNER-01' },
  { firstname: 'Lia', lastname: 'Reyes', externalId: 'V4-R1-OWNER-02' },
  { firstname: 'Noel', lastname: 'Garcia', externalId: 'V4-R1-QA-01' },
];

const ledgerAccounts = [
  { glCode: '94001', name: 'V4 Cash at Bank', type: 1 },
  { glCode: '94002', name: 'V4 Savings Control', type: 2 },
  { glCode: '94003', name: 'V4 Transfers in Suspense', type: 2 },
  { glCode: '94004', name: 'V4 Savings Expenses', type: 5 },
  { glCode: '94005', name: 'V4 Savings Income', type: 4 },
];

function validateCredentials() {
  assert.ok(credentials.adminUsername && credentials.adminPassword, 'Supply native bootstrap credentials through stdin');
  for (const actor of actors) assert.ok(actor.password?.length >= 16, `Supply a strong local password for ${actor.username}`);
}

async function request(identity, method, path, body, expectedStatus) {
  const headers = { 'Fineract-Platform-TenantId': tenant, Accept: 'application/json' };
  if (identity) headers.Authorization = `Basic ${Buffer.from(`${identity.username}:${identity.password}`).toString('base64')}`;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${base}/${path}`, {
    method, headers, body: body ? JSON.stringify(body) : undefined,
    redirect: 'error', signal: AbortSignal.timeout(30_000),
  });
  const data = await response.json().catch(() => undefined);
  if (response.status === expectedStatus) return data;
  if (!response.ok || expectedStatus) {
    const codes = [data?.globalisationMessageCode, ...(data?.errors ?? []).map(error => error?.userMessageGlobalisationCode)];
    throw new Error(`${method} ${path} returned ${response.status}${codes.filter(Boolean).length ? ` (${codes.filter(Boolean).join(', ')})` : ''}`);
  }
  return data;
}

function apiFor(identity) {
  return (method, path, body, expectedStatus) => request(identity, method, path, body, expectedStatus);
}

function collection(data) {
  return Array.isArray(data) ? data : (data?.pageItems ?? []);
}

async function ensureListed(api, resource, key, create) {
  const existing = collection(await api('GET', resource)).find(row => row[key] === create[key]);
  if (existing) return existing.id;
  const result = await api('POST', resource, create);
  assert.ok(Number.isSafeInteger(result?.resourceId), `Expected native resource ID for ${resource}`);
  return result.resourceId;
}

async function ensureExternal(api, resource, attributes) {
  const path = `${resource}/external-id/${encodeURIComponent(attributes.externalId)}`;
  try {
    return await api('GET', path);
  } catch (error) {
    if (!error.message.includes('returned 404')) throw error;
  }
  await api('POST', resource, attributes);
  return api('GET', path);
}

function isoDate(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  if (Array.isArray(value) && value.length === 3) {
    return value.map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0')).join('-');
  }
}

async function getBusinessDate(api) {
  const nativeDates = await api('GET', 'businessdate');
  const business = collection(nativeDates).find(date => date.type === 'BUSINESS_DATE');
  const nativeDate = isoDate(business?.date);
  if (nativeDate) return nativeDate;
  // With native business date management disabled, the tenant calendar supplies the operating date.
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  return ['year', 'month', 'day'].map(part => formatted.find(entry => entry.type === part).value).join('-');
}

async function createActors(api, officeId) {
  const users = collection(await api('GET', 'users'));
  for (const actor of actors) {
    const roleId = await ensureListed(api, 'roles', 'name', { name: actor.role, description: 'KoreNXT Fabric V4 synthetic review role' });
    const path = `roles/${roleId}/permissions`;
    const usage = (await api('GET', path)).permissionUsageData;
    for (const permission of actor.permissions) assert.ok(usage.some(row => row.code === permission), `Native permission missing: ${permission}`);
    const permissions = Object.fromEntries(usage.filter(row => row.selected || actor.permissions.includes(row.code))
      .map(row => [row.code, actor.permissions.includes(row.code)]));
    if (usage.some(row => Boolean(row.selected) !== actor.permissions.includes(row.code))) {
      await api('PUT', path, { permissions });
    }

    const { username, firstname, lastname, password } = actor;
    const current = users.find(user => user.username === username);
    if (!current) {
      await api('POST', 'users', {
        username, firstname, lastname, password, repeatPassword: password,
        email: `${username}@example.invalid`, sendPasswordToEmail: false, officeId,
        roles: [roleId], passwordNeverExpires: true,
      });
    } else {
      const existing = await api('GET', `users/${current.id}`);
      assert.deepEqual(existing.selectedRoles.map(role => role.id), [roleId], `Unexpected native role for ${username}`);
      assert.equal(existing.officeId, officeId, `Unexpected office for ${username}`);
    }
    const auth = await authenticate(actor);
    assert.deepEqual(auth.roles.map(role => role.id), [roleId], `Unexpected authenticated role for ${username}`);
  }
}

async function authenticate({ username, password }) {
  const details = await request(null, 'POST', 'authentication', { username, password });
  assert.equal(details.authenticated, true, `Native authentication failed for ${username}`);
  return details;
}

async function createProducts(api) {
  const currency = await api('GET', 'currencies');
  const active = currency.selectedCurrencyOptions.map(option => option.code);
  if (!active.includes(currencyCode)) await api('PUT', 'currencies', { currencies: [...active, currencyCode] });

  const accountIds = {};
  for (const account of ledgerAccounts) {
    accountIds[account.glCode] = await ensureListed(api, 'glaccounts', 'glCode', {
      ...account, usage: 1, manualEntriesAllowed: false, description: 'Synthetic savings posting control',
    });
  }
  const savingsProductId = await ensureListed(api, 'savingsproducts', 'shortName', {
    name: 'Everyday Savings', shortName: 'V4SV', currencyCode, locale,
    description: 'KoreNXT Fabric V4 synthetic PHP savings product',
    digitsAfterDecimal: 2, inMultiplesOf: 0, nominalAnnualInterestRate: 0,
    interestCompoundingPeriodType: 4, interestPostingPeriodType: 4,
    interestCalculationType: 1, interestCalculationDaysInYearType: 365,
    accountingRule: 2, allowOverdraft: false, withdrawalFeeForTransfers: false,
    savingsReferenceAccountId: accountIds['94001'], savingsControlAccountId: accountIds['94002'],
    transfersInSuspenseAccountId: accountIds['94003'], interestOnSavingsAccountId: accountIds['94004'],
    incomeFromFeeAccountId: accountIds['94005'], incomeFromPenaltyAccountId: accountIds['94005'],
    overdraftPortfolioControlId: accountIds['94001'], incomeFromInterestId: accountIds['94005'],
    writeOffAccountId: accountIds['94004'],
  });
  const loanProductId = await ensureListed(api, 'loanproducts', 'shortName', {
    name: 'Personal Loan', shortName: 'V4LN', currencyCode, locale,
    description: 'KoreNXT Fabric V4 synthetic PHP loan product',
    digitsAfterDecimal: 2, inMultiplesOf: 0, principal: 18000, minPrincipal: 1000, maxPrincipal: 100000,
    numberOfRepayments: 6, repaymentEvery: 1, repaymentFrequencyType: 2,
    interestRatePerPeriod: 12, interestRateFrequencyType: 3, amortizationType: 1, interestType: 0,
    interestCalculationPeriodType: 1, transactionProcessingStrategyCode: loanStrategy,
    daysInMonthType: 1, daysInYearType: 1, isInterestRecalculationEnabled: false, accountingRule: 1,
  });
  return { savingsProductId, loanProductId };
}

async function createSavings(api, client, productId, date) {
  const { id: clientId, externalId } = client;
  const savings = await ensureExternal(api, 'savingsaccounts', {
    clientId, productId, externalId: `${externalId}-SAV`, submittedOnDate: date, ...dateFields,
  });
  const path = `savingsaccounts/${savings.id}`;
  if (savings.status.submittedAndPendingApproval) {
    await api('POST', `${path}?command=approve`, { approvedOnDate: date, ...dateFields });
  }
  const approved = await api('GET', path);
  if (approved.status.approved && !approved.status.active) {
    await api('POST', `${path}?command=activate`, { activatedOnDate: date, ...dateFields });
  }
  const account = await api('GET', path);
  assert.equal(account.status.active, true, 'Expected an active native savings account');
  assert.equal(account.currency.code, currencyCode);
  return account;
}

const dateFields = { locale, dateFormat: fixtureDateFormat };

async function createLoan(api, client, productId, date) {
  const { id: clientId, externalId } = client;
  return ensureExternal(api, 'loans', {
    clientId, productId, externalId: `${externalId}-LN`, loanType: 'individual', principal: 18000,
    loanTermFrequency: 6, loanTermFrequencyType: 2, numberOfRepayments: 6,
    repaymentEvery: 1, repaymentFrequencyType: 2, interestRatePerPeriod: 12,
    amortizationType: 1, interestType: 0, interestCalculationPeriodType: 1,
    transactionProcessingStrategyCode: loanStrategy, expectedDisbursementDate: date, submittedOnDate: date,
    ...dateFields,
  });
}

async function verifyRead(sample, savings, loan) {
  const staff = apiFor(actors[0]);
  const restricted = apiFor(actors[1]);
  const listed = await staff('GET', `clients?displayName=${encodeURIComponent(sample.displayName)}`);
  assert.ok(collection(listed).some(client => client.id === sample.id), 'Staff can find the synthetic customer');
  assert.equal((await staff('GET', `clients/${sample.id}`)).id, sample.id);
  const accounts = await staff('GET', `clients/${sample.id}/accounts`);
  assert.ok(accounts.savingsAccounts.some(account => account.id === savings.id));
  assert.ok(accounts.loanAccounts.some(account => account.id === loan.id));
  assert.equal((await staff('GET', `savingsaccounts/${savings.id}`)).currency.code, currencyCode);
  assert.equal((await staff('GET', `loans/${loan.id}`)).currency.code, currencyCode);
  assert.equal((await restricted('GET', `clients/${sample.id}`)).id, sample.id);
  await restricted('GET', `savingsaccounts/${savings.id}`, undefined, 403);
  await restricted('GET', `loans/${loan.id}`, undefined, 403);
}

async function prepare(api) {
  const date = await getBusinessDate(api);
  const offices = collection(await api('GET', 'offices'));
  const office = offices.find(entry => !entry.parentId);
  assert.ok(office?.id, 'Expected the native head office');
  await createActors(api, office.id);
  const { savingsProductId, loanProductId } = await createProducts(api);
  const created = [];
  for (const client of clients) {
    const native = await ensureExternal(api, 'clients', {
      ...client, officeId: office.id, legalFormId: 1, active: true, activationDate: date, ...dateFields,
    });
    const savings = await createSavings(api, native, savingsProductId, date);
    created.push({ client: native, savings });
  }
  const [{ client, savings }] = created;
  const loan = await createLoan(api, client, loanProductId, date);
  await verifyRead(client, savings, loan);
  console.log(JSON.stringify({
    date, tenant, ownerClientId: client.id, ownerSavingsId: savings.id, ownerLoanId: loan.id,
    qaClientId: created.at(-1).client.id, qaSavingsId: created.at(-1).savings.id,
    staffRead: 'passed', restrictedSavingsAndLoan: 403,
  }));
}

const adminIdentity = { username: credentials.adminUsername, password: credentials.adminPassword };
const admin = apiFor(adminIdentity);
const command = process.argv[2] ?? 'prepare';

validateCredentials();
if (command === 'prepare') {
  await prepare(admin);
} else if (command === 'rotate-admin') {
  const next = { username: adminIdentity.username, password: credentials.nextAdminPassword };
  assert.ok(next.password?.length >= 16, 'Supply the new bootstrap password through stdin');
  const current = await authenticate(adminIdentity);
  await admin('POST', `users/${current.userId}/pwd`, { password: next.password, repeatPassword: next.password });
  await authenticate(next);
  await request(null, 'POST', 'authentication', adminIdentity, 401);
  console.log('Verified native bootstrap password rotation');
} else {
  throw new Error('Use prepare or rotate-admin');
}
