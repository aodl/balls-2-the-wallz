/** B2Z release planning over DFINITY certified-assets stock governance. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {contentType, sha} from './frontend_incremental_fixture.mjs';

const root = '/_b2z';
const legacyEntry = '/index.html';
const brandedMissing = '/404.html';
const sorted = object => Object.entries(object).sort(([a], [b]) => a < b ? -1 : a === b ? 0 : 1);
const identity = bytes => ({encoding: 'identity', bytes: bytes.length, sha256: sha(bytes), body: bytes});
const alias = (path, to, status = 200) => ({from: {Exact: path}, to, status, headers: []});

function representations(variants) {
  return variants.map(({encoding, bytes, sha256}) => ({encoding, bytes, sha256}));
}

function canonicalAsset(path, variants) {
  const encoded = representations(variants);
  const type = contentType(path);
  // Keep the HTML and FLAC policies distinct as well as their MIME metadata.
  const policy = path.endsWith('.flac') ? 'media' : 'revalidate';
  const digest = sha(JSON.stringify({type, policy, encoded}));
  return {key: root + '/content/' + digest + '/asset.' + path.split('.').at(-1),
    contentType: type, variants, encoded};
}

export function stockRelease(release, {legacy = false} = {}) {
  const inventory = Object.fromEntries(sorted(release).map(([path, variants]) => {
    assert(/^\/[a-zA-Z0-9/._-]+$/.test(path) && !path.startsWith(root + '/') && !path.includes('..'), path);
    assert(variants[0]?.encoding === 'identity', path);
    for (const variant of variants) {
      assert.equal(variant.bytes, variant.body.length, path);
      assert.equal(variant.sha256, sha(variant.body), path);
    }
    return [path, representations(variants)];
  }));
  assert(inventory[legacyEntry] && inventory[brandedMissing]);
  const id = sha(JSON.stringify({format: 1, legacy, inventory}));
  const prefix = root + '/v/' + id;
  const assets = new Map();
  const routes = {};
  for (const [path, variants] of sorted(release)) {
    let served = variants;
    if (path === legacyEntry && !legacy) {
      // The entry may be fetched at / or /index.html through an internal
      // rewrite. Pin its complete local graph independent of that URL.
      const source = variants[0].body.toString('utf8');
      const html = source.replace(/ (src|href)="(\.\/|\/)([^"#?]+)"/g,
        (match, attribute, _base, relative) => {
          assert(inventory['/' + relative], 'Unknown entry dependency ' + relative);
          return ' ' + attribute + '="' + prefix + '/' + relative + '"';
        });
      assert(html.includes(prefix + '/app.mjs') && html.includes(prefix + '/style.css'));
      const body = Buffer.from(html);
      served = variants.map(v => {
        if (v.encoding === 'identity') return identity(body);
        assert.equal(v.encoding, 'gzip');
        const encoded = gzipSync(body, {level: 9});
        return {...identity(encoded), encoding: 'gzip'};
      });
    }
    const asset = canonicalAsset(path, served);
    assets.set(asset.key, asset);
    routes[path] = {key: asset.key, variants: asset.encoded};
  }
  const manifest = {format: 1, id, legacy, prefix, routes};
  const manifestPath = prefix + '/manifest.json';
  assert(!Object.hasOwn(routes, '/manifest.json'), 'Manifest path is reserved');
  const manifestBytes = Buffer.from(JSON.stringify(manifest) + '\n');
  const manifestAsset = canonicalAsset('/manifest.json', [identity(manifestBytes)]);
  assets.set(manifestAsset.key, manifestAsset);
  return {manifest, manifestPath, manifestKey: manifestAsset.key, assets};
}

export function stockPublication({active, previous, legacy}) {
  assert(!legacy || legacy.manifest.legacy);
  const assets = new Map();
  const aliases = new Map();
  for (const release of [legacy, previous, active].filter(Boolean)) {
    for (const [key, asset] of release.assets) assets.set(key, asset);
    const {prefix, routes} = release.manifest;
    for (const [path, asset] of sorted(routes)) {
      const url = release.manifest.legacy ? path : prefix + path;
      aliases.set(url, alias(url, asset.key));
    }
    aliases.set(release.manifestPath, alias(release.manifestPath, release.manifestKey));
  }
  const entry = active.manifest.routes[legacyEntry].key;
  aliases.set('/', alias('/', entry));
  aliases.set(legacyEntry, alias(legacyEntry, entry));
  aliases.set(root + '/active.json', alias(root + '/active.json', active.manifestKey));
  if (previous) aliases.set(root + '/previous.json', alias(root + '/previous.json', previous.manifestKey));
  const missing = active.manifest.routes[brandedMissing].key;
  const rules = [...aliases.values(), {from: {Subtree: '/'}, to: missing, status: 404, headers: []}];
  return {assets, rules, active: active.manifest.id, previous: previous?.manifest.id ?? null};
}

const compare = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));
export const STOCK_UPLOAD_CHUNK_BYTES = 1024 * 1024;

export function stockAssetHeaders(path, policy) {
  return [...policy,['cache-control',path.endsWith('.flac')
    ? 'public, max-age=31536000, immutable' : 'no-cache']];
}

/** Reproduce the pinned state-hash v1 format from the reviewed input bytes. */
export function stockStateHash(plan, policy) {
  const hash = createHash('sha256');
  function number(value, width) {
    const bytes = Buffer.alloc(width);
    if (width === 8) bytes.writeBigUInt64LE(BigInt(value));
    else bytes.writeUIntLE(value, 0, width);
    hash.update(bytes);
  }
  function text(value) {
    const bytes = Buffer.from(value);
    number(bytes.length, 4);
    hash.update(bytes);
  }
  function headers(values) {
    const sorted = [...values].sort(([nameA, valueA], [nameB, valueB]) =>
      compare(nameA.toLowerCase(), nameB.toLowerCase()) || compare(valueA, valueB));
    number(sorted.length, 4);
    for (const [name, value] of sorted) {
      text(name);
      text(value);
    }
  }
  number(1, 1);
  number(plan.assets.size, 8);
  for (const [path, asset] of [...plan.assets].sort(([a], [b]) => compare(a, b))) {
    text(path);
    text(asset.contentType);
    headers(stockAssetHeaders(path, policy));
    number(asset.variants.length, 4);
    const tags = {identity:0, gzip:1, br:2};
    for (const variant of [...asset.variants].sort((a, b) => tags[a.encoding] - tags[b.encoding])) {
      number(tags[variant.encoding], 1);
      hash.update(Buffer.from(variant.sha256, 'hex'));
      number(variant.bytes, 8);
      const count = Math.max(1, Math.ceil(variant.bytes / STOCK_UPLOAD_CHUNK_BYTES));
      number(count, 4);
      if (count > 1) {
        for (let offset = 0; offset < variant.bytes; offset += STOCK_UPLOAD_CHUNK_BYTES) {
          const part = variant.body.subarray(offset, offset + STOCK_UPLOAD_CHUNK_BYTES);
          number(part.length, 4);
          hash.update(Buffer.from(sha(part), 'hex'));
        }
      }
    }
  }
  number(plan.rules.length, 4);
  for (const {from, to, status, headers: values} of plan.rules) {
    number(from.Exact === undefined ? 1 : 0, 1);
    text(from.Exact ?? from.Subtree);
    text(to);
    number(status, 2);
    headers(values);
  }
  return hash.digest('hex');
}
