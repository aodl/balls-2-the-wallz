#!/usr/bin/env python3
"""Run one hosting or storage scenario inside an owned pinned PocketIC server."""
import argparse
from pathlib import Path
import shutil
import subprocess

from rehearse_frontend_affordability import POCKET_IC_SHA256
from verify_s09_local import ROOT, sha256, start_pocketic, stop_pocketic

STORAGE = "rehearse_frontend_storage.mjs"
GATEWAY = "rehearse_frontend_reinstall_gateway.mjs"
SCENARIOS = {
    "lifecycle": (STORAGE, ()),
    "reinstall-boundary": (STORAGE, ("boundary",)),
    "reinstall-certified": (STORAGE, ("certified",)),
    "reinstall-gateway": (GATEWAY, ()),
    "reinstall-browser": (GATEWAY, ("browser-only",)),
    "legacy": ("rehearse_legacy_frontend_assets.mjs", ()),
    "official": ("rehearse_official_frontend_assets.mjs", ()),
    "official-migration": ("rehearse_official_frontend_assets.mjs", ("same-id",)),
    "official-architecture": ("rehearse_official_frontend_assets.mjs", ("architecture",)),
    "incremental": ("rehearse_incremental_frontend.mjs", ("full-only",)),
    "incremental-subset": ("rehearse_incremental_frontend.mjs", ("subset",)),
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("scenario", choices=SCENARIOS)
    parser.add_argument("--pocket-ic", type=Path, required=True)
    parser.add_argument("--bundle", type=Path, required=True)
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--payload", type=Path)
    parser.add_argument("--browser-python", type=Path)
    args = parser.parse_args()
    if sha256(args.pocket_ic) != POCKET_IC_SHA256:
        parser.error("requires the pinned Linux PocketIC 16.1.0")
    script, flags = SCENARIOS[args.scenario]
    work = args.work.resolve()
    if not work.is_relative_to(ROOT / ".work"):
        parser.error("use an isolated study directory under .work")
    output = work / args.scenario
    output.mkdir(exist_ok=False)
    inputs = []
    if script == STORAGE:
        for source, target in (("legacy", "legacy"), ("zero", "zero")):
            subprocess.run(["wat2wasm", str(ROOT / f"tools/fixtures/frontend_{source}_stable_lifecycle.wat"),
                            "-o", str(work / f"{target}.wasm")], check=True)
        if args.scenario == "reinstall-certified":
            subprocess.run(["wat2wasm", str(ROOT / "tools/fixtures/frontend_trap_reinstall.wat"),
                            "-o", str(work / "trap.wasm")], check=True)
    elif script == GATEWAY:
        for label, prefix in (("base", "recovery-"), ("candidate", "")):
            release = output / f"{label}-release"
            release.mkdir()
            for name in ("module.json", "embedded-inventory.json"):
                shutil.copyfile(args.bundle / f"{prefix}{name}", release / name)
        work = output
        if args.scenario == "reinstall-browser" and not args.browser_python:
            parser.error("reinstall-browser requires --browser-python")
        if args.browser_python:
            # Invoking the venv's symlink keeps its pyvenv.cfg on the import path.
            inputs.append(str(args.browser_python.absolute()))
    else:
        if not args.payload:
            parser.error("provide the scenario's pinned Wasm or disposable prototype with --payload")
        inputs.append(str(args.payload.resolve()))
    server = start_pocketic(args.pocket_ic.resolve(), output, hard_ttl_seconds=1800, idle_ttl_seconds=180)
    try:
        subprocess.run(["node", f"tools/{script}", server[3], str(args.bundle.resolve()), str(work),
                        str(output / "result.json"), *inputs, *flags], cwd=ROOT, check=True, timeout=1740)
    finally:
        stop_pocketic(*server[:3])


if __name__ == "__main__":
    main()
