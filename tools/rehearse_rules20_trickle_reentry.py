#!/usr/bin/env python3
"""Run the exact backend re-entry test twice on a disposable PocketIC."""
import argparse
import json
from pathlib import Path

from profile_rules18_cost import checked_artifacts, harness
from verify_s09_local import execute, sha256, start_pocketic, stop_pocketic

INPUTS = {
    'backend': ('B2Z_RULES20_CANDIDATE_WASM', 'e81268c53bb0937e4e3adc99f36b34da10cd5762419e2e61f48fb8595359ce1d'),
    'profile': ('B2Z_COST_PROFILE_WASM', 'c192dec15c8d5cc77f469c82d350d39851a91f1dd58ca394bde76fbd6c0cb859'),
    'compact': ('B2Z_COST_COMPACT_WASM', 'b258ec234b9abd7db9e7b170c14e432b4d1ef2d9b2545632bddb58668a6095de'),
    'setup_probe': ('B2Z_RULES20_PROTECTION_PROBE_WASM', 'dd372df493c59db3f8702b4a2644b5489f58b93cac16d912c6856584b2c1545f'),
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in (*INPUTS, 'world', 'output'):
        parser.add_argument('--'+name.replace('_', '-'), type=Path, required=True)
    parser.add_argument('--artifacts', type=Path, default=Path.home()/'dtr-s09-artifacts')
    args = parser.parse_args()
    env = {**checked_artifacts(args.artifacts), 'DFX_IDENTITY': 'codex_local',
           'B2Z_PROFILE_FIXED_TIME_NS': '1795543283000000000', 'B2Z_PROFILE_FIDUCIARY': '0',
           'B2Z_COST_WORLD': str(args.world.resolve())}
    for name, (variable, checksum) in INPUTS.items():
        path = getattr(args, name).resolve()
        if sha256(path) != checksum:
            parser.error(f'{name} differs from the rehearsal artifact')
        env[variable] = str(path)
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=False)
    binary = harness(output, env)
    report = {'scope': 'Disposable 13-node Application with valueless official Ledger and Index',
              'world_sha256': sha256(args.world), 'runs': []}
    for phase in (0, 28_000):
        out = output/str(phase)
        server = start_pocketic(env['POCKET_IC_BIN'], out, hard_ttl_seconds=1800, idle_ttl_seconds=120)
        try:
            result = execute('reserve-reentry', [binary, '--ignored', '--exact',
                             'rules18_cost::rules20_exact_reserve_reentry', '--nocapture'],
                             out, 1700, {**env, 'POCKET_IC_SERVER_URL': server[3],
                                         'S14_DEPLOYMENT_OUTPUT': str(out), 'B2Z_REENTRY_PHASE_MS': str(phase)})
            if result['status'] != 'PASS' or not (out/'reentry.json').exists():
                raise RuntimeError(f're-entry test failed; see {out / result["log"]}')
            report['runs'].append({**json.loads((out/'reentry.json').read_text()), 'phase_ms': phase})
        finally:
            stop_pocketic(*server[:3])
    (output/'results.json').write_text(json.dumps(report, indent=2)+'\n')


if __name__ == '__main__':
    main()
