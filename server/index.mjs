import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ApiError, createNativeClient, isSavingsAction } from './fineract.mjs';
import { createPreviewClient } from './preview.mjs';
import { reportCsv } from './finance.mjs';
import { profiles } from './profiles.mjs';
import { openSavingsIntents } from './savings-intents.mjs';
import { parseSavingsIdempotencyKey, parseSavingsTransaction } from './savings.mjs';

const COOKIE = 'fabric_staff';
const SESSION_TTL = 30 * 60 * 1000;
const TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

export async function createApp({
  mode = 'preview',
  bank = 'bank-a',
  baseUrl,
  tenant = 'default',
  logoPath,
  build = '0.1.0',
  coreClient,
  savingsIntentPath,
  savingsIntentKey,
  dist = new URL('../dist/', import.meta.url),
} = {}) {
  if (!['preview', 'connected'].includes(mode) || !Object.hasOwn(profiles, bank)) {
    throw new Error('Invalid local V4 mode or bank profile.');
  }
  const logo = logoPath && await readFile(logoPath);
  const profile = { ...profiles[bank], logoAvailable: Boolean(logo) };
  const core = coreClient ?? (mode === 'connected'
    ? createNativeClient(baseUrl, tenant)
    : createPreviewClient(profile));
  const sessions = new Map();
  const savingsIntents = mode === 'connected' && (savingsIntentPath || savingsIntentKey)
    ? openSavingsIntents(savingsIntentPath ?? '', savingsIntentKey)
    : null;

  function session(actor) {
    const user = actor ? {
      name: actor.name,
      role: actor.role,
      ...(mode === 'connected' && {
        savingsActions: actor.savingsActions ?? [],
        savingsWritesEnabled: Boolean(savingsIntents),
      }),
    } : null;
    return { mode, profile, build, user };
  }

  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");

    try {
      const host = req.headers.host ?? '';
      if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)) {
        throw new ApiError(403, 'This review is available on the local Docker host.');
      }
      const origin = 'http://' + host;
      const url = new URL(req.url, origin);
      if (url.origin !== origin || (req.headers.origin && req.headers.origin !== origin)) {
        throw new ApiError(403, 'Use the local review origin for this request.');
      }

      if (url.pathname === '/healthz' && req.method === 'GET') {
        return sendJson(res, 200, { status: 'ok', mode, build });
      }
      if (url.pathname === '/brand/logo' && req.method === 'GET' && logo) {
        res.writeHead(200, { 'Content-Type': 'image/webp' }).end(logo);
        return;
      }

      const id = (req.headers.cookie ?? '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([a-f0-9-]+)'))?.[1];
      const actor = sessions.get(id);
      if (actor && actor.expiresAt <= Date.now()) sessions.delete(id);
      const signedIn = sessions.get(id);

      if (url.pathname === '/api/session') {
        if (req.method === 'GET') return sendJson(res, 200, session(signedIn));
        if (req.method === 'DELETE') {
          sessions.delete(id);
          res.writeHead(204, { 'Set-Cookie': sessionCookie('', 0) }).end();
          return;
        }
        if (req.method === 'POST') {
          const body = await readJson(req);
          const credentials = parseCredentials(body, mode);
          const identity = await core.signIn(credentials);
          sessions.delete(id);
          for (const [key, record] of sessions) {
            if (record.expiresAt <= Date.now()) sessions.delete(key);
          }
          if (sessions.size >= 500) throw new ApiError(429, 'This review has reached its session limit.');
          const key = randomUUID();
          sessions.set(key, { ...identity, expiresAt: Date.now() + SESSION_TTL });
          res.setHeader('Set-Cookie', sessionCookie(key, SESSION_TTL / 1000));
          return sendJson(res, 200, session(identity));
        }
      }

      if (url.pathname.startsWith('/api/')) {
        if (!signedIn) throw new ApiError(401, 'Sign in to continue.');
        const savingsRoute = /^\/api\/clients\/([1-9]\d*)\/savings\/([1-9]\d*)\/transactions(\/template)?$/.exec(url.pathname);
        if (savingsRoute) {
          const [, clientId, accountId, template] = savingsRoute;
          if (mode !== 'connected' || req.method !== (template ? 'GET' : 'POST')) {
            throw new ApiError(405, 'This savings action is unavailable in this mode or with this method.');
          }
          const command = url.searchParams.get('command');
          if (url.searchParams.size !== 1 || !isSavingsAction(command)) {
            throw new ApiError(400, 'Select a supported savings transaction command.');
          }
          if (!template && req.headers.origin !== origin) {
            throw new ApiError(403, 'Submit banking actions from the signed-in review origin.');
          }
          if (!signedIn.savingsActions?.includes(command)) {
            throw new ApiError(403, 'Your Fineract role has not granted this savings action.');
          }
          const client = asId(clientId);
          const account = asId(accountId);
          if (template) {
            return sendJson(res, 200, await core.savingsTransactionTemplate(client, account, signedIn));
          }
          const key = parseSavingsIdempotencyKey(req.headers['idempotency-key']);
          const transaction = parseSavingsTransaction(await readJson(req, 'savings transaction'));
          if (!savingsIntents) throw new ApiError(503, 'Durable savings intent storage is not configured.');
          const prepared = await core.prepareSavingsTransaction(client, account, command, transaction, key, signedIn);
          const outcome = await savingsIntents.submit({
            bank: profile.id,
            tenant,
            actorId: prepared.actorId,
            clientId: client,
            accountId: account,
            command,
            body: prepared.body,
            idempotencyKey: key,
          }, prepared.dispatch, prepared.authorizeReplay);
          return sendJson(res, 200, outcome);
        }
        if (req.method !== 'GET') throw new ApiError(405, 'This review supports read-only banking access.');
        const savingsTransaction = /^\/api\/clients\/([1-9]\d*)\/savings\/([1-9]\d*)\/transactions\/([1-9]\d*)$/.exec(url.pathname);
        if (savingsTransaction) {
          if (mode !== 'connected') throw new ApiError(405, 'Transaction details require a connected staff session.');
          if (url.search) throw new ApiError(400, 'Transaction details do not accept query parameters.');
          const [, clientId, accountId, transactionId] = savingsTransaction;
          return sendJson(res, 200, await core.savingsTransactionDetails(
            asId(clientId), asId(accountId), asId(transactionId), signedIn,
          ));
        }
        if (url.pathname.startsWith('/api/finance/')) {
          if (!core.finance) throw new ApiError(404, 'Connected Finance is unavailable in this environment.');
          const financeRoute = /^\/api\/finance\/(journal|accounts|reports)$/.exec(url.pathname);
          if (financeRoute) {
            return sendJson(res, 200, await core.finance[financeRoute[1]](url.searchParams, signedIn));
          }
          const reportRoute = /^\/api\/finance\/reports\/([a-z-]+)$/.exec(url.pathname);
          if (!reportRoute) throw new ApiError(404, 'The requested Finance route is unavailable.');
          const result = await core.finance.runReport(reportRoute[1], url.searchParams, signedIn);
          const { format, fileName, ...report } = result;
          if (format === 'csv') {
            return res.writeHead(200, {
              'Content-Type': 'text/csv; charset=utf-8',
              'Content-Disposition': `attachment; filename="${fileName}"`,
            }).end(reportCsv(report));
          }
          return sendJson(res, 200, report);
        }
        if (url.pathname === '/api/clients') {
          const query = (url.searchParams.get('q') ?? '').trim();
          if (query.length > 100) throw new ApiError(400, 'Enter at most 100 characters.');
          return sendJson(res, 200, { clients: await core.search(query, signedIn) });
        }

        const route = /^\/api\/clients\/([1-9]\d*)(?:\/(savings|loans)\/([1-9]\d*))?$/.exec(url.pathname);
        if (!route) throw new ApiError(404, 'The requested API route is unavailable.');
        const [, clientId, kind, accountId] = route;
        if (!kind && url.searchParams.get('view') === 'general') {
          if (mode !== 'connected') throw new ApiError(405, 'The General view requires a connected staff session.');
          return sendJson(res, 200, await core.general(asId(clientId), signedIn));
        }
        if (!kind && url.searchParams.get('view') === 'general-portfolio') {
          if (mode !== 'connected') throw new ApiError(405, 'The General view requires a connected staff session.');
          return sendJson(res, 200, await core.generalPortfolio(asId(clientId), signedIn));
        }
        if (kind === 'savings' && url.searchParams.get('view') === 'general') {
          if (mode !== 'connected') throw new ApiError(405, 'The General view requires a connected staff session.');
          return sendJson(res, 200, await core.savingsGeneral(asId(clientId), asId(accountId), signedIn));
        }
        if (kind === 'savings' && url.searchParams.get('view') === 'transactions') {
          if (mode !== 'connected') throw new ApiError(405, 'Transactions require a connected staff session.');
          if (url.searchParams.size !== 1) throw new ApiError(400, 'Select one savings view.');
          return sendJson(res, 200, await core.savingsHistory(asId(clientId), asId(accountId), signedIn));
        }
        if (kind === 'loans' && url.searchParams.get('view') === 'general') {
          if (mode !== 'connected') throw new ApiError(405, 'The General view requires a connected staff session.');
          return sendJson(res, 200, await core.loanGeneral(asId(clientId), asId(accountId), signedIn));
        }
        const result = kind
          ? await core.account(asId(clientId), kind, asId(accountId), signedIn)
          : await core.detail(asId(clientId), signedIn);
        return sendJson(res, 200, result);
      }

      if (!['GET', 'HEAD'].includes(req.method)) throw new ApiError(405, 'This method is unavailable.');
      const assetPath = url.pathname.startsWith('/assets/') ? url.pathname.slice(1) : 'index.html';
      if (!/^assets\/[a-zA-Z0-9_.-]+$/.test(assetPath) && assetPath !== 'index.html') {
        throw new ApiError(404, 'This file is unavailable.');
      }
      const file = await readFile(new URL(assetPath, dist)).catch(error => {
        if (error.code === 'ENOENT') throw new ApiError(404, 'This file is unavailable.');
        throw error;
      });
      res.writeHead(200, {
        'Content-Type': TYPES[extname(assetPath)] ?? 'application/octet-stream',
        'Content-Length': file.length,
      }).end(req.method === 'HEAD' ? undefined : file);
    } catch (error) {
      if (error instanceof ApiError) return sendJson(res, error.status, { message: error.message });
      console.error('Unexpected request error:', error.name);
      return sendJson(res, 500, { message: 'The review service could not complete your request.' });
    }
  });
  if (savingsIntents) server.once('close', () => savingsIntents.close());
  server.requestTimeout = 15_000;
  return server;
}

