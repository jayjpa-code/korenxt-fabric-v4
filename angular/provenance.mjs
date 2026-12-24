import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [variant, artifact, npm] = process.argv.slice(2);
const here = import.meta.dirname;
const sha256 = value => createHash('sha256').update(value).digest('hex');
const read = path => readFileSync(path);
const lock = JSON.parse(read(join(here, 'upstream.lock.json')));

function checksums(directory, prefix = '') {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    const relative = prefix + entry.name;
    if (entry.isDirectory()) return checksums(path, relative + '/');
    return [`${sha256(read(path))}  ${relative}`];
  }).sort();
}

const buildInputs = [
  sha256(read(join(here, 'upstream.lock.json'))),
  sha256(read(join(here, 'build.sh'))),
  sha256(read(join(here, 'provenance.mjs'))),
  ...(variant === 'themed' ? checksums(join(here, 'overlay')) : []),
];
const assetHashes = checksums(join(artifact, 'browser'));
const checkoutSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: here, encoding: 'utf8' }).trim();
const provenance = {
  variant,
  upstream: lock.upstream,
  checkoutSha,
  toolchain: { node: process.versions.node, npm, platform: process.platform, architecture: process.arch },
  buildInputSha256: sha256(buildInputs.join('\n')),
  browserIndexSha256: sha256(read(join(artifact, 'browser', 'index.html'))),
  browserManifestSha256: sha256(assetHashes.join('\n') + '\n'),
  builtAt: new Date().toISOString(),
};

writeFileSync(join(artifact, 'browser-sha256.txt'), assetHashes.join('\n') + '\n');
writeFileSync(join(artifact, 'build-provenance.json'), JSON.stringify(provenance, null, 2) + '\n');
