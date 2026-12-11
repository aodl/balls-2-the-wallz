#!/usr/bin/env python3
"""Bounded S14 normal-Wasm/index/poke/replay integration. No remote Git actions.
Exit 0 PASS, 1 FAIL, 2 explicitly missing local prerequisite (BLOCKED).
Unpublished DTR: invoke through tools/s14_development.py.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tomllib
from verify_s09_local import ROOT, execute, start_pocketic, stop_pocketic

def wasm_exports(path):
    data=path.read_bytes();pos=8
    if data[:8]!=b'\0asm\x01\0\0\0':raise ValueError('not Wasm')
    def leb():
        nonlocal pos
        value=0;shift=0
        while True:
            b=data[pos];pos+=1;value|=(b&127)<<shift
            if b<128:return value
            shift+=7
    names=[]
    while pos<len(data):
        section=data[pos];pos+=1;size=leb();end=pos+size
        if section==7:
            for _ in range(leb()):
                size=leb();names.append(data[pos:pos+size].decode());pos+=size+1;leb()
        pos=end
    return names

def installed_test_inventory(listing, ignored_listing, *, ignored=False):
    """Select exact active tests, recording rather than silently hiding ignored probes."""
    def names(text):return {line.removesuffix(': test') for line in text.splitlines() if line.endswith(': test')}
    all_tests=names(listing);ignored_tests=names(ignored_listing)
    if not ignored_tests<=all_tests:raise ValueError('inconsistent installed test inventory')
    selected=ignored_tests if ignored else all_tests-ignored_tests
    if not selected:raise ValueError('No installed tests selected')
    return sorted(selected),sorted(all_tests-selected)

def installed_case_result(row, log, server_exit):
    """A passing Rust process cannot hide a dead server or an empty selection."""
    row={**row,'pocketic_server_exit':server_exit}
    if server_exit is not None:
        row.update(status='FAIL',reason='PocketIC server exited before cleanup: '+str(server_exit))
    elif not __import__('re').search(r'test result: ok\. 1 passed; 0 failed; 0 ignored;',log):
        row.update(status='FAIL',reason='Expected exactly one passing installed test')
    return row

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--output',type=Path,default=ROOT/'.work/s14/local')
    p.add_argument('--artifacts',type=Path,default=Path.home()/'dtr-s09-artifacts');p.add_argument('--index-wasm',type=Path);p.add_argument('--test-filter');p.add_argument('--browser-python',default=sys.executable)
    p.add_argument('--prior-wasm',type=Path,help='Explicit reviewed S14 module for the ignored local price-transition probe')
    p.add_argument('--deployed-wasm',type=Path,help='Exact deployed 2cd80b module for state-preserving S15 upgrade test')
    p.add_argument('--current-deployed-wasm',type=Path,help='Exact installed S15 c831ec module for B2Z adapter v3 recovery')
    p.add_argument('--idle-prior-wasm',type=Path,help='Exact installed 187df3 module for idle recovery and measured cost comparison')
    p.add_argument('--arena-prior-test-wasm',type=Path,help='Prior disposable idle test-hooks module for unfinished segment recovery')
    p.add_argument('--arena-prior-wasm',type=Path,help='Exact deployed 1510d8 module for producer/pace upgrade')
    p.add_argument('--torus-prior-wasm',type=Path,help='Exact installed 53b219 module for paid v3→v4 epoch transition')
    p.add_argument('--million-prior-wasm',type=Path,help='Exact installed c7c69d pacing module for v4→v5 upgrade and epoch transition')
    p.add_argument('--pacing-prior-wasm',type=Path,help='Exact installed e1e7 torus module for the pacing-only upgrade')
    p.add_argument('--funding-prior-wasm',type=Path,help='Exact installed 53b219 module for funding state-preserving upgrade')
    p.add_argument('--european-prior-wasm',type=Path,help='Exact retained paid European rules7 module; disposable upgrade qualification only')
    p.add_argument('--entry-prior-wasm',type=Path,help='Exact historical b618 v6 predecessor for the separate entry upgrade rehearsal')
    p.add_argument('--entry-fixture-wasm',type=Path,help='Reviewed synthetic setup-only old-root fixture for historical entry rehearsal')
    p.add_argument('--rules13-prior-wasm',type=Path,help='Exact qualified normal Rules13 module for the focused Shout successor rehearsal')
    p.add_argument('--rules15-prior-wasm',type=Path,help='Exact qualified Rules15 normal Wasm for the Reservoir cutover rehearsal')
    p.add_argument('--rules16-prior-wasm',type=Path,help='Exact deployed Rules16 normal Wasm for the daily economy cutover rehearsal')
    p.add_argument('--rules17-prior-wasm',type=Path,help='Exact deployed Rules17 normal Wasm for the delegation cutover rehearsal')
    # TEMPORARY DEVELOPMENT ONLY — REMOVE BEFORE PUBLIC LAUNCH
    p.add_argument('--dev-speed-wasm',type=Path,help='Explicit disposable developer-speed + test-hooks executable')
    p.add_argument('--dev-speed-release-wasm',type=Path,help='Exact no-test-hooks developer-speed release rehearsal')
    p.add_argument('--dev-speed-prior-wasm',type=Path,help='Exact first Rules18 developer-speed production module')
    p.add_argument('--rules18-prior-wasm',type=Path,help='Exact production predecessor for developer-speed rehearsal')
    p.add_argument('--dev-speed-frontend',type=Path,help='Exact embedded developer frontend directory for IC HTTP certification')
    p.add_argument('--asset-canister',action='store_true',help='Rehearse dfx asset deployment on the owned PocketIC gateway')
    a=p.parse_args();out=a.output.resolve();out.mkdir(parents=True,exist_ok=True)
    result={'source_revision':__import__('subprocess').check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),'checkpoint':'S14','overall':'NOT_RUN','checks':[],'artifacts':[],'dtr_development_revision':os.environ.get('S14_DTR_REVISION')}
    lock=tomllib.loads((ROOT/'canisters/runtime-lab/Cargo.lock').read_text())
    host=next(package for package in lock['package'] if package['name']=='dtr-host')
    result['dependency_mode']='explicit-development-override' if os.environ.get('S14_DTR_CONFIG') else 'published-immutable-git'
    result['dtr_revision']=os.environ.get('S14_DTR_REVISION') or host.get('source','').split('#')[-1]
    result['host_lock_sha256']=hashlib.sha256((ROOT/'canisters/runtime-lab/Cargo.lock').read_bytes()).hexdigest()
    npm=json.loads((ROOT/'package-lock.json').read_text())['packages']['node_modules/@dtr/timeline-runtime']
    result['javascript_package']={'version':npm['version'],'integrity':npm['integrity'],'resolved':npm['resolved']}
    def save(): (out/'results.json').write_text(json.dumps(result,indent=2)+'\n')
    files={'POCKET_IC_BIN':a.artifacts/'bin/pocket-ic','ICP_LEDGER_WASM':a.artifacts/'wasm/ledger-canister.wasm','ICP_INDEX_WASM':a.index_wasm or a.artifacts/'wasm/ic-icp-index-canister.wasm'}
    missing=[str(path) for path in files.values() if not path.is_file()]
    if missing:result.update(overall='BLOCKED',reason='Missing: '+', '.join(missing));save();return 2
    expected={'POCKET_IC_BIN':'b44e1eccd66e02328146b3e209e3403e3a3428a25d25555aca2f67500e5ae9db','ICP_LEDGER_WASM':'7fbe869c855f9b8bec902a533811e17e122894b3fe07ca15f946d786f1e06acc','ICP_INDEX_WASM':'6090e959fe05a4e283f935bd7670d51a4cebd5728c6676012d6f8b3bab8a8d30'}
    for name,path in files.items():
        actual=hashlib.sha256(path.read_bytes()).hexdigest()
        if actual!=expected[name]:result.update(overall='FAIL',reason='pinned runtime/artifact mismatch: '+name);save();return 1
        result['artifacts'].append({'name':name,'sha256':actual,'path':str(path)})
    # This installed Shout case launches a real browser despite its test name
    # lacking "browser". Check the selected interpreter before expensive builds.
    if not a.test_filter or 'deployed_bundle' in a.test_filter or a.test_filter=='torus_' or 'torus_browser' in a.test_filter or 'million_browser' in a.test_filter or 'shout_rules13_upgrade_official_payments_and_recovery' in a.test_filter:
        try:
            probe=__import__('subprocess').run([a.browser_python,'-c',
              "from playwright.sync_api import sync_playwright; p=sync_playwright().start(); b=p.chromium.launch(headless=True,chromium_sandbox=True); b.close(); p.stop()"],capture_output=True,text=True,timeout=45)
            if probe.returncode:raise RuntimeError(probe.stderr.strip())
        except Exception as error:
            result.update(overall='BLOCKED',reason='Local deployment browser prerequisite: '+str(error));save();return 2
    cargo=['cargo']+(['--config',os.environ['S14_DTR_CONFIG']] if os.environ.get('S14_DTR_CONFIG') else [])
    def run(name,command,timeout=900,env=None):
        row=execute(name,command,out,timeout,env);result['checks'].append(row);save()
        if row['status']!='PASS':raise RuntimeError(name+' '+row['status'])
        return (out/row['log']).read_text()
    server=None
    try:
        run('prepare-operator-genesis',['node','tools/prepare_s14_init.mjs','--world-output',str(out/'genesis-world.bin'),'--output',str(out/'example-init.did')],60)
        manifest='canisters/runtime-lab/Cargo.toml';target=ROOT/'canisters/runtime-lab/target/wasm32-unknown-unknown/release/dtr_runtime_lab.wasm'
        # Qualify the same public release executable built by check.py wasm.
        for features,name in [(['--features','public-launch'], 'normal'),(['--features','test-hooks'],'test-hooks')]:
            run('build-'+name,cargo+['build','--manifest-path',manifest,'--release','--target','wasm32-unknown-unknown','--locked','--offline',*features])
            dest=out/(name+'.wasm');shutil.copyfile(target,dest);names=wasm_exports(dest)
            if name=='normal':
                # TEMPORARY DEVELOPMENT ONLY — REMOVE BEFORE PUBLIC LAUNCH
                assert not any('dev_simulation_speed' in n or 'bind_dev_speed_operator' in n for n in names)
                assert all(not any(x in n for x in ['test_','__canbench','__tracing','ledger_hint','sync_ledger','canister_update apply']) for n in names)
                assert 'canister_update poke' in names
            else:assert 'canister_update test_apply' in names
            result['artifacts'].append({'name':name,'sha256':hashlib.sha256(dest.read_bytes()).hexdigest(),'exports':names});save()
        text=run('host-tests',cargo+['test','--manifest-path',manifest,'--locked','--offline','--','--nocapture'])
        candid=text.split('DTR_RUNTIME_CANDID_BEGIN\n',1)[1].split('\nDTR_RUNTIME_CANDID_END',1)[0]+'\n'
        (out/'generated.did').write_text(candid)
        run('build-slow-index-fixture',['cargo','build','--manifest-path','tools/s14-index-fixture/Cargo.toml','--release','--target','wasm32-unknown-unknown','--locked','--offline'])
        run('build-cmc-fixture',['cargo','build','--manifest-path','tools/cmc-funding-fixture/Cargo.toml','--release','--target','wasm32-unknown-unknown','--locked','--offline'])
        run('harness-build',cargo+['test','--manifest-path','tools/s09-integration/Cargo.toml','--test','s14_index','--no-run','--locked','--offline','--message-format=json'])
        log=(out/'logs/harness-build.log').read_text();binaries=[json.loads(line)['executable'] for line in log.splitlines() if line.startswith('{') and json.loads(line).get('reason')=='compiler-artifact' and json.loads(line).get('executable')]
        assert len(binaries)==1
        env={key:str(path.resolve()) for key,path in files.items()}
        env.update(B2Z_S14_WASM=str(out/'normal.wasm'),B2Z_S14_TEST_WASM=str(out/'test-hooks.wasm'),S14_TRACE=str(out/'index-trace.json'),S14_GENESIS_WORLD=str(out/'genesis-world.bin'),S14_LIVE_CLIENT_RESULT=str(out/'live-client.json'),S14_SNAPSHOT=str(out/'snapshot'),DFX_IDENTITY='codex_local',S14_BROWSER_PYTHON=a.browser_python,S14_DEPLOYMENT_OUTPUT=str(out/'deployment'),S14_SLOW_INDEX_WASM=str(ROOT/'tools/s14-index-fixture/target/wasm32-unknown-unknown/release/s14_index_fixture.wasm'))
        import gzip
        rules11=out/'rules11-predecessor.wasm'
        rules11.write_bytes(gzip.decompress((ROOT/'vendor/b2z/rules11-5ffb6cc2.wasm.gz').read_bytes()))
        assert hashlib.sha256(rules11.read_bytes()).hexdigest()=='5ffb6cc2c1cd377ef36a847df309fc21ead8e4b66d97d49200ca00d80b3e8a43'
        env['B2Z_RULES11_PRIOR_WASM']=str(rules11)
        rules12=out/'rules12-predecessor.wasm'
        rules12.write_bytes(gzip.decompress((ROOT/'vendor/b2z/rules12-2cb2fe02.wasm.gz').read_bytes()))
        assert hashlib.sha256(rules12.read_bytes()).hexdigest()=='2cb2fe026941cbdd5373b490e1300f430db62b0b274e9f604ad3ad1a0f03ac13'
        env['B2Z_RULES12_PRIOR_WASM']=str(rules12)
        rules13=a.rules13_prior_wasm
        if not rules13:
            rules13=out/'rules13-predecessor.wasm'
            rules13.write_bytes(gzip.decompress((ROOT/'vendor/b2z/rules13-d17fb92e.wasm.gz').read_bytes()))
        if hashlib.sha256(rules13.read_bytes()).hexdigest()!='d17fb92e83a01a3f09a4e969ef4b9d3e045053fec818a53dfe91ba139cd1f4fd':
            raise ValueError('Shout rehearsal requires the exact qualified Rules13 module')
        env['B2Z_RULES13_PRIOR_WASM']=str(rules13.resolve())
        rules14=out/'rules14-predecessor.wasm'
        rules14.write_bytes(gzip.decompress((ROOT/'vendor/b2z/rules14-6efe198e.wasm.gz').read_bytes()))
        if hashlib.sha256(rules14.read_bytes()).hexdigest()!='6efe198e3874a603de02f9b3d344bf692c3f8777930b792febd911561d891da6':
            raise ValueError('Spacing rehearsal requires the exact qualified Rules14 module')
        env['B2Z_RULES14_PRIOR_WASM']=str(rules14)
        if a.rules15_prior_wasm:
            if hashlib.sha256(a.rules15_prior_wasm.read_bytes()).hexdigest()!='8d7f1a670acb9f89646afbf715d05045079de0f6925367058476c88ac1da9d89':
                raise ValueError('Reservoir rehearsal requires the exact qualified Rules15 module')
            env['B2Z_RULES15_PRIOR_WASM']=str(a.rules15_prior_wasm.resolve())


        if a.rules16_prior_wasm:
            path=a.rules16_prior_wasm.resolve()
            if hashlib.sha256(path.read_bytes()).hexdigest()!='a5889a92ce936b035d02632588b75ae7f66ddfda73398177dd79cba2b5b48dcd':
                raise ValueError('Rules16 predecessor does not match the production identity')
            env['B2Z_RULES16_PRIOR_WASM']=str(path)
        if a.rules17_prior_wasm:
            path=a.rules17_prior_wasm.resolve()
            if hashlib.sha256(path.read_bytes()).hexdigest()!='c066140f4ef3174b3f440694c19ec4116a03298fcc63b80636b0b5389bc210ca':
                raise ValueError('Rules17 predecessor does not match the production identity')
            env['B2Z_RULES17_PRIOR_WASM']=str(path)
        if a.dev_speed_wasm:
            if a.test_filter!='dev_speed_installed::dev_speed_switches_authoritative_pace_and_preserves_replay':
                raise ValueError('The developer-speed executable requires its isolated installed test')
            path=a.dev_speed_wasm.resolve()
            required={'canister_update set_dev_simulation_speed','canister_query dev_simulation_speed','canister_update test_liquid_budget'}
            if not required <= set(wasm_exports(path)):
                raise ValueError('Expected a disposable developer-speed executable with cycle test hooks')
            env['B2Z_DEV_SPEED_WASM']=str(path)
        # TEMPORARY DEVELOPMENT ONLY — REMOVE BEFORE PUBLIC LAUNCH
        if a.dev_speed_release_wasm or a.rules18_prior_wasm or a.dev_speed_frontend or a.dev_speed_prior_wasm:
            if not (a.dev_speed_release_wasm and a.rules18_prior_wasm and a.rules17_prior_wasm and
                    a.test_filter=='context_structures_installed::delegation_rules17_upgrade_signed_ledger_and_replay'):
                raise ValueError('developer release rehearsal requires both exact modules and the signed Rules18 test')
            prior=a.rules18_prior_wasm.resolve()
            if hashlib.sha256(prior.read_bytes()).hexdigest()!='43095677376fe4f3c66185b1cf185ef9e161b5c44320609b93e134a771f4bf59':
                raise ValueError('Rules18 predecessor does not match the production identity')
            candidate=a.dev_speed_release_wasm.resolve()
            expected=set(wasm_exports(prior))|{'canister_update set_dev_simulation_speed','canister_query dev_simulation_speed','canister_update bind_dev_speed_operator'}
            expected.update({
                'canister_query compact_reservoir_transition_status',
                'canister_update prepare_compact_reservoir_transition',
                'canister_update commit_compact_reservoir_transition',
                'canister_query rules20_transition_status',
                'canister_query rules21_transition_status',
                'canister_update prepare_rules21_transition',
                'canister_update commit_rules21_transition',
                'canister_update prepare_rules20_transition',
                'canister_update commit_rules20_transition',
                'canister_query rules19_recovery_status',
                'canister_update prepare_rules19_recovery',
                'canister_update commit_rules19_recovery',
                'canister_update finish_rules19_recovery',
            })
            if set(wasm_exports(candidate))!=expected:
                raise ValueError('production Wasm exports must be the predecessor plus the reviewed speed, compact-reservoir, Rules20 and Rules21 transition methods')
            env.update(B2Z_DEV_SPEED_RELEASE_WASM=str(candidate),B2Z_RULES18_PRIOR_WASM=str(prior))
            if a.dev_speed_prior_wasm:
                deployed=a.dev_speed_prior_wasm.resolve()
                if hashlib.sha256(deployed.read_bytes()).hexdigest()!='9fb444b041a7b699f0cf92159a2505d1bdf4cb3dc5e092fc4b85310b1deb0d42':
                    raise ValueError('Developer predecessor does not match the production identity')
                env['B2Z_DEV_SPEED_PRIOR_WASM']=str(deployed)
            if a.dev_speed_frontend:
                env['B2Z_DEV_SPEED_FRONTEND']=str(a.dev_speed_frontend.resolve())
        env['B2Z_CMC_MOCK_WASM']=str(ROOT/'tools/cmc-funding-fixture/target/wasm32-unknown-unknown/release/cmc_funding_fixture.wasm')
        if a.funding_prior_wasm:
            if hashlib.sha256(a.funding_prior_wasm.read_bytes()).hexdigest()!='53b219277b9e1333b29c6a67c94a2d634d04362fa72b9bf65f173a7040cc14ec':raise ValueError('funding upgrade requires exact installed 53b219 module')
            env['B2Z_FUNDING_PRIOR_WASM']=str(a.funding_prior_wasm.resolve())
        if a.deployed_wasm:
            if hashlib.sha256(a.deployed_wasm.read_bytes()).hexdigest()!='2cd80ba464a98bcc56c42e3e29996b10b2dd87e60ed9045fea0043992cfe9a3c':raise ValueError('S15 upgrade requires exact deployed module')
            env['B2Z_DEPLOYED_WASM']=str(a.deployed_wasm.resolve())
        if a.current_deployed_wasm:
            if hashlib.sha256(a.current_deployed_wasm.read_bytes()).hexdigest()!='c831ecaa2ac1f4b7ed51179e2b880d01f32c19e5d03b3e2214027677f378dde4':raise ValueError('B2Z upgrade requires exact installed S15 module')
            env['B2Z_CURRENT_DEPLOYED_WASM']=str(a.current_deployed_wasm.resolve())
        if a.idle_prior_wasm:
            if hashlib.sha256(a.idle_prior_wasm.read_bytes()).hexdigest()!='187df32c5c95623abf13f52a626c9daeb3ee36591e9f6cf0d27cad8b109f4ce1':raise ValueError('idle upgrade requires exact installed module')
            env['B2Z_IDLE_PRIOR_WASM']=str(a.idle_prior_wasm.resolve())
        if a.arena_prior_wasm:
            if hashlib.sha256(a.arena_prior_wasm.read_bytes()).hexdigest()!='1510d8677464944d0d2ddad53370f339b75ab627ff0e3c8180467a3e63fa84f3':raise ValueError('arena upgrade requires exact deployed 1510d8')
            env['B2Z_ARENA_PRIOR_WASM']=str(a.arena_prior_wasm.resolve())
        if a.arena_prior_test_wasm:env['B2Z_ARENA_PRIOR_TEST_WASM']=str(a.arena_prior_test_wasm.resolve())
        if a.torus_prior_wasm:
            if hashlib.sha256(a.torus_prior_wasm.read_bytes()).hexdigest()!='53b219277b9e1333b29c6a67c94a2d634d04362fa72b9bf65f173a7040cc14ec':raise ValueError('torus transition requires exact installed 53b219 module')
            env['B2Z_TORUS_PRIOR_WASM']=str(a.torus_prior_wasm.resolve())
        if not a.million_prior_wasm:
            import gzip
            prior=out/'pacing-predecessor.wasm'
            prior.write_bytes(gzip.decompress((ROOT/'vendor/b2z/pacing-c7c69ddf.wasm.gz').read_bytes()))
            a.million_prior_wasm=prior
        if a.million_prior_wasm:
            if hashlib.sha256(a.million_prior_wasm.read_bytes()).hexdigest()!='c7c69ddf938676902def27817bd22e693512f4a05d07e35300c76a281894d3db':raise ValueError('million transition requires exact installed c7c69d pacing module')
            env['B2Z_MILLION_PRIOR_WASM']=str(a.million_prior_wasm.resolve())
        if a.pacing_prior_wasm:
            if a.test_filter!='pacing_upgrade_from_exact_torus_preserves_paid_state_and_normal_rate':raise ValueError('pacing predecessor requires its exact focused test')
            if hashlib.sha256(a.pacing_prior_wasm.read_bytes()).hexdigest()!='e1e7b491215ba34308d757ec2fc1d59b2c631a9c443674149997f4f146fb3fac':raise ValueError('pacing upgrade requires exact installed e1e7 module')
            env['B2Z_PACING_PRIOR_WASM']=str(a.pacing_prior_wasm.resolve())
        if a.european_prior_wasm:
            if hashlib.sha256(a.european_prior_wasm.read_bytes()).hexdigest()!='612ad0d089c637f32cd1a050cbb9dc01ae6245145b9640086c009dbde8a8e948':raise ValueError('European upgrade requires exact retained installed module')
            env['B2Z_EUROPEAN_PRIOR_WASM']=str(a.european_prior_wasm.resolve())
        if a.entry_prior_wasm:
            if hashlib.sha256(a.entry_prior_wasm.read_bytes()).hexdigest()!='b618e4f34b429484263cd0a09efc1865d646733540ff66eec0e5f16f3b2b9a2e':raise ValueError('Entry upgrade requires exact historical predecessor')
            env['B2Z_ENTRY_PRIOR_WASM']=str(a.entry_prior_wasm.resolve())
        if a.entry_fixture_wasm:env['B2Z_ENTRY_FIXTURE_WASM']=str(a.entry_fixture_wasm.resolve())
        if a.asset_canister:env['S14_ASSET_CANISTER']='1'
        if a.prior_wasm:
            if not a.test_filter or hashlib.sha256(a.prior_wasm.read_bytes()).hexdigest()!='15b016b9d156a1b90feeeb9be610fc7ba51d9413509c3c7161ab8e13faacb703':raise ValueError('price-transition probe needs exact reviewed old module and explicit test filter')
            env['B2Z_PRIOR_WASM']=str(a.prior_wasm.resolve())
        failed_installed=[]
        def installed_suite(identifier, filters=(), *, ignored=False, timeout=900):
            nonlocal server
            listing=subprocess.check_output([binaries[0],*filters,'--list','--format','terse'],text=True)
            ignored_listing=subprocess.check_output([binaries[0],*filters,'--ignored','--list','--format','terse'],text=True)
            selected, omitted=installed_test_inventory(listing,ignored_listing,ignored=ignored)
            result.setdefault('installed_suites',[]).append({'id':identifier,'selected':selected,'ignored':omitted});save()
            combined=[]
            # Each test already owns disposable IC instances. Give it a fresh
            # server too: deleted instances/caches cannot accumulate across the
            # entire game + financial suite, or cascade a dead server into later tests.
            for name in selected:
                case_timeout=2100 if name=='million_browser_sustained_normal_and_cold_lifeline' else timeout
                case_id=identifier+'--'+name.replace('::','-')
                case_out=out/'instances'/case_id;case_out.mkdir(parents=True,exist_ok=True)
                # Native replay can compute for more than the shared helper's
                # default 60-second idle TTL without making an IC request.
                # The test deadline and independent server hard TTL stay bounded.
                server=start_pocketic(files['POCKET_IC_BIN'],case_out,hard_ttl_seconds=case_timeout+60,idle_ttl_seconds=case_timeout+30)
                case_env={**env,'POCKET_IC_SERVER_URL':server[3]}
                if name.startswith('context_structures_installed::'):
                    case_env['B2Z_PROFILE_INITIAL_CYCLES']='2400000000000'
                try:
                    row=execute(case_id,[binaries[0],name,'--exact',*(['--ignored'] if ignored else []),'--nocapture','--test-threads=1'],out,case_timeout,case_env)
                    row['test']=name
                    text=(out/row['log']).read_text();combined.append(text)
                    row=installed_case_result(row,text,server[0].poll())
                    result['checks'].append(row);save();print(name,row['status'],flush=True)
                    if row['status']!='PASS':failed_installed.append(name)
                finally:
                    stop_pocketic(*server[:3]);server=None
            (out/'logs'/(identifier+'.log')).write_text('\n'.join(combined))
        million_tests={'million_paid_v4_cutover_preserves_state_and_uses_second_epoch','million_max_population_production_probe','million_browser_normal_lifeline_and_cold_reconnect','million_browser_sustained_normal_and_cold_lifeline'}
        installed_suite('installed-index-integration',([a.test_filter] if a.test_filter else ['--skip','funding_tests::']),ignored=bool(a.dev_speed_wasm) or bool(a.prior_wasm) or bool(a.pacing_prior_wasm) or a.test_filter in million_tests or a.test_filter in {'context_structures_installed::delegation_rules17_upgrade_signed_ledger_and_replay','context_structures_installed::economy_rules16_upgrade_official_timestamps_and_replay','context_structures_installed::economy_recovers_missing_index_times_from_official_ledger_and_archive','context_structures_installed::reservoirs_rules15_upgrade_official_transfers_and_replay','entry_installed::european_rules7_upgrade_and_clearance','entry_installed::full_world_upgrade_and_first_entry','entry_installed::european_rules7_upgrade_and_combined_clearance','entry_installed::european_rules7_upgrade_before_browser_and_combined_clearance','war_cry_installed::combined_european_rules7_launch_upgrade','war_cry_installed::war_cry_european_rules7_upgrade'})
        if not a.test_filter:
            installed_suite('installed-million-integration',['million_'],ignored=True)
        if not a.test_filter:
            cutover_test='funding_tests::funding_torus_cutover_preserves_pending_finance_and_outgoing_classification'
            installed_suite('installed-funding-integration',['funding_tests::','--skip',cutover_test])
            installed_suite('installed-funding-cutover-integration',[cutover_test],timeout=300)
        if a.deployed_wasm:
            installed_suite('deployed-module-state-preserving-upgrade',['s15_upgrade_from_deployed_module_with_players_publications_and_pending'],ignored=True)
        if a.current_deployed_wasm:
            installed_suite('installed-s15-state-preserving-upgrade',['b2z_upgrade_from_s15_with_players_publications_and_pending'],ignored=True)
        if a.idle_prior_wasm:
            installed_suite('idle-state-preserving-upgrade',['empty_arena_upgrade_preserves_players_publications_and_pending'],ignored=True)
            installed_suite('idle-cost-comparison',['empty_arena_old_new_cost_comparison'],ignored=True)
        if a.arena_prior_wasm:
            installed_suite('arena-state-preserving-upgrade',['arena_upgrade_from_installed_idle_module'],ignored=True)
            installed_suite('arena-matched-producer-cost',['arena_matched_prior_producer_cost_comparison'],ignored=True)
        if a.arena_prior_test_wasm:
            installed_suite('arena-unfinished-upgrade',['arena_unfinished_old_segment_survives_upgrade'],ignored=True)
        if failed_installed:raise RuntimeError('Installed tests failed: '+', '.join(failed_installed))
        if a.test_filter:
            result['overall']='PASS';save();return 0
        run('js-captured-history-replay',['node','tools/replay_s14.mjs',str(out/'index-trace.json'),str(out/'js-replay.json')],180)
        result['overall']='PASS';save();return 0
    except Exception as e:result.update(overall='FAIL',reason=str(e));save();return 1
    finally:
        if server:stop_pocketic(*server[:3])
if __name__=='__main__':sys.exit(main())
