import { savingsGeneralView } from './savings-general.mjs';
import { loanGeneralDecimals, loanGeneralView } from './loan-general.mjs';
import { ApiError } from './api-error.mjs';
import { createFinanceBindings } from './finance.mjs';
import { clientPortfolioDecimals, clientPortfolioRow } from './client-portfolio.mjs';

export { ApiError } from './api-error.mjs';

const nativeErrors = {
  401: 'Your Fineract session has expired. Sign in to continue.',
  403: 'Your Fineract role does not have access to this record.',
  404: 'Fineract could not find this record.',
  429: 'Too many requests. Try again shortly.',
};

const MONEY_FIELDS = new Set(['accountBalance', 'totalOutstanding', 'amount']);
const SAVINGS_TRANSACTION_DECIMALS = new Set([...MONEY_FIELDS, 'runningBalance']);
const SAVINGS_GENERAL_DECIMALS = new Set([
  ...MONEY_FIELDS, 'availableBalance', 'nominalAnnualInterestRate', 'totalDeposits', 'totalInterestEarned',
  'totalWithdrawals', 'totalWithdrawalFees', 'totalAnnualFees', 'totalInterestPosted', 'interestNotPosted',
  'totalOverdraftInterestDerived', 'overdraftLimit', 'minOverdraftForInterestCalculation',
  'minBalanceForInterestCalculation', 'minRequiredBalance', 'onHoldFunds',
]);
const savingsPermissions = {
  deposit: 'DEPOSIT_SAVINGSACCOUNT',
  withdrawal: 'WITHDRAWAL_SAVINGSACCOUNT',
};
const reconciliationMessage = 'Fineract did not confirm a definitive outcome. Reconcile the account activity or pending approvals before another submission.';

export function isSavingsAction(value) {
  return Object.hasOwn(savingsPermissions, value);
}