function asId(raw) {
  const id = Number(raw);
  if (!Number.isSafeInteger(id)) throw new ApiError(404, 'The requested record is unavailable.');
  return id;
}

function sessionCookie(value, maxAge) {
  return `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Strict`;
}

async function readJson(req, label = 'sign-in') {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    throw new ApiError(415, 'Send the request as JSON.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4096) throw new ApiError(413, `The ${label} request is too large.`);
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new ApiError(400, `The ${label} request is invalid.`);
  }
}

function parseCredentials(body, mode) {
  if (mode === 'preview') return {};
  const username = typeof body?.username === 'string' ? body.username.trim() : '';
  const password = body?.password;
  if (!username || username.includes(':') || username.length > 128
    || typeof password !== 'string' || password.length < 1 || password.length > 1024) {
    throw new ApiError(400, 'Enter your staff username and password.');
  }
  return { username, password };
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(data));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { APP_MODE, APP_HOST, APP_PORT, BANK_PROFILE, FINERACT_BASE_URL, FINERACT_TENANT_ID,
    V4_BRAND_LOGO_PATH, V4_BUILD, V4_SAVINGS_INTENT_DB, V4_SAVINGS_INTENT_KEY } = process.env;
  const server = await createApp({
    mode: APP_MODE,
    bank: BANK_PROFILE,
    baseUrl: FINERACT_BASE_URL,
    tenant: FINERACT_TENANT_ID,
    logoPath: V4_BRAND_LOGO_PATH,
    build: V4_BUILD,
    savingsIntentPath: V4_SAVINGS_INTENT_DB,
    savingsIntentKey: V4_SAVINGS_INTENT_KEY,
  });
  const host = APP_HOST || '127.0.0.1';
  const port = Number(APP_PORT || 3000);
  server.listen(port, host, () => console.log(`Fabric review listening on ${host}:${port}`));
}
