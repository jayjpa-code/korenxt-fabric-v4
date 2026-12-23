import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { profiles } from './profiles.mjs';

const customerReviews = new Map([
  ['fabon-a.localhost:47008', { bank: 'bank-a', bffOrigin: 'http://fabon-bff:8080' }],
  ['fabon-b.localhost:47018', { bank: 'bank-b', bffOrigin: 'http://fabon-b-bff:8080' }],
]);
const auth = '/api/v1/authentication/';
const authPaths = new Map([
  [`${auth}login`, ['email', 'password']],
  [`${auth}2fa`, ['challengeToken', 'token']],
  [`${auth}refresh`, []],
  [`${auth}logout`, []],
]);
const readPaths = new Set(['/api/v1/user/profile', '/api/v1/summary/accounts']);
const cookiePaths = new Map([['access_token', '/api/v1'], ['refresh_token', '/api/v1/authentication']]);
const deviceHeader = 'x-device-fingerprint';
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

class CustomerRequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function parseOrigin(value) {
  const parsed = new URL(value);
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== value) {
    throw new Error('Set an exact HTTP(S) origin without credentials, path, or query.');
  }
  return parsed;
}

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(data));
}

function customerRoute(path) {
  if (readPaths.has(path)) return true;
  const account = /^\/api\/v1\/(?:savings|loans)\/([1-9]\d*)(?:\/transactions)?$/.exec(path);
  return Boolean(account && Number.isSafeInteger(Number(account[1])));
}

function selectCookies(value, isAuth) {
  const selected = new Map();
  for (const pair of (value ?? '').split(';')) {
    const [name, ...parts] = pair.trim().split('=');
    if (name !== 'access_token' && !(isAuth && name === 'refresh_token')) continue;
    if (selected.has(name)) throw new CustomerRequestError(400, 'Duplicate customer session cookie.');
    selected.set(name, parts.join('='));
  }
  return Array.from(selected, ([name, cookie]) => `${name}=${cookie}`).join('; ');
}

function approvedResponseCookies(headers, secure) {
  const cookies = headers.getSetCookie();
  for (const line of cookies) {
    const [pair, ...attributes] = line.split(';');
    const [name] = pair.split('=');
    const properties = attributes.map(value => value.trim().toLowerCase());
    const path = cookiePaths.get(name);
    if (!path || !properties.includes(`path=${path}`) || !properties.includes('httponly')
      || !properties.includes('samesite=strict') || properties.some(value => value.startsWith('domain='))
      || (secure && !properties.includes('secure'))) {
      throw new CustomerRequestError(502, 'Customer session cookie policy could not be verified.');
    }
  }
  return cookies;
}

async function readAuthBody(req, keys) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 8192) throw new CustomerRequestError(413, 'The customer authentication request is too large.');
    chunks.push(chunk);
  }
  if (keys.length === 0) {
    if (size) throw new CustomerRequestError(400, 'This customer request does not accept a body.');
    return undefined;
  }
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new CustomerRequestError(415, 'Send a customer authentication request as JSON.');
  }
  const raw = Buffer.concat(chunks);
  let fields;
  try {
    fields = JSON.parse(raw.toString('utf8'));
  } catch {
    throw new CustomerRequestError(400, 'Invalid customer authentication request.');
  }
  if (!fields || Array.isArray(fields) || Object.keys(fields).length !== keys.length
    || !keys.every(key => Object.hasOwn(fields, key) && typeof fields[key] === 'string')) {
    throw new CustomerRequestError(400, 'Invalid customer authentication fields.');
  }
  return raw;
}

