#!/usr/bin/env bash
# Stage an offline stock candidate from the checksum-pinned installed release.
set -euo pipefail
installed=$(realpath "$1")
observer=$(realpath "$2")
out=$(realpath -m "$3")
mkdir "$out"
printf '%s  %s\n' a713dc1c1a229cf197a60ceee43927374b777aa5ad8439408642934c426b5319 "$installed" | sha256sum -c -
unzip -q "$installed" -d "$out/installed"
(cd "$out/installed" && sha256sum -c ASSET-SHA256SUMS)
cp "$out/installed/inventory.json" "$out/installed/assets/inventory.json"
mkdir "$out/payload"
python3.11 -B tools/prepare_stock_frontend_publication.py "$out/installed/assets" "$observer" "$out/payload/assets"
cp "$observer/build-manifest.json" "$out/payload/build-manifest.json"

node --input-type=module - "$out" <<'NODE'
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';
import {loadRelease} from './tools/frontend_incremental_fixture.mjs';
import {stockRelease} from './tools/frontend_stock_release.mjs';

const root = process.argv[2];
const output = root + '/payload';
const git = ref => execFileSync('git', ['rev-parse', ref], {encoding: 'utf8'}).trim();
const source = git('HEAD');
const tree = git('HEAD^{tree}');
const build = JSON.parse(await readFile(output + '/build-manifest.json'));
assert.equal(build.source_commit, source);
assert.equal(build.source_dirty, false);
const before = await loadRelease(root + '/installed/assets');
const after = await loadRelease(output + '/assets');
assert.deepEqual(Object.keys(after), Object.keys(before));
assert.equal(Object.keys(after).length, 92);
const installed = stockRelease(before).manifest;
assert.deepEqual(installed, JSON.parse(await readFile(root + '/installed/candidate-manifest.json')));
assert.equal(installed.id, 'a59fa6a6b652201136eff5a7329f8ded1453eb8b827cf99d26a1af444518635d');
const candidate = stockRelease(after).manifest;
const changes = [];
for (const [path, variants] of Object.entries(after)) {
  assert.equal(variants.length, before[path].length);
  for (const [index, variant] of variants.entries()) {
    const previous = before[path][index];
    assert.equal(variant.encoding, previous.encoding);
    if (variant.sha256 !== previous.sha256) {
      changes.push({path, encoding: variant.encoding, bytes: variant.bytes,
        before: previous.sha256, after: variant.sha256});
    }
  }
}
assert.deepEqual(changes.map(({path, encoding}) => [path, encoding]), [
  ['/app.mjs', 'identity'], ['/app.mjs', 'gzip'],
  ['/style.css', 'identity'], ['/style.css', 'gzip'],
]);
const save = (name, data) => writeFile(output + '/' + name, JSON.stringify(data, null, 2) + '\n');
await save('candidate-manifest.json', candidate);
await save('compatible-rollback-manifest.json', installed);
await save('identity.json', {source, tree, application: candidate.id, rollback: installed.id, changes});
NODE

(
  cd "$out/payload"
  find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum >"$out/PAYLOAD-SHA256SUMS"
  mv "$out/PAYLOAD-SHA256SUMS" .
  sha256sum -c PAYLOAD-SHA256SUMS
  tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner --mode='a=rX,u+w' \
    --format=ustar -cf "$out/retained-payment-candidate.tar" .
)
(cd "$out" && sha256sum retained-payment-candidate.tar >retained-payment-candidate.tar.sha256)
