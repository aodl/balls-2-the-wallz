#!/usr/bin/env python3
"""Read-only consolidated quote for the frozen Floating Shout installation."""
import argparse
from datetime import datetime, timezone
from decimal import Decimal
import json
from pathlib import Path

from frontend_clean_upgrade_gate import BACKEND_PIN, evaluate, require
from frontend_deployment_budget import TRICKLE_REENTRY, divide_up


def funding_targets(frontend_peak, window, awake_rate, protected_rate, frontend_rate,
                    before_frontend, before_backend, after_backend, callback_target=None):
    # Credit the already-tested wake budget only once. Only the active
    # operating floor must survive the entire subsequent acceptance window.
    frontend = frontend_peak + frontend_rate * (before_frontend + before_backend + after_backend)
    delay_rate = protected_rate if callback_target is not None else awake_rate
    backend_before_credit = delay_rate * (before_frontend + before_backend)
    active = TRICKLE_REENTRY + awake_rate * (after_backend + window)
    backend = backend_before_credit + max(active, callback_target or 0)
    return frontend, backend


def tested_entry(path, protected_rate):
    runs = json.loads(path.read_text())['runs']
    require(len(runs) >= 2, 'independent re-entry trials are required')
    targets, calibrated = [], []
    for run in runs:
        rows = run['observations']
        require(run['backend_sha256'] == BACKEND_PIN and run['automatic_trickle']
                and run['published_segments'] >= 2 and run['source_binding_checked']
                and run['source_calls'] > 0 and len(rows) >= 2
                and all(row['open_second'] is None for row in rows[:-1])
                and rows[-1]['open_second'] is not None, 'invalid exact backend re-entry evidence')
        closed, opened = rows[-2:]
        require(not closed['ending_source_in_flight'] and closed['seconds'] > 0
                and 0 < opened['open_second'] <= opened['seconds'], 'ambiguous re-entry timing or settled debit')
        target = int(opened['starting_settled_liquid_cycles'])
        require(target > int(closed['starting_settled_liquid_cycles']), 'invalid boundary order')
        disposable_rate = int(closed['net_balance_movement_cycles']) // closed['seconds']
        require(disposable_rate >= 0, 'invalid protected-work debit')
        # The measured target already covers the fixture's own wake burn.
        # Price only the live-minus-disposable difference until its callback.
        targets.append(target)
        calibrated.append(target + max(0, protected_rate-disposable_rate) * opened['open_second'])
    return max(targets), max(calibrated)


def quote(args):
    read = lambda name: json.loads((args.audit/name).read_text())
    now = datetime.now(timezone.utc)
    live, tariff = read('settled.json'), read('rate.json')
    def age(stamp):
        return (now-datetime.fromisoformat(stamp)).total_seconds()
    require(0 <= age(live['observed_at']) <= 45 and 0 <= age(tariff['observed_at']) <= 45,
            'refresh the settled balance and certified CMC rate')
    gate = evaluate('pre-upgrade', json.loads(args.frontend_rehearsal.read_text()),
                    args.audit, args.bundle, args.window_seconds, args.active_rate)
    pace = live['signed_status']['run']['pace']
    require((pace['mode'], pace['supported_milli'], pace['admission_open'])
            in (('ReserveProtection', 0, False), ('Trickle', 10, True)), 'reconcile actual driver state')
    require(live['signed_status']['source']['binding_checked'] and not live['signed_status']['source']['last_error'],
            'source must be healthy')
    allowed = {'backend liquid balance below bounded Trickle requirement',
               'frontend balance below calibrated peak'}
    if pace['mode'] == 'ReserveProtection':
        allowed.add('the unchanged Rules20 backend must have healthy capped Trickle and source admission')
    require(set(gate['blockers']) <= allowed, 'resolve operational blockers before quoting funding')
    speed = read('dev_simulation_speed.json')['Ok']
    require(speed['mode'] == 'Adaptive' and speed['remaining_seconds'] == 0,
            'Adaptive configuration is required')
    require(live['signed_status']['run']['running'] and not live['signed_status']['run']['last_error']
            and not live['signed_status']['run']['world_transition'], 'driver is unavailable')
    require(all(getattr(args, name) > 0 for name in ('active_rate', 'protected_rate', 'frontend_rate',
                 'before_frontend', 'before_backend', 'after_backend')), 'delays and rates must be positive')
    tested, callback = (tested_entry(args.backend_rehearsal, args.protected_rate)
                        if pace['mode'] == 'ReserveProtection' else (None, None))
    quote_age = int(age(live['observed_at']))+1
    front_target, back_target = funding_targets(
        gate['required'], args.window_seconds, args.active_rate, args.protected_rate, args.frontend_rate,
        args.before_frontend+quote_age, args.before_backend, args.after_backend, callback)
    conversion = int(tariff['cycles_per_icp'])
    fee = int(tariff['ledger_fee_e8s'])
    require(conversion > 0 and fee > 0, 'invalid certified conversion or Ledger fee')
    wallet = int(Decimal((args.audit/'wallet.txt').read_text().split()[0])*10**8)
    rows = {}
    for role, target, balance in [('frontend', front_target, gate['frontend_balance']),
                                   ('backend', back_target, gate['backend_liquid'])]:
        shortfall = max(0, target-balance)
        mint = divide_up(shortfall*10**8, conversion)
        rows[role] = dict(observed_cycles=balance, target_cycles=target, shortfall_cycles=shortfall,
                          mint_e8s=mint, ledger_fee_e8s=fee if mint else 0)
    debit = sum(r['mint_e8s']+r['ledger_fee_e8s'] for r in rows.values())
    return dict(observed_at=live['observed_at'], quote_age_seconds=quote_age, wallet_e8s=wallet,
                driver_mode=pace['mode'], tested_settled_callback_target_cycles=tested,
                calibrated_settled_callback_target_cycles=callback,
                frontend_peak_gate_cycles=gate['required'], cycles_per_icp=conversion,
                market_timestamp=tariff['market_timestamp'], rows=rows, total_wallet_debit_e8s=debit,
                timing=dict(window_seconds=args.window_seconds, before_frontend=args.before_frontend,
                            before_backend=args.before_backend, after_backend=args.after_backend),
                rates=dict(frontend=args.frontend_rate, protected=args.protected_rate, active=args.active_rate),
                wallet_sufficient=debit<=wallet, mutation_authorized=False)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('audit', 'bundle', 'frontend-rehearsal', 'backend-rehearsal'):
        parser.add_argument('--'+name, type=Path, required=True)
    for name in ('window-seconds', 'active-rate', 'protected-rate', 'frontend-rate',
                 'before-frontend', 'before-backend', 'after-backend'):
        parser.add_argument('--'+name, type=int, required=True)
    try:
        result = quote(parser.parse_args())
    except (ValueError, KeyError, OSError, TypeError) as error:
        parser.error(str(error))
    print(json.dumps(result, indent=2))


if __name__=='__main__':
    main()
