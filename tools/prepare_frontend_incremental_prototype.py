#!/usr/bin/env python3
"""Compile an isolated certification/router prototype, never a release artifact."""
import argparse
import json
from pathlib import Path
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "canisters/frontend"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("policy", type=Path)
    parser.add_argument("scratch_crate", type=Path)
    args = parser.parse_args()
    crate = args.scratch_crate.resolve()
    if not crate.is_relative_to(ROOT / ".work"):
        parser.error("use a new isolated crate under the checkout's .work directory")
    (crate / "src").mkdir(parents=True, exist_ok=True)
    for name in ("Cargo.toml", "Cargo.lock"):
        shutil.copyfile(FRONTEND / name, crate / name)
    cargo = crate / "Cargo.toml"
    cargo.write_text(cargo.read_text().replace("[profile.release]", 'sha2 = "=0.10.9"\nserde = "=1.0.228"\n\n[profile.release]'))
    lock = crate / "Cargo.lock"
    text = lock.read_text()
    a = text.index('name = "b2z-embedded-frontend"')
    b = text.index("\n[[package]]", a)
    lock.write_text(text[:a] + text[a:b].replace(' "include_dir",', ' "include_dir",\n "serde",\n "sha2",') + text[b:])
    policy = json.loads(args.policy.read_text())
    (crate / "policy.rs").write_text(
        "const SECURITY_HEADERS: &[(&str, &str)] = &[\n" +
        "".join(f"    ({json.dumps(k)}, {json.dumps(v)}),\n" for k, v in policy
                if k != "cross-origin-resource-policy") + "];\n"
    )
    base = (FRONTEND / "src/lib.rs").read_text()
    base = base[base.index("use ic_asset_certification"):]
    base = base.replace("use ic_cdk::{init, post_upgrade, query};", "use ic_cdk::query;")
    base = base.replace("use include_dir::{Dir, File, include_dir};\n", "").replace(
        'static ASSETS_DIR: Dir<\'_> = include_dir!("$CARGO_MANIFEST_DIR/public");\n', "")
    a = base.index("fn files(")
    b = base.index("fn headers(", a)
    base = base[:a] + base[b:]
    base = base.replace("file: &File<'_>", "path: &str, length: usize").replace(
        '    let path = file.path().to_str().expect("UTF-8 path");\n', "").replace(
        "file.contents().len()", "length")
    base = base.replace("fn build_site() -> Site", "fn build_site(mut directory: BTreeMap<String, Vec<u8>>) -> Site")
    a = base.index("    let mut directory")
    b = base.index("    let mut configs", a)
    base = base[:a] + base[b:]
    a = base.index("    for file in directory")
    b = base.index("        if path.ends_with", a)
    base = base[:a] + """    let not_found_len = directory.get("/404.html").expect("branded 404").len();
    let encoded = directory.keys().filter(|p| p.ends_with(".gz")).cloned().collect::<std::collections::BTreeSet<_>>();
    for (url, data) in std::mem::take(&mut directory) {
        let path = url.trim_start_matches('/');
        let length = data.len();
        assets.push(Asset::new(path.to_owned(), data));
""" + base[b:]
    base = base.replace("Asset::new(path, file.contents())", "Asset::new(path.to_owned(), Vec::new())")
    a = base.index("        let encodings = ASSETS_DIR")
    b = base.index("        configs.push", a)
    base = base[:a] + """        let encodings = if encoded.contains(&format!("{url}.gz")) {
            vec![AssetEncoding::Gzip.default_config()]
        } else { vec![] };
""" + base[b:]
    base = base.replace('        let url = format!("/{path}");\n', "")
    base = base.replace("head(&url, file, false)", "head(&url, path, length, false)").replace(
        'head("/", file, false)', 'head("/", path, length, false)')
    a = base.index("    let missing = head(")
    b = base.index("    for asset in heads", a)
    base = base[:a] + '    let missing = head("/", "404.html", not_found_len, true);\n' + base[b:]
    a = base.index("fn initialize(")
    b = base.index("fn error(", a)
    base = base[:a] + base[b:]
    fixture = ROOT / "tools/fixtures/frontend_incremental_prototype.rs"
    (crate / "src/lib.rs").write_text(base + '\n' + fixture.read_text())
    subprocess.run(["cargo", "build", "--offline", "--locked", "--release",
                    "--target", "wasm32-unknown-unknown"], cwd=crate, check=True)


if __name__ == "__main__":
    main()
