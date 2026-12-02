#!/usr/bin/env python3
"""Prepare exact stock publication inputs from verified legacy and reviewed app bytes."""
import argparse
import hashlib
import json
from pathlib import Path

from build_embedded_frontend import reproducible_gzip

ROOT = Path(__file__).resolve().parents[1]
REVIEWED = ROOT / "config/frontend/rules20-combined-review-assets.json"
APP_PATHS = {"/app.mjs", "/index.html", "/style.css", "/configuration-rules20.bin", "/backend.did"}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("legacy", type=Path, help="exact image input directory with verified inventory.json")
    parser.add_argument("observer", type=Path, help="build_observer_playability.mjs output at the reviewed source")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    reviewed = json.loads(REVIEWED.read_text())
    inventory = json.loads((args.legacy / "inventory.json").read_text())
    args.output.mkdir(parents=True)
    for asset in inventory:
        path = asset["path"]
        replacement = None
        if path in APP_PATHS:
            name = path.removeprefix("/")
            replacement = (args.observer / name).read_bytes()
            if sha(replacement) != reviewed[name]:
                raise ValueError("Reviewed observer digest mismatch: " + path)
        for variant in asset["variants"]:
            name = variant["embedded_path"]
            previous = args.legacy / name
            original = previous.read_bytes()
            if sha(original) != variant["sha256"] or len(original) != variant["bytes"]:
                raise ValueError("Frozen legacy digest mismatch: " + name)
            body = original
            if replacement is not None:
                if variant["encoding"] == "identity":
                    body = replacement
                elif variant["encoding"] == "gzip":
                    body = reproducible_gzip(replacement)
                else:
                    raise ValueError("Unsupported reviewed application encoding")
            target = args.output / name
            target.parent.mkdir(parents=True, exist_ok=True)
            if body == original:
                target.hardlink_to(previous.resolve())
            else:
                target.write_bytes(body)
                variant.update(sha256=sha(body), bytes=len(body))
    (args.output / "inventory.json").write_text(json.dumps(inventory, indent=2) + "\n")


if __name__ == "__main__":
    main()
