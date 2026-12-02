#!/usr/bin/env python3
"""Offline resource gate for the qualified Floating Shout raw upgrade and recovery."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path

from frontend_deployment_budget import BACKEND_PIN, BILLION, FRONTEND_ALLOWANCE, TRICKLE_REENTRY, divide_up, management_int
from frontend_reinstall_gate import BACKEND_ID, FRONTEND_ID, check_inventory, require_settled, require_backend_identity, require_candidate_admission

ROOT = Path(__file__).resolve().parents[1]
RELEASE = json.loads((ROOT / 'config/frontend/floating-shout-upgrade.json').read_text())
CALIBRATION = ROOT / 'evidence/B2Z/development-programme/frontend-deployment-economics-2026-12-01.json'


def require(condition, message):
    if not condition:
        raise ValueError(message)


def peak(row, role, staged):
    leg = row[role]
    install = leg['successful_install']
    staged_freezing = int(row[role + '_stage']['status']['estimated_freezing'])
    withdrawal = int(install['before']) - int(install['after_first_round'])
    call = max(int(leg['minimum_install_call_balance']), staged_freezing + withdrawal)
    staging = int(row[role + '_stage']['debit'])
    return call if staged else staging + call


def requirement(row, role, staged, freezing, idle, seconds, drift):
    prior = row['original'] if role == 'candidate' else row['candidate']['final']
    modeled = row[role + '_stage']['status'] if staged else prior
    allocation = max(0, freezing - int(modeled['estimated_freezing']))
    staged_spend = int(row[role + '_stage']['debit']) if staged else 0
    single = peak(row, role, staged) + drift
    combined = single
    if role == 'candidate':
        combined = max(single, int(row[role]['net']) - staged_spend + peak(row, 'recovery', False) + 2 * drift)
    elapsed = divide_up(idle * seconds, 86400)
    precise = max(combined + allocation, freezing + FRONTEND_ALLOWANCE - staged_spend) + elapsed
    return dict(required=divide_up(precise, BILLION)*BILLION, precise=precise, elapsed=elapsed,
                allocation_margin=allocation, drift_per_leg=drift, measured_leg_peak=peak(row, role, staged))


def verify_rehearsal(evidence):
    pins = {name: RELEASE[name] for name in ('candidate', 'recovery')}
    require(evidence['pins'] == pins and evidence['disposable_stable_bytes'] == 0, 'unexpected pair or baseline')
    row = evidence['profiles']['raw']
    subnets = list(row['topology']['subnet_configs'].values())
    require(len(subnets) == 1 and subnets[0]['subnet_kind'] == 'Application'
            and subnets[0]['cost_schedule'] == 'Normal' and subnets[0]['instruction_config'] == 'Production',
            'rehearsal tariff or instruction limits differ')
    pair = row['pair_boundary']
    for state, pin in ((row['original'], pins['recovery']), (row['candidate']['final'], pins['candidate']),
                       (row['recovery']['final'], pins['recovery']), (pair['final'], pins['recovery'])):
        require(state['module_sha256'] == pin and state['settings'] == row['original']['settings'],
                'unexpected measured module or settings')
        require(all(int(state['memory_metrics'][k]) == 0 for k in
                    ('stable_memory_size', 'snapshots_size', 'wasm_chunk_store_size')), 'rehearsal left storage')
    for role in pins:
        leg = row[role]
        bound = int(leg['minimum_install_call_balance'])
        rejected = leg['one_cycle_below']
        require(int(rejected['before']) == bound-1 and 'at least 1 additional cycles' in rejected['error']['reject_message']
                and leg['successful_install']['error'] is None and int(leg['successful_install']['before']) == bound
                and pair[role]['error'] is None, 'missing exact admission boundary or completed pair')
    require(int(pair['starting_balance']) == int(row['pair_minimum_start']) ==
            max(int(row['candidate']['minimum_start']), int(row['candidate']['net']) + int(row['recovery']['minimum_start'])),
            'unconfirmed pair minimum')
    return row


def check_management(audit, ident, pin):
    fields = dict(line.split(': ', 1) for line in (audit/(ident+'.status')).read_text().splitlines() if ': ' in line)
    controller = 'amzih-bssz4-twanl-zf6nr-bqsnn-d7rlt-eerbc-oe7vv-uggn5-3naqo-3ae'
    require((audit/'principal').read_text().strip() == controller and set(fields['Controllers'].split()) ==
            {controller, 'zkkkd-i34qc-367ln-e2u7o-ezznu-dkfqh-gtfvz-cviph-6qa4v-evtfs-wqe'},
            'controller authority or management list changed')
    expected = {'Status': 'Running', 'Module hash': '0x'+pin, 'Memory allocation': '0 Bytes',
                'Compute allocation': '0 %', 'Freezing threshold': '2_592_000 Seconds',
                'Reserved cycles limit': '5_000_000_000_000 Cycles', 'Wasm memory limit': '3_221_225_472 Bytes',
                'Wasm memory threshold': '0 Bytes', 'Log visibility': 'public'}
    require(all(fields[k] == value for k, value in expected.items()), 'management settings or module changed')


def evaluate(phase, evidence, audit, bundle, seconds, rate):
    read = lambda name: json.loads((audit / name).read_text())
    live, tariff = read('settled.json'), read('rate.json')
    role = 'recovery' if phase.endswith('recovery') else 'candidate'
    require(seconds > 0 and (role == 'recovery' or rate > 0), 'use a measured positive window and candidate backend rate')
    for at in ((audit/'observed.utc').read_text().strip(), tariff['observed_at']):
        age = (datetime.now(timezone.utc) - datetime.fromisoformat(at)).total_seconds()
        require(0 <= age <= seconds, 'refresh the authenticated storage and tariff audit')
    row = verify_rehearsal(evidence)
    staged = phase.startswith('staged')
    payloads = {'candidate': bundle/RELEASE['candidate_file'], 'recovery': bundle/'recovery-frontend.wasm'}
    for name, path in payloads.items():
        with path.open('rb') as f:
            require(hashlib.file_digest(f, 'sha256').hexdigest() == RELEASE[name], 'frozen payload mismatch')
    front = read(FRONTEND_ID + '.storage.json')
    back = read(BACKEND_ID + '.storage.json')
    require_settled(live, front, seconds)
    require_backend_identity(live)
    require(tariff['verified'] and {s['canister'] for s in tariff['subnets']} == {FRONTEND_ID, BACKEND_ID}
            and all(s['certified_node_keys'] == 13 for s in tariff['subnets']), '13-node cost model required')
    installed = RELEASE['candidate' if role == 'recovery' else 'recovery']
    for key, ident, pin, status in [('frontend', FRONTEND_ID, installed, front), ('backend', BACKEND_ID, BACKEND_PIN, back)]:
        check_management(audit, ident, pin)
        current = live[key]
        require(current['id'] == ident and current['module_certificate_verified'] and
                current['module_sha256'] == bytes(status['module_hash'][0]).hex() == pin, 'module disagreement')
        require(not read(ident + '.snapshots.json'), 'nonempty snapshot list')
        check_inventory(status, read(ident + '.chunks.json'), payloads[role] if staged and key == 'frontend' else None)
    require(management_int(front['memory_metrics']['stable_memory_size']) == 0, 'unexpected stable allocation')
    threshold = int(live['frontend']['settings']['freezing_threshold'])
    require(threshold == int(row['original']['settings']['freezing_threshold']), 'freezing policy mismatch')
    idle = management_int(front['idle_cycles_burned_per_day'])
    freezing = divide_up(idle*threshold, 86400)
    calibration = json.loads(CALIBRATION.read_text())['balances']
    result = requirement(row, role, staged, freezing, idle, seconds, int(calibration['observed_raw_model_gap_cycles']))
    balance = min(management_int(front['cycles']), int(live['frontend']['cycles']))
    result.update(phase=phase, observed_at=live['observed_at'], frontend_balance=balance, freezing=freezing,
                  frontend_deficit=max(0, result['required'] - balance))
    blockers = []
    if role == 'candidate':
        require(abs(management_int(back['cycles']) - int(live['backend']['cycles'])) <= BILLION, 'reconcile backend balances')
        liquid = int(live['health']['liquid_cycles'])
        required = TRICKLE_REENTRY + seconds*rate
        result.update(backend_liquid=liquid, backend_required=required, backend_window=seconds*rate,
                      backend_deficit=max(0, required-liquid))
        if liquid < required:
            blockers.append('backend liquid balance below bounded Trickle requirement')
        try:
            require_candidate_admission(live)
        except ValueError as error:
            blockers.append(str(error))
        speed = read('dev_simulation_speed.json')['Ok']
        # The developer query computes an eligible tier against its own
        # balance. The signed lab_status above reflects the driver's state.
        if speed['mode'] != 'Adaptive' or speed['remaining_seconds'] != 0:
            blockers.append('Adaptive configuration required without a Full Speed window')
        source = live['signed_status']['source']
        work, treasury = read('controller_work.json')['Ok'], read('controller_funding.json')['Ok']
        if (source['pending_records'] or work['pending_inputs'] or work['phase'] or work['ready_manifest'] or
                treasury['halted'] or treasury['paused'] or treasury['last_error'] or treasury['phase'] != {'Idle': None}):
            blockers.append('source, controller journal or treasury needs reconciliation')
    if balance < result['required']:
        blockers.append('frontend balance below calibrated peak')
    return dict(result, blockers=blockers, passed=not blockers, mutation_authorized=False)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('phase', choices=['pre-upgrade', 'staged-upgrade', 'pre-recovery', 'staged-recovery'])
    for name in ('rehearsal', 'audit', 'bundle'):
        p.add_argument('--'+name, type=Path, required=True)
    p.add_argument('--window-seconds', type=int, required=True)
    p.add_argument('--backend-cycles-per-second', type=int, default=0, help='required for candidate installation')
    args = p.parse_args()
    try:
        result = evaluate(args.phase, json.loads(args.rehearsal.read_text()), args.audit, args.bundle,
                          args.window_seconds, args.backend_cycles_per_second)
    except (ValueError, TypeError, OSError, IndexError, KeyError) as error:
        p.error(str(error))
    print(json.dumps(result, indent=2))
    return int(not result['passed'])


if __name__ == '__main__':
    raise SystemExit(main())
