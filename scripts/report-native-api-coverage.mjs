import { readFile } from 'node:fs/promises';

const input = process.argv[2];
if (!input || process.argv.length !== 3) {
  console.error('Usage: node scripts/report-native-api-coverage.mjs <qualified-fineract-openapi.json>');
  process.exit(2);
}

const spec = JSON.parse(await readFile(input, 'utf8'));
const register = JSON.parse(await readFile(new URL('../docs/parity/fineract-bindings.json', import.meta.url), 'utf8'));
if ((typeof spec.openapi !== 'string' && spec.swagger !== '2.0') || !spec.paths || typeof spec.paths !== 'object') {
  throw new Error('Supply an OpenAPI or Swagger snapshot from the qualified Fineract runtime.');
}

const verbs = new Set(['get', 'put', 'post', 'delete', 'patch', 'head', 'options', 'trace']);
const normalize = (path) => path.replace(/^.*\/api\/v1(?=\/)/, '').replace(/\{[^}]+\}/g, '{}');
const key = (method, path) => method.toUpperCase() + ' ' + normalize(path);
const byOperation = new Map();
for (const binding of register.bindings) {
  const id = key(binding.method, binding.nativePath);
  if (!byOperation.has(id)) byOperation.set(id, []);
  byOperation.get(id).push(binding);
}

const native = new Set();
const operations = [];
for (const [path, item] of Object.entries(spec.paths)) {
  for (const [verb, operation] of Object.entries(item)) {
    if (!verbs.has(verb)) continue;
    const id = key(verb, path);
    native.add(id);
    operations.push({
      method: verb.toUpperCase(),
      path,
      tags: operation.tags ?? [],
      operationId: operation.operationId ?? null,
      v4Bindings: byOperation.get(id) ?? [],
    });
  }
}

const matched = operations.filter((operation) => operation.v4Bindings.length > 0).length;
const stale = [...byOperation.keys()].filter((id) => !native.has(id));

console.log(JSON.stringify({
  sourceCommit: register.sourceCommit,
  openApiVersion: spec.info?.version ?? null,
  interpretation: 'Operations are native method/path pairs. Matches identify scoped bindings and do not certify feature, command, field, actor or release parity.',
  totals: { nativeOperations: operations.length, mappedOperations: matched, unmappedOperations: operations.length - matched },
  registeredOperationsMissingFromSnapshot: stale,
  operations,
}, null, 2));
if (stale.length) process.exitCode = 1;
