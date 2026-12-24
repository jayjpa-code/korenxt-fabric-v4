import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';

const root = resolve('browser');
const provenance = JSON.parse(await readFile('build-provenance.json', 'utf8'));
const revision = process.env.V4_BUILD;
const variant = process.env.ANGULAR_VARIANT;
if (!/^[a-f0-9]{40}$/.test(revision ?? '') || !['original', 'themed'].includes(variant)) {
  throw new Error('Set the full review revision and Angular build variant.');
}
if (provenance.variant !== variant || !/^[a-f0-9]{40}$/.test(provenance.checkoutSha ?? '')) {
  throw new Error('The packaged Angular build provenance does not match the configured variant.');
}

const types = {
  '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.ico': 'image/x-icon',
  '.gif': 'image/gif', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
};
const logo = process.env.ANGULAR_LOGO_PATH ? await readFile(process.env.ANGULAR_LOGO_PATH) : null;
const logoType = logo && types[extname(process.env.ANGULAR_LOGO_PATH).toLowerCase()];
if (logo && (!['image/png', 'image/jpeg', 'image/webp'].includes(logoType) || logo.length > 2_097_152)) {
  throw new Error('Supply the approved PNG, JPEG or WebP logo under 2 MiB.');
}

function send(res, req, status, type, body) {
  res.writeHead(status, { 'Content-Type': type });
  res.end(req.method === 'HEAD' ? undefined : body);
}

function sendJson(res, req, status, value) {
  send(res, req, status, types['.json'], JSON.stringify(value));
}

const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'", "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:", "img-src 'self' data: blob:",
    "connect-src 'self'", "form-action 'self'", "base-uri 'self'", "frame-ancestors 'none'",
  ].join('; '));

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, req, 405, { message: 'This engineering preview has no banking connection.' });
  }

  let path;
  try {
    path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  } catch {
    return sendJson(res, req, 400, { message: 'Invalid request path.' });
  }
  if (path === '/healthz') {
    return sendJson(res, req, 200, { status: 'ok', mode: 'angular-preview', revision, variant, provenance });
  }
  if (path === '/assets/env.js') {
    const settings = {
      fineractApiUrls: '',
      allowServerSwitch: 'false',
      displayTenantSelector: 'false',
      displayBackEndInfo: 'false',
      oauthServerEnabled: false,
      oidcServerEnabled: false,
      ...(variant === 'themed' && { korenxtBrandName: process.env.ANGULAR_BRAND_NAME || 'Fabric Demo Bank A' }),
      ...(logo && { tenantLogoUrl: '/brand/logo' }),
    };
    return send(res, req, 200, types['.js'],
      `window.env = Object.assign(${JSON.stringify(settings)}, {fineractApiUrl: window.location.origin});`);
  }
  if (path === '/brand/logo' && logo) return send(res, req, 200, logoType, logo);

  const name = path === '/' ? '/index.html' : path;
  const file = resolve(root, '.' + name);
  const type = types[extname(file)];
  if (!file.startsWith(root + sep) || !type || /[\\\0]/.test(name)) {
    return sendJson(res, req, 404, { message: 'Asset unavailable.' });
  }
  try {
    if (!(await stat(file)).isFile()) return sendJson(res, req, 404, { message: 'Asset unavailable.' });
  } catch {
    return sendJson(res, req, 404, { message: 'Asset unavailable.' });
  }
  res.writeHead(200, { 'Content-Type': type });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
});

server.listen(Number(process.env.PORT || 3000), process.env.APP_HOST || '127.0.0.1');