export function createNativeClient(baseUrl, tenant) {
  const base = new URL(baseUrl.endsWith('/') ? baseUrl : baseUrl + '/');
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
    throw new Error('FINERACT_BASE_URL must be an HTTP(S) API base URL without credentials.');
  }

  async function request(path, { authorization, body, idempotencyKey, decimalFields = MONEY_FIELDS, maxBytes, exactNumbers } = {}) {
    let response;
    try {
      response = await fetch(new URL(path, base), {
        method: body ? 'POST' : 'GET',
        headers: {
          Accept: 'application/json',
          'Fineract-Platform-TenantId': tenant,
          ...(body && { 'Content-Type': 'application/json' }),
          ...(authorization && { Authorization: authorization }),
          // FINERACT_IDEMPOTENCY_KEY_HEADER_NAME defaults to this spelling in 1.16.1.
          ...(idempotencyKey && { 'Idempotency-Key': idempotencyKey }),
        },
        body: body && JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new ApiError(503, idempotencyKey ? reconciliationMessage : 'The Fineract service is temporarily unavailable.');
    }

    if (!response.ok) {
      if (idempotencyKey && response.status === 403) {
        const failure = await response.json().catch(() => null);
        const pending = Array.isArray(failure?.errors) && failure.errors.some(error => (
          error?.userMessageGlobalisationCode === 'error.msg.maker.checker.duplicate.pending.submission'
        ));
        if (pending) throw new ApiError(409, reconciliationMessage);
        throw new ApiError(403, 'Fineract refused this transaction for the current staff actor or account.');
      }
      await response.body?.cancel().catch(() => {});
      if (idempotencyKey) {
        if (response.status === 400 || response.status === 422) {
          throw new ApiError(response.status, 'Fineract rejected this savings transaction. Check the transaction details and applicable bank rules.');
        }
        if ([409, 425].includes(response.status)) throw new ApiError(409, reconciliationMessage);
        if (![401, 404].includes(response.status)) {
          throw new ApiError(502, reconciliationMessage);
        }
      }
      if (path === 'authentication') {
        if (response.status === 400 || response.status === 401) {
          throw new ApiError(401, 'Fineract could not verify that username and password.');
        }
        if (response.status === 403) {
          throw new ApiError(403, 'Fineract requires an account update before you can sign in.');
        }
      }
      throw new ApiError(nativeErrors[response.status] ? response.status : 502,
        nativeErrors[response.status] ?? 'Fineract returned an unexpected response.');
    }

    try {
      return JSON.parse(maxBytes ? await boundedText(response, maxBytes) : await response.text(), (key, value, context) => {
        return (exactNumbers || decimalFields.has(key)) && typeof value === 'number' ? context.source : value;
      });
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(502, idempotencyKey ? reconciliationMessage : 'Fineract returned an unreadable response.');
    }
  }

  function read(path, actor, options) {
    return request(path, { ...options, authorization: actor.authorization });
  }

  async function signIn(credentials) {
    const identity = await request('authentication', { body: credentials });
    if (!identity.authenticated || !identity.base64EncodedAuthenticationKey || identity.twoFactorAuthenticationRequired) {
      throw new ApiError(401, 'Fineract did not establish a staff session.');
    }
    const permissions = new Set(Array.isArray(identity.permissions) ? identity.permissions : []);
    return {
      nativeUserId: isNativeId(identity.userId) ? identity.userId : null,
      name: identity.staffDisplayName || identity.username,
      role: identity.roles?.map(role => role.name).join(', ') || 'Staff',
      authorization: 'Basic ' + identity.base64EncodedAuthenticationKey,
      officeId: identity.officeId,
      permissions: [...permissions],
      savingsActions: Object.keys(savingsPermissions).filter(action => (
        permissions.has('ALL_FUNCTIONS') || permissions.has(savingsPermissions[action])
      )),
    };
  }

  async function search(query, actor) {
    const params = new URLSearchParams({ limit: '50', orderBy: 'displayName', sortOrder: 'ASC' });
    if (query) params.set('displayName', query);
    const clients = await read('clients?' + params, actor);
    return (Array.isArray(clients) ? clients : clients.pageItems).map(clientView);
  }

  async function general(clientId, actor) {
    return clientGeneralView(await read('clients/' + clientId, actor));
  }

  async function generalPortfolio(clientId, actor) {
    const client = await general(clientId, actor);
    const readPortfolio = (path) => request(path, { authorization: actor.authorization, decimalFields: clientPortfolioDecimals });
    const scoped = async (path) => {
      try {
        return await readPortfolio(path);
      } catch (error) {
        if (error instanceof ApiError && error.status === 403) return null;
        throw error;
      }
    };
    const accounts = await scoped(`clients/${clientId}/accounts`);
    if (accounts !== null && (typeof accounts !== 'object' || Array.isArray(accounts))) {
      throw new ApiError(502, 'Fineract returned an unreadable client account list.');
    }

    const project = async (kind, entries = []) => {
      if (accounts === null) return { rows: [], restricted: true };
      if (!Array.isArray(entries)) throw new ApiError(502, 'Fineract returned an unreadable client account group.');
      const eligible = entries.filter(entry => kind === 'loans' || !entry?.depositType?.value || entry.depositType.value === 'Savings');
      const results = await Promise.all(eligible.map(async (entry) => {
        if (!isNativeId(entry?.id)) throw new ApiError(502, 'Fineract returned an invalid linked account.');
        const account = await scoped(accountPath(kind, entry.id));
        if (account === null) return null;
        if (account?.id !== entry.id || (account.clientId != null && account.clientId !== clientId)) {
          throw new ApiError(502, 'Fineract returned a mismatched linked account.');
        }
        return clientPortfolioRow(kind, entry, account, actor.savingsActions, nativeDate);
      }));
      return {
        rows: results.filter(Boolean),
        restricted: results.includes(null),
        incomplete: results.includes(undefined),
      };
    };

    const [loans, savings] = await Promise.all([
      project('loans', accounts?.loanAccounts),
      project('savings', accounts?.savingsAccounts),
    ]);
    return { ...client, portfolio: { loans, savings } };
  }

  async function clientAccounts(clientId, actor) {
    const [client, accounts] = await Promise.all([
      read('clients/' + clientId, actor),
      read('clients/' + clientId + '/accounts', actor),
    ]);
    return { client: clientView(client), accounts };
  }

  async function detail(clientId, actor) {
    const { client, accounts } = await clientAccounts(clientId, actor);
    const visibleAccounts = async (kind, entries) => {
      const results = await Promise.all(entries.map(async ({ id }) => {
        try {
          return accountView(await read(accountPath(kind, id), actor), kind);
        } catch (error) {
          if (error instanceof ApiError && error.status === 403) return null;
          throw error;
        }
      }));
      return { accounts: results.filter(account => account !== null), restricted: results.includes(null) };
    };

    const [savings, loans] = await Promise.all([
      visibleAccounts('savings', accounts.savingsAccounts ?? []),
      visibleAccounts('loans', accounts.loanAccounts ?? []),
    ]);
    return {
      client,
      savings: savings.accounts,
      loans: loans.accounts,
      restricted: { savings: savings.restricted, loans: loans.restricted },
    };
  }

  async function linkedAccountPath(clientId, kind, accountId, actor) {
    const { accounts } = await clientAccounts(clientId, actor);
    const entries = kind === 'savings' ? accounts.savingsAccounts : accounts.loanAccounts;
    if (!entries?.some(item => item.id === accountId)) {
      throw new ApiError(404, 'This account is unavailable for the selected client.');
    }
    return accountPath(kind, accountId);
  }

  async function account(clientId, kind, accountId, actor) {
    const path = await linkedAccountPath(clientId, kind, accountId, actor);
    const nativeAccount = await read(kind === 'savings' ? path + '?associations=transactions' : path, actor);
    return { account: accountView(nativeAccount, kind), kind };
  }

  async function savingsTransactionDetails(clientId, accountId, transactionId, actor) {
    const account = await savingsActivity(clientId, accountId, actor);
    const transaction = account.transactions.find(entry => entry?.id === transactionId);
    if (!transaction) throw new ApiError(404, 'This transaction is unavailable for the selected account.');
    const currency = transaction.currency?.code;
    const date = nativeDate(transaction.date);
    const type = optionalText(transaction.transactionType?.value);
    if ((transaction.accountId != null && transaction.accountId !== accountId)
      || !/^[A-Z]{3}$/.test(currency ?? '') || !date || !type
      || typeof transaction.amount !== 'string' || !/^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(transaction.amount)) {
      throw new ApiError(502, 'Fineract returned incomplete savings transaction details.');
    }

    const payment = transaction.paymentDetailData;
    return {
      id: transaction.id,
      accountNo: account.accountNo,
      transactionType: type,
      date,
      currency,
      currencyLabel: optionalText(transaction.currency.displayLabel) ?? currency,
      amount: transaction.amount,
      runningBalance: optionalText(transaction.runningBalance),
      reversed: transaction.reversed === true,
      reversal: transaction.isReversal === true,
      note: optionalText(transaction.note),
      paymentDetails: payment ? {
        paymentType: optionalText(payment.paymentType?.name),
        accountNumber: optionalText(payment.accountNumber),
        checkNumber: optionalText(payment.checkNumber),
        routingCode: optionalText(payment.routingCode),
        receiptNumber: optionalText(payment.receiptNumber),
        bankNumber: optionalText(payment.bankNumber),
      } : null,
    };
  }

  async function savingsActivity(clientId, accountId, actor) {
    const path = await linkedAccountPath(clientId, 'savings', accountId, actor);
    const account = await read(path + '?associations=transactions', actor, {
      decimalFields: SAVINGS_TRANSACTION_DECIMALS,
    });
    if (account?.id !== accountId || !Array.isArray(account.transactions)) {
      throw new ApiError(502, 'Fineract returned incomplete savings activity.');
    }
    return account;
  }

  async function savingsHistory(clientId, accountId, actor) {
    const account = await savingsActivity(clientId, accountId, actor);
    const history = account.transactions.map(entry => {
      const type = entry?.transactionType;
      const date = nativeDate(entry?.date);
      if (!isNativeId(entry?.id) || !type?.value || !date) {
        throw new ApiError(502, 'Fineract returned incomplete savings activity.');
      }
      return {
        id: entry.id,
        date,
        type: type.value,
        amount: optionalText(entry.amount),
        runningBalance: optionalText(entry.runningBalance),
        externalId: optionalText(entry.externalId),
        debit: [type.withdrawal, type.feeDeduction, type.overdraftInterest, type.withholdTax].includes(true),
        accrual: type.accrual === true,
        reversed: entry.reversed === true,
      };
    });
    return { account: accountView(account, 'savings'), history };
  }

  async function savingsGeneral(clientId, accountId, actor) {
    const path = await linkedAccountPath(clientId, 'savings', accountId, actor);
    const account = await request(path, {
      authorization: actor.authorization, decimalFields: SAVINGS_GENERAL_DECIMALS,
    });
    if (!account?.status?.value || !account.summary || !account.currency?.code) {
      throw new ApiError(502, 'Fineract returned incomplete savings account details.');
    }
    return savingsGeneralView(account, nativeDate);
  }

  async function loanGeneral(clientId, accountId, actor) {
    const path = await linkedAccountPath(clientId, 'loans', accountId, actor);
    const loan = await request(path, { authorization: actor.authorization, decimalFields: loanGeneralDecimals });
    if (loan?.id !== accountId || !loan.status?.value || !loan.currency?.code) {
      throw new ApiError(502, 'Fineract returned incomplete loan account details.');
    }
    return loanGeneralView(loan, nativeDate);
  }

  async function savingsTransactionTemplate(clientId, accountId, actor) {
    const path = await linkedAccountPath(clientId, 'savings', accountId, actor);
    const template = await read(`${path}/transactions/template`, actor);
    if (!template || typeof template !== 'object' || Array.isArray(template)) {
      throw new ApiError(502, 'Fineract returned an unreadable savings transaction template.');
    }
    return {
      transactionDate: nativeDate(template.date ?? template.transactionDate),
      currency: typeof template.currency?.code === 'string' ? template.currency.code : null,
      paymentTypeOptions: (Array.isArray(template.paymentTypeOptions) ? template.paymentTypeOptions : [])
        .filter(option => isNativeId(option?.id) && typeof option?.name === 'string')
        .map(({ id, name }) => ({ id, name })),
    };
  }

  async function prepareSavingsTransaction(clientId, accountId, command, input, idempotencyKey, actor) {
    if (!isNativeId(actor.nativeUserId)) {
      throw new ApiError(403, 'Fineract did not establish a stable staff identity for this savings action.');
    }

    const credentials = Buffer.from(actor.authorization.slice('Basic '.length), 'base64').toString('utf8');
    const separator = credentials.indexOf(':');
    if (separator < 1) throw new ApiError(401, 'Sign in again before submitting a savings transaction.');
    const current = await signIn({
      username: credentials.slice(0, separator),
      password: credentials.slice(separator + 1),
    });
    if (current.nativeUserId !== actor.nativeUserId || !current.savingsActions.includes(command)) {
      throw new ApiError(403, 'Fineract did not authorize this savings action for the current staff actor.');
    }

    const path = await linkedAccountPath(clientId, 'savings', accountId, current);
    const body = { ...input, locale: 'en', dateFormat: 'yyyy-MM-dd' };
    async function dispatch() {
      const result = await request(`${path}/transactions?command=${command}`, {
        authorization: current.authorization,
        idempotencyKey,
        body,
      });
      // A maker-checker response can carry an entity ID even though no transaction posted.
      const resourceId = result?.rollbackTransaction !== true && isNativeId(result?.resourceId) ? result.resourceId : null;
      const commandId = isNativeId(result?.commandId) ? result.commandId : null;
      if (resourceId === null && commandId === null) throw new ApiError(502, reconciliationMessage);
      return { resourceId, commandId };
    }

    return { actorId: current.nativeUserId, body, dispatch, authorizeReplay: () => read(path, current) };
  }

  return {
    signIn, search, detail, general, generalPortfolio, account, savingsGeneral, loanGeneral,
    savingsTransactionDetails, savingsHistory, savingsTransactionTemplate, prepareSavingsTransaction,
    finance: createFinanceBindings(read),
  };

}

async function boundedText(response, maxBytes) {
  const segments = [];
  let size = 0;
  for await (const bin of response.body) {
    size += bin.byteLength;
    if (size > maxBytes) throw new ApiError(502, 'The native response exceeds the review limit.');
    segments.push(bin);
  }
  return Buffer.concat(segments, size).toString('utf8');
}

function accountPath(kind, id) {
  return (kind === 'savings' ? 'savingsaccounts/' : 'loans/') + id;
}

function isNativeId(value) {
  return Number.isSafeInteger(value) && value > 0;
}

function nativeDate(value) {
  const candidate = Array.isArray(value) && value.length === 3 && value.every(Number.isInteger)
    ? value.map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0')).join('-')
    : value;
  if (typeof candidate !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(candidate)) return null;
  const date = new Date(`${candidate}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === candidate ? candidate : null;
}

function optionalText(value) {
  return typeof value === 'string' && value.trim() ? value : null;
}

function clientView(client) {
  return {
    id: client.id,
    displayName: client.displayName,
    accountNo: client.accountNo,
    officeName: client.officeName,
    status: client.status?.value ?? 'Unknown',
  };
}

function clientGeneralView(client) {
  return {
    client: clientView(client),
    general: {
      externalId: optionalText(client.externalId),
      activationDate: nativeDate(client.activationDate),
      staffName: optionalText(client.staffName),
      groups: Array.isArray(client.groups)
        ? client.groups.map(group => optionalText(group?.name)).filter(Boolean)
        : [],
      clientType: optionalText(client.clientType?.name),
      mobileNo: optionalText(client.mobileNo),
      emailAddress: optionalText(client.emailAddress),
    },
  };
}

function accountView(account, kind) {
  const savings = kind === 'savings';
  return {
    id: account.id,
    accountNo: account.accountNo,
    productName: savings ? account.savingsProductName : account.loanProductName,
    status: account.status?.value ?? 'Unknown',
    balance: (savings ? account.summary?.accountBalance : account.summary?.totalOutstanding) ?? null,
    currency: account.currency?.code ?? null,
    ...(Array.isArray(account.transactions) && {
      transactions: account.transactions.filter(transaction => !transaction.reversed).map(transaction => ({
        id: transaction.id,
        date: Array.isArray(transaction.date)
          ? transaction.date.map((part, index) => String(part).padStart(index === 0 ? 4 : 2, '0')).join('-')
          : transaction.date,
        type: transaction.transactionType?.value ?? transaction.type?.value ?? 'Transaction',
        amount: transaction.amount,
        ...(savings && isNativeId(transaction.paymentDetailData?.paymentType?.id) && {
          paymentTypeId: transaction.paymentDetailData.paymentType.id,
        }),
      })),
    }),
  };
}
