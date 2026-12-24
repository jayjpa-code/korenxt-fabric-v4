import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFinanceBindings, reportCsv } from './finance.mjs';

const actor = { officeId: 3, permissions: ['READ_Trial Balance Summary Report'] };
const ownOffice = { id: 3, name: 'Review Branch' };
const sample = {
  id: 32, officeId: 3, transactionDate: [2026, 12, 15], entryType: { value: 'DEBIT' },
  amount: '9007199254740992.19', currency: { code: 'PHP' }, reversed: true,
  transactionId: 'QA-JE-1', glAccountId: 1, glAccountName: 'Cash', glAccountCode: '1001',
  glAccountType: { value: 'ASSET' }, createdByUserName: 'fixture-actor', manualEntry: true,
  submittedOnDate: [2026, 12, 16],
};

test('Finance binds journal filters to the currently visible session office and preserves precision and reversal', async () => {
  const reads = [];
  const finance = createFinanceBindings(async (path, acting) => {
    assert.equal(acting, actor);
    reads.push(path);
    if (path.startsWith('offices?')) return [ownOffice];
    return { totalFilteredRecords: 51, pageItems: [sample] };
  });
  const result = await finance.journal(new URLSearchParams({
    from: '2026-12-01', to: '2026-12-31', reference: 'QA-JE-1', offset: '50', limit: '50',
    submittedOnDateFrom: '2026-12-16', submittedOnDateTo: '2026-12-16', glAccountId: '1', manualEntriesOnly: 'true',
  }), actor);
  const query = new URLSearchParams(reads[1].split('?')[1]);
  assert.deepEqual(result.office, ownOffice);
  assert.equal(query.get('officeId'), '3');
  assert.equal(query.get('limit'), '50');
  assert.equal(query.get('offset'), '50');
  assert.equal(query.get('dateFormat'), 'yyyy-MM-dd');
  assert.equal(query.get('fromDate'), '2026-12-01');
  assert.equal(query.get('toDate'), '2026-12-31');
  assert.equal(query.get('submittedOnDateFrom'), '2026-12-16');
  assert.equal(query.get('submittedOnDateTo'), '2026-12-16');
  assert.equal(query.get('glAccountId'), '1');
  assert.equal(query.get('manualEntriesOnly'), 'true');
  assert.equal(query.get('transactionId'), 'QA-JE-1');
  assert.equal(result.entries[0].amount, '9007199254740992.19');
  assert.equal(result.entries[0].reversed, true);
  assert.equal(result.entries[0].side, 'debit');
  assert.equal(result.entries[0].date, '2026-12-15');
  assert.equal(result.entries[0].submittedOnDate, '2026-12-16');
  assert.equal(result.entries[0].createdBy, 'fixture-actor');
  assert.equal(result.entries[0].type, 'ASSET');
  for (const filter of ['officeId=7', 'from=2026-02-30', 'offset=2', 'reference=A&reference=B',
    'glAccountId=9007199254740992', 'limit=1000', 'manualEntriesOnly=false', 'submittedOnDateFrom=2026-12-20',
    'submittedOnDateFrom=2026-12-20&submittedOnDateTo=2026-12-19']) {
    await assert.rejects(finance.journal(new URLSearchParams(filter), actor), { status: 400 });
  }
  assert.equal(reads.length, 2);
});

test('Finance fails closed when office visibility changes or a journal line is outside that office', async () => {
  const outside = createFinanceBindings(async (path) => path.startsWith('offices?') ? [{ id: 7, name: 'Another office' }] : assert.fail(path));
  await assert.rejects(outside.journal(new URLSearchParams(), actor), { status: 403 });
  const mixed = createFinanceBindings(async (path) => path.startsWith('offices?') ? [ownOffice]
    : { totalFilteredRecords: 1, pageItems: [{ ...sample, officeId: 7 }] });
  await assert.rejects(mixed.journal(new URLSearchParams(), actor), { status: 502 });
  const unfiltered = createFinanceBindings(async (path) => path.startsWith('offices?') ? [ownOffice]
    : { totalFilteredRecords: 1, pageItems: [sample] });
  await assert.rejects(unfiltered.journal(new URLSearchParams({ glAccountId: '2' }), actor), { status: 502 });
});

test('GL account projection never releases native running balances, and unsupported filters are rejected', async () => {
  const chart = createFinanceBindings(async path => {
    assert.equal(path, 'glaccounts?fetchRunningBalance=false');
    return [{ id: 1, glCode: '0100', name: 'Cash', type: { value: 'ASSET' }, disabled: false,
      manualEntriesAllowed: false, organizationRunningBalance: '999' }];
  });
  const result = await chart.accounts(new URLSearchParams(), actor);
  assert.deepEqual(result.accounts, [{ id: '1', code: '0100', name: 'Cash', type: 'ASSET', usage: '', disabled: false,
    manualEntriesAllowed: false }]);
  await assert.rejects(chart.accounts(new URLSearchParams('fetchRunningBalance=true'), actor), { status: 400 });
});

test('Report access blocks undefined routes, unexpected inputs, unauthorized grants and changed definitions', async () => {
  const native = { id: 22, reportName: 'Trial Balance Summary Report', reportType: 'Table', useReport: true };
  let runs = 0;
  const finance = createFinanceBindings(async (path) => {
    if (path.startsWith('offices?')) return [ownOffice, { id: 1, name: 'Head Office' }];
    if (path.startsWith('reports?')) return [native];
    if (path.startsWith('reports/22?')) return { ...native, reportSql: 'definition mismatch fixture' };
    runs++;
    assert.fail('An unqualified report reached execution.');
  });
  for (const query of ['to=2026-12-31&parameterType=true', 'to=2026-12-31&R_officeId=1', 'to=2026-12-31&format=pdf']) {
    await assert.rejects(finance.runReport('trial-balance', new URLSearchParams(query), actor), { status: 400 });
  }
  const valid = new URLSearchParams('to=2026-12-31');
  await assert.rejects(finance.runReport('all-reports', valid, actor), { status: 404 });
  await assert.rejects(finance.runReport('trial-balance', valid, { ...actor, permissions: ['READ_REPORT'] }), { status: 403 });
  await assert.rejects(finance.runReport('balance-sheet', valid, { officeId: 1, permissions: ['ALL_FUNCTIONS'] }), { status: 403 });
  await assert.rejects(finance.runReport('trial-balance', valid, actor), { status: 409 });
  assert.deepEqual(await finance.reports(new URLSearchParams(), actor), { office: ownOffice, reports: [] });
  assert.equal(runs, 0);
});

test('CSV preserves exact native numbers and safely escapes spreadsheet text and delimiters', () => {
  const csv = reportCsv({ columns: ['GL account', 'Balance'], rows: [['  =2+2', '-9007199254740992.19'], ['Cash, "on hand"', null]] });
  assert.equal(csv, '"GL account","Balance"\r\n"\'  =2+2","-9007199254740992.19"\r\n"Cash, ""on hand""",""\r\n');
});
