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

const upstreamCss = [
  '@astryxdesign/core/reset.css',
  '@astryxdesign/core/astryx.css',
  '@mifos/kasturi/theme.css',
  '@mifos/kasturi/fonts.css',
  '@mifos/kasturi/kasturi.css',
  '@mifos/kasturi/components.css',
];
const required = [
  ['@mifos/kasturi', 'AppShell'],
  ['@mifos/kasturi', 'Section'],
  ['@mifos/kasturi', 'LedgerTable'],
  ['@mifos/kasturi', 'TenantProvider'],
  ['@astryxdesign/core/TextInput', 'TextInput'],
  ['@astryxdesign/core/theme', 'Theme'],
];

function verifyEntrypoint({ channel, html, entry, overrides, appPath, components }) {
  const importedCss = [...read(entry).matchAll(/^import ['"]([^'"]+\.css)['"];/gm)].map(match => match[1]);
  assert.deepEqual(importedCss, [...upstreamCss, overrides], `${channel} loads the reviewed upstream styles before Fabric overrides`);
  assert.match(read(html), /data-astryx-theme="kasturi"/);
  const app = ts.createSourceFile(appPath, read(appPath), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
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

  for (const [pkg, symbol] of components) {
    assert.ok(
      [...imports].some(([name, [from, original]]) => from === pkg && original === symbol && mounted.has(name)),
      `The ${channel} experience must render ${symbol} from ${pkg}`,
    );
  }
}

verifyEntrypoint({ channel: 'staff', html: './index.html', entry: './main.tsx', overrides: './styles.css',
  appPath: './App.tsx', components: required });
verifyEntrypoint({ channel: 'customer', html: './customer.html', entry: './customer/main.tsx', overrides: './customer.css',
  appPath: './customer/CustomerApp.tsx', components: [...required, ['@mifos/kasturi', 'PhoneShell']] });

console.log('Verified pinned Kasturi archive, installed versions, stylesheet order, and staff and customer component composition.');
