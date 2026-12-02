import unittest
from copy import deepcopy
import json
import hashlib
from datetime import datetime, timezone
from tempfile import TemporaryDirectory
from unittest.mock import patch
from pathlib import Path

import frontend_clean_upgrade_gate as gate

REHEARSAL = gate.CALIBRATION.with_name('floating-shout-clean-upgrade-peak-2026-12-01.json')


class CleanUpgrade(unittest.TestCase):
    def setUp(self):
        self.evidence = json.loads(REHEARSAL.read_text())
        self.row = gate.verify_rehearsal(self.evidence)

    def test_measured_pair_dominates_single_install(self):
        self.assertEqual(gate.peak(self.row, 'candidate', False), 676_578_260_860)
        target = gate.requirement(self.row, 'candidate', False, 145_656_642_060, 4_855_221_402, 1560, 43_592_672)
        self.assertEqual(target['required'], 863_000_000_000)
        self.assertEqual(target['precise'], 862_264_460_819 + 2_625_810 + 2*43_592_672 + target['elapsed'])

    def test_staging_only_credits_the_uploaded_leg(self):
        staged = gate.requirement(self.row, 'candidate', True, 205_929_406_860, 6_864_313_562, 1500, 43_592_672)
        self.assertEqual(staged['required'], 692_000_000_000)
        self.assertGreaterEqual(staged['precise'], 862_264_460_819-170_637_132_000+2*43_592_672)

    def test_recovery_only_prices_one_leg(self):
        clean = gate.requirement(self.row, 'recovery', False, 145_656_642_060, 4_855_221_402, 1560, 43_592_672)
        self.assertEqual(clean['required'], 677_000_000_000)
        larger = gate.requirement(self.row, 'recovery', False, 147_656_642_060, 4_855_221_402, 1560, 43_592_672)
        self.assertEqual(larger['precise']-clean['precise'], 2_000_000_000)

    def test_wrong_pair_storage_or_incomplete_confirmation_fails(self):
        for keys, value in [
            (['pins','candidate'], '0'*64),
            (['profiles','raw','candidate','final','memory_metrics','stable_memory_size'], 65536),
            (['profiles','raw','recovery','one_cycle_below','before'], 0),
            (['profiles','raw','pair_boundary','starting_balance'], '863000000000'),
        ]:
            invalid = deepcopy(self.evidence)
            item = invalid
            for key in keys[:-1]:
                item = item[key]
            item[keys[-1]] = value
            with self.subTest(keys=keys), self.assertRaises(ValueError):
                gate.verify_rehearsal(invalid)

    def test_live_gate_rejects_protection_and_requires_the_exact_staged_chunks(self):
        with TemporaryDirectory() as tmp:
            audit = Path(tmp)
            now = datetime.now(timezone.utc).isoformat()
            (audit/'observed.utc').write_text(now)
            def write(name, value):
                (audit/name).write_text(json.dumps(value))
            def module(pin):
                return [list(bytes.fromhex(pin))]
            def status(pin):
                return {'cycles': '900000000000', 'idle_cycles_burned_per_day': '4855221402', 'module_hash': module(pin),
                        'memory_metrics': {'stable_memory_size': 0, 'snapshots_size': 0, 'wasm_chunk_store_size': 0}}
            pins = {k: hashlib.sha256(k.encode()).hexdigest() for k in ('candidate', 'recovery')}
            for k, name in [('candidate',gate.RELEASE['candidate_file']), ('recovery','recovery-frontend.wasm')]:
                (audit/name).write_bytes(k.encode())
            front, back = gate.FRONTEND_ID, gate.BACKEND_ID
            live = {'frontend': {'id': front,'module_sha256': pins['recovery'],'module_certificate_verified': True,
                                 'cycles': '900000000000','settings': {'freezing_threshold': '2592000'}},
                    'backend': {'id': back,'module_sha256': gate.BACKEND_PIN,'module_certificate_verified': True,
                                'cycles': '1400000000000'}, 'observed_at': now, 'settlement': {'settled': True},
                    'health': {'liquid_cycles': '1300000000000'},
                    'signed_status': {'source': {'pending_records': 0,'binding_checked': True,'last_error': []},
                                      'run': {'running': True,'world_transition': False,'last_error': [],
                                              'pace': {'mode':'ReserveProtection','admission_open':False,
                                                       'supported_milli':0,'performance_limited':False}}}}
            write('settled.json',live)
            write('rate.json',{'observed_at':now,'verified': True,'subnets':[
                {'canister':i,'certified_node_keys':13} for i in (front,back)]})
            for i in (front,back):
                write(i+'.chunks.json',[]); write(i+'.snapshots.json',[])
            fs = status(pins['recovery']); bs = status(gate.BACKEND_PIN); bs['cycles'] = live['backend']['cycles']
            write(front+'.storage.json',fs); write(back+'.storage.json',bs)
            speed = {'mode':'Adaptive','adaptive_tier':'ReserveProtection','remaining_seconds':0,
                     'admission_open':False,'effective_milli':[0]}
            write('dev_simulation_speed.json',{'Ok':speed})
            write('controller_work.json',{'Ok':{'pending_inputs':0,'phase':[],'ready_manifest':[]}})
            write('controller_funding.json',{'Ok':{'paused':False,'halted':False,'last_error':[],'phase':{'Idle':None}}})
            with patch.dict(gate.RELEASE,pins), patch.object(gate,'verify_rehearsal',return_value=self.row), \
                 patch.object(gate,'check_management'):
                def run(phase):
                    return gate.evaluate(phase,self.evidence,audit,audit,1560,8190955)
                speed.update(adaptive_tier='Trickle', effective_milli=[10], admission_open=True)
                write('dev_simulation_speed.json',{'Ok':speed})
                self.assertFalse(run('pre-upgrade')['passed'])
                live['signed_status']['run']['pace'].update(mode='Trickle', supported_milli=10, admission_open=True)
                speed.update(adaptive_tier='Trickle', effective_milli=[10], admission_open=True)
                write('settled.json',live); write('dev_simulation_speed.json',{'Ok':speed})
                self.assertTrue(run('pre-upgrade')['passed'])
                with self.assertRaisesRegex(ValueError,'chunk contents'):
                    run('staged-upgrade')
                fs['memory_metrics']['wasm_chunk_store_size'] = 1048576
                write(front+'.storage.json',fs); write(front+'.chunks.json',[{'hash':module(pins['candidate'])[0]}])
                self.assertTrue(run('staged-upgrade')['passed'])
                live['frontend']['module_sha256'] = pins['candidate']
                del live['signed_status']
                del live['health']
                write('settled.json',live)
                write(front+'.storage.json',status(pins['candidate'])); write(front+'.chunks.json',[])
                self.assertTrue(run('pre-recovery')['passed'])
                write(front+'.snapshots.json',[{'total_size':0}])
                with self.assertRaisesRegex(ValueError,'snapshot list'):
                    run('pre-recovery')


if __name__ == '__main__':
    unittest.main()
