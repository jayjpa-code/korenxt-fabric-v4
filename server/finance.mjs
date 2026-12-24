import { createHash } from 'node:crypto';
import { ApiError } from './api-error.mjs';

const pageSize = 25;
const journalPageSizes = ['10', '25', '50', '100'];
const approval = {
  'trial-balance': {
    name: 'Trial Balance Summary Report', period: 'as-of',
    description: 'Native trial balance summary for the staff office.',
    sha256: '1692a0b82844470179f28967ceeb00757a7dcf48cb7e37d6bc4db79231ea6822',
  },
  'trial-balance-period': {
    name: 'Trial Balance Table', period: 'range', branchOnly: true,
    description: 'Native trial balance table for a branch and date range.',
    sha256: '3fecd86ac6b880f28307896462bd67049aad6051d6aaeb796ea6e7c36ab3e81f',
  },
  'balance-sheet': {
    name: 'Balance Sheet Table', period: 'as-of', branchOnly: true,
    description: 'Native balance sheet table for a branch office.',
    sha256: 'dfad1513fcbb13e755dbde9cced0ac6b46ea5a902bc09fa8f748de258b105f1f',
  },
};

const reportFields = 'id,reportName,reportType,reportCategory,useReport';
const reportPermissions = ['REPORTING_SUPER_USER', 'ALL_FUNCTIONS_READ', 'ALL_FUNCTIONS'];
const journalFields = 'id,officeId,glAccountId,glAccountName,glAccountCode,glAccountType,transactionDate,submittedOnDate,createdByUserName,manualEntry,entryType,amount,transactionId,reversed,currency';

function validatedParams(params, allowed) {
  const result = Object.create(null);
  for (const [name, value] of params) {
    if (!allowed.includes(name) || Object.hasOwn(result, name) || !value) {
      throw new ApiError(400, 'The request contains an unsupported or repeated filter.');
    }
    result[name] = value;
  }
  return result;
}

