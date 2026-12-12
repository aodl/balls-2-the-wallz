#!/usr/bin/env python3
"""Prepare exact stock publication inputs from verified legacy and reviewed app bytes."""
import argparse
import hashlib
import json
from pathlib import Path

from build_embedded_frontend import reproducible_gzip

from verify_rules18_mainline import reviewed_assets


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("legacy", type=Path, help="exact image input directory with verified inventory.json")
    parser.add_argument("observer", type=Path, help="build_observer_playability.mjs output at the reviewed source")
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    reviewed = reviewed_assets()
    inventory = json.loads((args.legacy / "inventory.json").read_text())
    paths = {row["path"] for row in inventory}
    additions = {"/" + name for name in reviewed} - paths
    if len(paths) != len(inventory) or additions - {"/configuration-rules21.bin"}:
        raise ValueError("Unexpected legacy asset inventory")
    args.output.mkdir(parents=True)
    for asset in inventory:
        path = asset["path"]
        replacement = None
        if path.removeprefix("/") in reviewed:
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
    for path in additions:
        name = path.removeprefix("/")
        body = (args.observer / name).read_bytes()
        if sha(body) != reviewed[name]:
            raise ValueError("Reviewed configuration digest mismatch: " + path)
        (args.output / name).write_bytes(body)
        inventory.append({"path": path, "variants": [{"encoding": "identity", "embedded_path": name,
                                                      "sha256": sha(body), "bytes": len(body)}]})
    inventory.sort(key=lambda row: row["path"])
    (args.output / "inventory.json").write_text(json.dumps(inventory, indent=2) + "\n")


if __name__ == "__main__":
    main()
