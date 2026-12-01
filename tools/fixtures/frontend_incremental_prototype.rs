// Disposable prototype. The live frontend does not compile this module.
use candid::{CandidType, Deserialize};
use ic_cdk::{update, api::{is_controller, msg_caller}, trap};
use sha2::{Digest, Sha256};
use std::collections::BTreeSet;

type Hash = Vec<u8>;
type Manifest = BTreeMap<String, Vec<Hash>>;

#[derive(CandidType, Deserialize)]
struct Representation {
    name: String,
    chunks: Vec<Hash>,
}

#[derive(Clone)]
struct Release {
    root: Hash,
    manifest: Manifest,
}

struct Batch {
    base: Option<Hash>,
    id: u64,
    bytes: usize,
    blocks: BTreeMap<Hash, Vec<u8>>,
}

#[derive(Default)]
struct Releases {
    next: u64,
    batch: Option<Batch>,
    current: Option<Release>,
    previous: Option<Release>,
    blocks: BTreeMap<Hash, Vec<u8>>,
}

thread_local! { static RELEASES: RefCell<Releases> = RefCell::new(Releases::default()); }

fn authorized() {
    if !is_controller(&msg_caller()) {
        trap("controller required");
    }
}

fn root(release: &Option<Release>) -> Option<Hash> {
    release.as_ref().map(|r| r.root.clone())
}

#[query]
fn active_release() -> Option<Hash> {
    RELEASES.with_borrow(|r| root(&r.current))
}

#[update]
fn begin_release(base: Option<Hash>) -> u64 {
    authorized();
    RELEASES.with_borrow_mut(|r| {
        assert_eq!(base, root(&r.current), "base release changed");
        assert!(r.batch.is_none(), "discard or finish the current batch");
        r.next += 1;
        r.batch = Some(Batch { base, id: r.next, bytes: 0, blocks: BTreeMap::new() });
        r.next
    })
}

#[update]
fn put_release_chunk(id: u64, content: Vec<u8>) -> Hash {
    authorized();
    assert!(!content.is_empty() && content.len() <= 1_048_576);
    let hash = Sha256::digest(&content).to_vec();
    RELEASES.with_borrow_mut(|r| {
        let batch = r.batch.as_mut().expect("no live batch");
        assert_eq!(batch.id, id, "stale batch");
        if !r.blocks.contains_key(&hash) && !batch.blocks.contains_key(&hash) {
            batch.bytes += content.len();
            assert!(batch.bytes <= 100 * 1024 * 1024, "staging limit");
            batch.blocks.insert(hash.clone(), content);
        }
    });
    hash
}

#[update]
fn discard_release(id: u64) {
    authorized();
    RELEASES.with_borrow_mut(|r| {
        assert_eq!(r.batch.as_ref().map(|b| b.id), Some(id), "stale batch");
        r.batch = None;
    });
}

fn route_body(chunks: &[Hash], blocks: &BTreeMap<Hash, Vec<u8>>) -> Vec<u8> {
    let mut out = Vec::new();
    for hash in chunks {
        out.extend_from_slice(blocks.get(hash).expect("missing content chunk"));
    }
    out
}

fn manifest_hash(manifest: &Manifest) -> Hash {
    let mut digest = Sha256::new();
    digest.update(b"b2z-disposable-release-v1");
    for (name, chunks) in manifest {
        digest.update((name.len() as u32).to_le_bytes());
        digest.update(name.as_bytes());
        digest.update((chunks.len() as u32).to_le_bytes());
        for chunk in chunks {
            assert_eq!(chunk.len(), 32);
            digest.update(chunk);
        }
    }
    digest.finalize().to_vec()
}

fn public_site(release: &Release, previous: Option<&Release>, blocks: &BTreeMap<Hash, Vec<u8>>) -> Site {
    let mut rows = BTreeMap::new();
    for (name, chunks) in &release.manifest {
        rows.insert(name.clone(), route_body(chunks, blocks));
    }
    if let Some(previous) = previous {
        for (name, chunks) in &previous.manifest {
            if name.starts_with("/_b2z/") && !rows.contains_key(name) {
                rows.insert(name.clone(), route_body(chunks, blocks));
            }
        }
    }
    build_site(rows)
}

fn trim(releases: &mut Releases) {
    let keep: BTreeSet<_> = [&releases.current, &releases.previous].into_iter().flatten()
        .flat_map(|release| release.manifest.values().flatten().cloned()).collect();
    releases.blocks.retain(|hash, _| keep.contains(hash));
}

fn expose(site: Site) {
    ic_cdk::api::certified_data_set(site.tree.borrow().root_hash());
    SITE.with_borrow_mut(|slot| *slot = Some(site));
}

#[update]
fn publish_release(id: u64, entries: Vec<Representation>, expected: Hash) -> Hash {
    authorized();
    RELEASES.with_borrow_mut(|r| {
        let batch = r.batch.take().expect("no live batch");
        assert_eq!(batch.id, id, "stale batch");
        assert_eq!(batch.base, root(&r.current), "base release changed");
        assert!(entries.len() <= 128);
        let mut manifest = BTreeMap::new();
        for entry in entries {
            assert!(entry.name.starts_with('/') && !entry.name.contains("..") && !entry.name.contains(['?', '#']));
            assert!(!entry.chunks.is_empty() && entry.chunks.len() <= 32);
            assert!(manifest.insert(entry.name, entry.chunks).is_none(), "duplicate route");
        }
        assert!(manifest.contains_key("/index.html") && manifest.contains_key("/404.html"));
        let hash = manifest_hash(&manifest);
        assert_eq!(hash, expected, "unexpected release hash");
        r.blocks.extend(batch.blocks);
        let release = Release { root: hash.clone(), manifest };
        let site = public_site(&release, r.current.as_ref(), &r.blocks);
        r.previous = r.current.replace(release);
        trim(r);
        expose(site);
        hash
    })
}

#[update]
fn recover_release(base: Hash, previous: Hash) -> Hash {
    authorized();
    RELEASES.with_borrow_mut(|r| {
        assert_eq!(root(&r.current), Some(base), "base release changed");
        assert_eq!(root(&r.previous), Some(previous.clone()), "unexpected rollback target");
        assert!(r.batch.is_none(), "discard the current batch first");
        std::mem::swap(&mut r.current, &mut r.previous);
        let site = public_site(r.current.as_ref().unwrap(), r.previous.as_ref(), &r.blocks);
        expose(site);
        previous
    })
}

#[query]
fn retained_payload_bytes() -> u64 {
    RELEASES.with_borrow(|r| r.blocks.values().map(|bytes| bytes.len() as u64).sum())
}