function isoDate(value) {
  if (typeof value !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function requirePeriod(from, to) {
  if ((from !== undefined && !isoDate(from)) || (to !== undefined && !isoDate(to)) || (from && to && from > to)) {
    throw new ApiError(400, 'Use valid dates and an end date on or after the start date.');
  }
}

function collection(data, label) {
  if (!Array.isArray(data)) throw new ApiError(502, 'Fineract returned an unexpected ' + label + ' response.');
  return data;
}

function validId(id) {
  return Number.isSafeInteger(id) && id > 0;
}

function nativeDate(value) {
  return Array.isArray(value)
    ? value.map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0')).join('-')
    : value;
}

function journalEntry(row, id, { glAccountId, manualEntriesOnly }) {
  if (row?.officeId !== id) throw new ApiError(502, 'The native journal did not match the requested office.');
  if ((glAccountId && String(row.glAccountId) !== glAccountId) ||
    (manualEntriesOnly && row.manualEntry !== true)) {
    throw new ApiError(502, 'The native journal did not match the requested filters.');
  }
  const date = nativeDate(row.transactionDate);
  const submittedOnDate = nativeDate(row.submittedOnDate);
  const side = row.entryType?.value?.toLowerCase();
  const amount = row.amount;
  const currency = row.currency?.code;
  if (!validId(row.id) || !isoDate(date) || (submittedOnDate != null && !isoDate(submittedOnDate)) ||
    !['debit', 'credit'].includes(side) ||
    typeof amount !== 'string' || !/^-?\d+(?:\.\d+)?$/.test(amount) || !/^[A-Z]{3}$/.test(currency ?? '') ||
    typeof row.reversed !== 'boolean') {
    throw new ApiError(502, 'Fineract returned an incomplete journal entry.');
  }
  return {
    id: String(row.id), date, reference: row.transactionId, account: row.glAccountName, code: row.glAccountCode,
    side, amount, currency, reversed: row.reversed, submittedOnDate: submittedOnDate ?? null,
    type: typeof row.glAccountType?.value === 'string' ? row.glAccountType.value : null,
    createdBy: typeof row.createdByUserName === 'string' ? row.createdByUserName : null,
  };
}

function mayRun(report, actor, office) {
  return (!report.branchOnly || office.id !== 1) &&
    [`READ_${report.name}`, ...reportPermissions].some(permission => actor.permissions?.includes(permission));
}

function reportTable(result) {
  const headers = collection(result?.columnHeaders, 'report');
  const rows = collection(result?.data, 'report');
  if (!headers.length || headers.length > 64 || rows.length > 5000 ||
    headers.some(header => typeof header?.columnName !== 'string' || !header.columnName.trim())) {
    throw new ApiError(502, 'The native result exceeds the review limits or has no usable columns.');
  }
  return {
    columns: headers.map(header => header.columnName),
    rows: rows.map(record => {
      if (!Array.isArray(record?.row) || record.row.length !== headers.length ||
        record.row.some(value => value !== null && typeof value !== 'string' && typeof value !== 'boolean')) {
        throw new ApiError(502, 'The native report contains an unsupported row shape.');
      }
      return record.row.map(value => value === null ? null : String(value));
    }),
  };
}

// Export the authorized native result as text data, with spreadsheet control characters neutralized.
export function reportCsv({ columns, rows }) {
  const encode = (cell) => {
    let value = cell ?? '';
    if (/^\s*[=+@-]|^[\t\r\n]/u.test(value) && !/^-?\d+(\.\d+)?$/u.test(value)) value = "'" + value;
    return '"' + value.replaceAll('"', '""') + '"';
  };
  return [columns, ...rows].map(row => row.map(encode).join(',')).join('\r\n') + '\r\n';
}

export function createFinanceBindings(read) {
  async function ownOffice(actor) {
    if (!validId(actor.officeId)) throw new ApiError(403, 'The native staff session has no verified office.');
    const offices = collection(await read('offices?fields=id,name', actor, { maxBytes: 1_048_576 }), 'office list');
    const office = offices.find(item => item?.id === actor.officeId && typeof item.name === 'string');
    if (!office) throw new ApiError(403, 'The original staff office is no longer in the native scope. Sign in again.');
    return { id: office.id, name: office.name };
  }

  async function journal(params, actor) {
    const {
      offset = '0', limit = String(pageSize), from, to, reference, glAccountId, manualEntriesOnly,
      submittedOnDateFrom, submittedOnDateTo,
    } = validatedParams(params, ['offset', 'limit', 'from', 'to', 'reference', 'glAccountId', 'manualEntriesOnly',
      'submittedOnDateFrom', 'submittedOnDateTo']);
    requirePeriod(from, to);
    requirePeriod(submittedOnDateFrom, submittedOnDateTo);
    // Fineract 1.16.1 branches on the transaction date when only one submitted-on bound is supplied.
    if (Boolean(submittedOnDateFrom) !== Boolean(submittedOnDateTo)) {
      throw new ApiError(400, 'Enter both submitted-on dates to filter the native journal.');
    }
    if (!journalPageSizes.includes(limit) || !/^\d{1,9}$/.test(offset) || Number(offset) % Number(limit) !== 0 ||
      (glAccountId && (!/^\d+$/.test(glAccountId) || !validId(Number(glAccountId)) || String(Number(glAccountId)) !== glAccountId)) ||
      (manualEntriesOnly && manualEntriesOnly !== 'true') ||
      (reference && !/^[a-zA-Z0-9_:/.-]{1,64}$/.test(reference))) {
      throw new ApiError(400, 'A journal filter or page option is invalid.');
    }
    const office = await ownOffice(actor);
    const query = new URLSearchParams({
      officeId: String(office.id), limit, offset, fields: journalFields,
      orderBy: 'id', sortOrder: 'DESC',
    });
    if (from || to || submittedOnDateFrom) {
      query.set('dateFormat', 'yyyy-MM-dd');
      query.set('locale', 'en');
      if (from) query.set('fromDate', from);
      if (to) query.set('toDate', to);
      if (submittedOnDateFrom) {
        query.set('submittedOnDateFrom', submittedOnDateFrom);
        query.set('submittedOnDateTo', submittedOnDateTo);
      }
    }
    if (reference) query.set('transactionId', reference);
    if (glAccountId) query.set('glAccountId', glAccountId);
    if (manualEntriesOnly) query.set('manualEntriesOnly', manualEntriesOnly);
    const data = await read('journalentries?' + query, actor, { maxBytes: 1_048_576 });
    const entries = collection(data?.pageItems, 'journal');
    const total = data.totalFilteredRecords;
    if (!Number.isSafeInteger(total) || total < 0 || entries.length > Number(limit) || total < entries.length) {
      throw new ApiError(502, 'Fineract returned inconsistent journal pagination.');
    }
    return { office, offset: Number(offset), limit: Number(limit), total,
      entries: entries.map(row => journalEntry(row, office.id, { glAccountId, manualEntriesOnly })),
      readAt: new Date().toISOString() };
  }

  async function accounts(params, actor) {
    validatedParams(params, []);
    const data = collection(await read('glaccounts?fetchRunningBalance=false', actor, { maxBytes: 2_097_152 }), 'chart of accounts');
    return {
      readAt: new Date().toISOString(),
      accounts: data.map(row => {
        if (!validId(row?.id) || typeof row.glCode !== 'string' || typeof row.name !== 'string' || typeof row.disabled !== 'boolean') {
          throw new ApiError(502, 'Fineract returned an incomplete general ledger account.');
        }
        return { id: String(row.id), code: row.glCode, name: row.name, type: row.type?.value ?? '',
          usage: row.usage?.value ?? '', disabled: row.disabled,
          manualEntriesAllowed: typeof row.manualEntriesAllowed === 'boolean' ? row.manualEntriesAllowed : null };
      }),
    };
  }

  async function installed(actor) {
    return collection(await read('reports?fields=' + reportFields, actor, { maxBytes: 2_097_152 }), 'report catalogue');
  }

  async function match(report, records, actor) {
    const candidates = records.filter(item => validId(item?.id) && item.reportName === report.name);
    const entry = candidates.length === 1 ? candidates[0] : null;
    if (!entry || entry.reportType !== 'Table' || entry.useReport !== true) return null;
    const details = await read(`reports/${entry.id}?fields=${reportFields},reportSql`, actor, { maxBytes: 131_072 });
    if (details?.id !== entry.id || details.reportName !== report.name || details.reportType !== 'Table' ||
      details.useReport !== true || typeof details.reportSql !== 'string') return null;
    const fingerprint = createHash('sha256').update(details.reportSql.trim()).digest('hex');
    return fingerprint === report.sha256 ? entry : null;
  }

  async function reports(params, actor) {
    validatedParams(params, []);
    const office = await ownOffice(actor);
    const permitted = Object.entries(approval).filter(([, report]) => mayRun(report, actor, office));
    if (!permitted.length) return { reports: [] };
    const records = await installed(actor);
    const reports = await Promise.all(permitted.map(async ([key, report]) => {
      const entry = await match(report, records, actor);
      return entry ? { key, id: entry.id, name: report.name, type: entry.reportType,
        category: entry.reportCategory ?? null, period: report.period, description: report.description } : null;
    }));
    return { office, reports: reports.filter(Boolean) };
  }

  async function runReport(key, params, actor) {
    if (!Object.hasOwn(approval, key)) throw new ApiError(404, 'That report is not available in this review.');
    const report = approval[key];
    const { from, to, format = 'json' } = validatedParams(params, report.period === 'range' ? ['from', 'to', 'format'] : ['to', 'format']);
    requirePeriod(from, to);
    if (!to || (report.period === 'range' && !from) || !['json', 'csv'].includes(format)) {
      throw new ApiError(400, 'Enter the required report dates and a supported format.');
    }
    const office = await ownOffice(actor);
    if (!mayRun(report, actor, office)) throw new ApiError(403, 'That report is outside your native role or office scope.');
    const records = await installed(actor);
    const entry = await match(report, records, actor);
    if (!entry) throw new ApiError(409, 'The installed native report definition is not qualified.');
    const query = new URLSearchParams({ R_officeId: String(office.id), R_endDate: to });
    if (from) query.set('R_startDate', from);
    const data = await read(`runreports/${encodeURIComponent(report.name)}?${query}`, actor,
      { maxBytes: 2_097_152, exactNumbers: true });
    if (!await match(report, records, actor)) throw new ApiError(409, 'The native report changed during this read. Try again.');
    const table = reportTable(data);
    return {
      format, fileName: `${key}-office-${office.id}-${to}.csv`, name: report.name, reportId: entry.id, office,
      readAt: new Date().toISOString(), parameters: { ...(from && { from }), to }, currency: null, ...table,
    };
  }

  return { journal, accounts, reports, runReport };
}
