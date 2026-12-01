#!/usr/bin/env python3
"""Materialize exactly the two frozen HTTP inventories in a local fixture."""
import argparse
import hashlib
import json
from pathlib import Path

from build_embedded_frontend import reproducible_gzip


def assets(directory, sources, inventory, approved):
    directory.mkdir()
    for row in inventory:
        for item in row["variants"]:
            output = directory / item["embedded_path"]
            if not output.resolve().is_relative_to(directory.resolve()):
                raise ValueError("invalid inventory path")
            path = row["path"].lstrip("/")
            candidates = (source / path for source in sources)
            expected = item["sha256"]
            for file in candidates:
                if not file.is_file():
                    continue
                body = file.read_bytes()
                if path == "index.html" and b"/developer-speed.mjs" not in body:
                    developer = b'<script type="module" src="/developer-speed.mjs"></script>'
                    body = body.replace(b"</body>", developer + b"</body>")
                delivered = reproducible_gzip(body) if item["encoding"] == "gzip" else body
                if hashlib.sha256(delivered).hexdigest() != expected or len(delivered) != item["bytes"]:
                    continue
                output.parent.mkdir(parents=True, exist_ok=True)
                if expected in approved:
                    output.hardlink_to(approved[expected])
                else:
                    output.write_bytes(delivered)
                approved[expected] = output
                break
            else:
                raise ValueError(f"frozen representation unavailable for {path} ({item['encoding']})")
    (directory / "inventory.json").write_text(json.dumps(inventory) + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bundle", required=True, type=Path)
    parser.add_argument("--recovery-source", required=True, type=Path)
    parser.add_argument("--candidate-source", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=False)
    verified = {}
    for name, inventory, sources in (
        ("base", "recovery-embedded-inventory.json", (args.recovery_source, args.candidate_source)),
        ("candidate", "embedded-inventory.json", (args.candidate_source, args.recovery_source)),
    ):
        assets(args.output / name, sources, json.loads((args.bundle / inventory).read_text()), verified)
    headers = json.loads((args.candidate_source / ".ic-assets.json5").read_text())[0]["headers"]
    headers.update({
        "strict-transport-security": "max-age=31536000; includeSubDomains",
        "x-frame-options": "DENY", "x-xss-protection": "1; mode=block",
        "cross-origin-resource-policy": "same-origin",
    })
    (args.output / "policy.json").write_text(json.dumps(sorted((k.lower(), v) for k, v in headers.items())) + "\n")


if __name__ == "__main__":
    main()
