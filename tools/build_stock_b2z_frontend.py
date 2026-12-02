#!/usr/bin/env python3
"""Build the B2Z public stock host from a verified upstream source archive."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tarfile

SOURCE = "beca5e90fb23eb2de017a82c86c669776027606b"
SOURCE_SHA = "201eba31a3474be299157a42964dec973dc9e31d2b0dd392bd7df3be34e0dc0d"
RUST = "1.96.0"
CRATES = ("canister", "canister-core", "wire-types", "state-hash")
TOOLS = Path(__file__).resolve().parent
PATCH = TOOLS / "patches/dfinity-certified-assets-b2z.patch"
LOCK = TOOLS / "patches/dfinity-certified-assets-b2z.Cargo.lock"


def sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def run(*cmd, **kwargs):
    subprocess.run(cmd, check=True, **kwargs)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--seed", type=Path)
    parser.add_argument("--seed-sha256")
    parser.add_argument("--offline", action="store_true")
    args = parser.parse_args()
    if bool(args.seed) != bool(args.seed_sha256):
        parser.error("--seed and --seed-sha256 must be supplied together")
    if sha(args.archive) != SOURCE_SHA:
        raise ValueError("Pinned source archive digest differs")
    if args.seed and sha(args.seed) != args.seed_sha256:
        raise ValueError("Seed digest differs")
    output = args.output.resolve()
    source = output / "source"
    source.mkdir(parents=True)
    prefix = f"certified-assets-{SOURCE}"
    with tarfile.open(args.archive, "r:gz") as archive:
        for member in archive:
            relative = Path(member.name).relative_to(prefix)
            if relative == Path("Cargo.toml") or relative.parts[:2] in [
                ("crates", crate) for crate in CRATES
            ]:
                if member.isfile():
                    destination = source / relative
                    destination.parent.mkdir(parents=True, exist_ok=True)
                    with destination.open("wb") as stream:
                        shutil.copyfileobj(archive.extractfile(member), stream)
    run("patch", "--batch", "--forward", "-p1", "--input", str(PATCH), cwd=source)
    workspace = source / "Cargo.toml"
    contents = workspace.read_text()
    assert 'members = ["crates/*"]' in contents
    members = ", ".join(f'"crates/{crate}"' for crate in CRATES)
    workspace.write_text(contents.replace('members = ["crates/*"]', f"members = [{members}]"))
    for crate in CRATES:
        manifest = source / "crates" / crate / "Cargo.toml"
        # Only the vendored production crate graph is linked into either Wasm.
        # Upstream native integration tests need unvendored Git repositories.
        contents, _, dev = manifest.read_text().partition("[dev-dependencies]")
        if dev:
            assert not any(line.startswith("[") for line in dev.splitlines())
        manifest.write_text(contents.rstrip() + "\n")
    shutil.copyfile(LOCK, source / "Cargo.lock")
    env = {
        **os.environ,
        "CARGO_INCREMENTAL": "0",
        "CARGO_TARGET_DIR": str(output / "target"),
        "RUSTFLAGS": f"--remap-path-prefix={source}=/src/stock "
        f"--remap-path-prefix={os.environ.get('CARGO_HOME', Path.home() / '.cargo')}=/cargo",
        "SOURCE_DATE_EPOCH": "0",
    }
    command = [
        "cargo", "+" + RUST, "rustc", "--locked", "--target", "wasm32-unknown-unknown",
        "--profile", "canister-release", "-p", "canister", "--lib", "--crate-type", "cdylib",
    ]
    if args.offline:
        command.append("--offline")
    compiled = output / "target/wasm32-unknown-unknown/canister-release/canister.wasm"
    run(*command, cwd=source, env=env)
    serving = output / "serving.wasm"
    shutil.copyfile(compiled, serving)
    artifacts = {serving.name: sha(serving)}
    if args.seed:
        env["B2Z_STOCK_STABLE_SEED"] = str(args.seed.resolve())
        run(*command, "--features", "b2z-seed", cwd=source, env=env)
        bootstrap = output / "bootstrap.wasm"
        shutil.copyfile(compiled, bootstrap)
        artifacts[bootstrap.name] = sha(bootstrap)
    manifest = {
        "upstream": SOURCE,
        "archive_sha256": SOURCE_SHA,
        "patch_sha256": sha(PATCH),
        "lock_sha256": sha(LOCK),
        "compiler": subprocess.check_output(["rustc", "+" + RUST, "-Vv"], text=True).strip(),
        "seed_sha256": args.seed_sha256,
        "artifacts": artifacts,
    }
    (output / "build.json").write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    main()
