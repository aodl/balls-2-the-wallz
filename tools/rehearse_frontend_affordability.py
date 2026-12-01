#!/usr/bin/env python3
"""Run the peak frontend cycle regression against an owned loopback PocketIC."""
import argparse
import subprocess
from pathlib import Path

from verify_s09_local import ROOT, sha256, start_pocketic, stop_pocketic

POCKET_IC_SHA256 = "b44e1eccd66e02328146b3e209e3403e3a3428a25d25555aca2f67500e5ae9db"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pocket-ic", required=True, type=Path)
    parser.add_argument("--bundle", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--profile", action="append", choices=("raw", "gzip", "gzip-raw-recovery"))
    parser.add_argument("--floating-shout", action="store_true", help="ordinary raw upgrades from a clean Compact Actions frontend")
    args = parser.parse_args()
    if args.floating_shout and args.profile not in (None, ["raw"]):
        parser.error("Floating Shout qualifies only the frozen raw pair")
    binary = args.pocket_ic.resolve()
    if sha256(binary) != POCKET_IC_SHA256:
        parser.error("the local PocketIC 16.1.0 server differs from the pinned Linux release")
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=False)
    server = start_pocketic(binary, output, hard_ttl_seconds=1200, idle_ttl_seconds=180)
    try:
        subprocess.run(
            ["node", "tools/rehearse_frontend_affordability.mjs", server[3],
             str(args.bundle.resolve()), str(output / "rehearsal.json"), *(["--floating-shout", "raw"] if args.floating_shout else args.profile or [])],
            cwd=ROOT, check=True, timeout=1150,
        )
    finally:
        stop_pocketic(*server[:3])


if __name__ == "__main__":
    main()
