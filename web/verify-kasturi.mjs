import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const vendor = 'mifos-kasturi-0.2.0.tgz';
const expectedSha = '3d288e19efc3a9e4981db9ce31aec0b6f3072b93a6c2f94cccb3608803d154de';

const archive = readFileSync(new URL(`./vendor/${vendor}`, import.meta.url));
assert.equal(createHash('sha256').update(archive).digest('hex'), expectedSha, 'The reviewed upstream Kasturi archive is required');
assert.equal(JSON.parse(read('../package.json')).dependencies['@mifos/kasturi'], `file:web/vendor/${vendor}`);
assert.equal(JSON.parse(read('../node_modules/@mifos/kasturi/package.json')).version, '0.2.0');
assert.equal(JSON.parse(read('../node_modules/@astryxdesign/core/package.json')).version, '0.7.18');

const importedCss = [...read('./main.tsx').matchAll(/^import ['"]([^'"]+\.css)['"];/gm)].map((match) => match[1]);
assert.deepEqual(importedCss, [
  '@astryxdesign/core/reset.css',
  '@astryxdesign/core/astryx.css',
  '@mifos/kasturi/theme.css',
  '@mifos/kasturi/fonts.css',
  '@mifos/kasturi/kasturi.css',
  '@mifos/kasturi/components.css',
  './styles.css',
], 'Load the pinned upstream styles in their documented order before Fabric theme overrides');
assert.match(read('./index.html'), /data-astryx-theme="kasturi"/);

const app = ts.createSourceFile('App.tsx', read('./App.tsx'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const imports = new Map();
const mounted = new Set();

function visit(node) {
  if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
    const bindings = node.importClause?.namedBindings;
    if (bindings && ts.isNamedImports(bindings)) {
      for (const binding of bindings.elements) {
        if (!binding.isTypeOnly) {
          imports.set(binding.name.text, [node.moduleSpecifier.text, (binding.propertyName ?? binding.name).text]);
        }
      }
    }
  }
  if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && ts.isIdentifier(node.tagName)) {
    mounted.add(node.tagName.text);
  }
  ts.forEachChild(node, visit);
}
visit(app);

const required = [
  ['@mifos/kasturi', 'AppShell'],
  ['@mifos/kasturi', 'Section'],
  ['@mifos/kasturi', 'LedgerTable'],
  ['@mifos/kasturi', 'TenantProvider'],
  ['@astryxdesign/core/TextInput', 'TextInput'],
  ['@astryxdesign/core/theme', 'Theme'],
];
for (const [pkg, symbol] of required) {
  assert.ok(
    [...imports].some(([name, [from, original]]) => from === pkg && original === symbol && mounted.has(name)),
    `The staff experience must render ${symbol} from ${pkg}`,
  );
}

console.log('Verified pinned Kasturi archive, installed versions, stylesheet order, and staff component composition.');