export async function createCustomerApp({
  origin,
  bffOrigin,
  logoPath,
  build = '0.1.0',
  dist = new URL('../dist/', import.meta.url),
  fetchBff = fetch,
} = {}) {
  const publicOrigin = parseOrigin(origin);
  const review = customerReviews.get(publicOrigin.host);
  if (!review) throw new Error('Use an approved customer review host and port.');
  if (bffOrigin !== review.bffOrigin) throw new Error('Use the private customer BFF assigned to this review host.');
  const privateOrigin = new URL(review.bffOrigin);
  const logo = logoPath && await readFile(logoPath);
  const profile = { ...profiles[review.bank], logoAvailable: Boolean(logo) };

  async function requestBff(req, res, path) {
    const keys = authPaths.get(path);
    const isAuth = Boolean(keys);
    if (req.method !== (isAuth ? 'POST' : 'GET')) {
      throw new CustomerRequestError(405, 'This method is unavailable on the customer review.');
    }
    if (isAuth && req.headers.origin !== publicOrigin.origin) {
      throw new CustomerRequestError(403, 'Use the customer review origin to manage your session.');
    }
    const fingerprint = req.headers[deviceHeader];
    if (!uuid.test(fingerprint ?? '')) throw new CustomerRequestError(400, 'Missing customer device reference.');

    const headers = { Accept: 'application/json', [deviceHeader]: fingerprint };
    if (path !== `${auth}login` && path !== `${auth}2fa`) {
      const cookies = selectCookies(req.headers.cookie, isAuth);
      if (cookies) headers.Cookie = cookies;
    }
    const body = isAuth ? await readAuthBody(req, keys) : undefined;
    if (body) headers['Content-Type'] = 'application/json';

    const upstream = await fetchBff(new URL(path, privateOrigin), {
      method: req.method,
      headers,
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    }).catch(() => { throw new CustomerRequestError(503, 'Customer banking is temporarily unavailable.'); });

    const payload = Buffer.from(await upstream.arrayBuffer().catch(() => {
      throw new CustomerRequestError(503, 'Customer banking is temporarily unavailable.');
    }));
    if (isAuth) {
      const cookies = approvedResponseCookies(upstream.headers, publicOrigin.protocol === 'https:');
      if (cookies.length) res.setHeader('Set-Cookie', cookies);
    }
    const contentType = upstream.headers.get('content-type');
    if (contentType?.toLowerCase().includes('json')) res.setHeader('Content-Type', contentType);
    const retryAfter = upstream.headers.get('retry-after');
    if (retryAfter) res.setHeader('Retry-After', retryAfter);
    res.writeHead(upstream.status).end(payload);
  }

  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");

    try {
      if (req.headers.host !== publicOrigin.host || (req.headers.origin && req.headers.origin !== publicOrigin.origin)) {
        throw new CustomerRequestError(403, 'Use the configured customer review origin.');
      }
      const url = new URL(req.url, publicOrigin);
      if (req.url !== url.pathname) throw new CustomerRequestError(404, 'This customer route is unavailable.');
      const path = url.pathname;

      if (authPaths.has(path) || customerRoute(path)) {
        await requestBff(req, res, path);
        return;
      }
      if (!['GET', 'HEAD'].includes(req.method)) {
        throw new CustomerRequestError(404, 'This customer route is unavailable.');
      }
      if (path === '/healthz') return sendJson(res, 200, { status: 'ok', channel: 'customer', build });
      if (path === '/fabric/customer-profile') return sendJson(res, 200, { bank: profile, build });
      if (path === '/brand/logo' && logo) {
        res.writeHead(200, { 'Content-Type': 'image/webp' }).end(logo);
        return;
      }

      const asset = path === '/' ? 'customer.html' : path.slice(1);
      if (asset !== 'customer.html' && !/^assets\/[a-zA-Z0-9_.-]+$/.test(asset)) {
        throw new CustomerRequestError(404, 'This customer route is unavailable.');
      }
      const file = await readFile(new URL(asset, dist)).catch(error => {
        if (error.code === 'ENOENT') throw new CustomerRequestError(404, 'This customer file is unavailable.');
        throw error;
      });
      res.writeHead(200, {
        'Content-Type': mimeTypes[extname(asset)] ?? 'application/octet-stream',
        'Content-Length': file.length,
      }).end(req.method === 'HEAD' ? undefined : file);
    } catch (error) {
      const status = error instanceof CustomerRequestError ? error.status : 500;
      const message = error instanceof CustomerRequestError ? error.message : 'The customer request could not be completed.';
      sendJson(res, status, { message });
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = await createCustomerApp({
    origin: process.env.FABON_ORIGIN,
    bffOrigin: process.env.FABON_BFF_ORIGIN,
    logoPath: process.env.FABON_BRAND_LOGO_PATH,
    build: process.env.V4_BUILD,
  });
  server.listen(Number(process.env.APP_PORT || 3000), process.env.APP_HOST || '127.0.0.1');
}
