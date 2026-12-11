#!/usr/bin/env python3
"""Source-structure checks only. This is NOT a compiler, Candid checker or security audit."""
import hashlib, json, re, subprocess, sys, tomllib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def check_version(version):
    if not isinstance(version,str) or not re.fullmatch(r'=?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?',version):
        raise ValueError('dependency must use an exact reviewed release')
def check_npm(package,lock):
    # No empty-graph requirement. Standard reviewed libraries are preferable to bespoke substitutes.
    root=lock.get('packages',{}).get('')
    if root is None or lock.get('lockfileVersion')!=3:raise ValueError('npm lockfile required')
    if package['name']!=root['name'] or package['version']!=root['version']:raise ValueError('npm lock identity mismatch')
    for section in ['dependencies','devDependencies','optionalDependencies']:
        declared=package.get(section,{})
        if declared!=root.get(section,{}):raise ValueError('npm direct dependency lock mismatch')
        for name,version in declared.items():
            resolved=lock['packages'].get('node_modules/'+name,{})
            if name=='@dtr/timeline-runtime':
                if version!='file:vendor/dtr/dtr-timeline-runtime-0.16.0.tgz' or resolved.get('version')!='0.16.0' or resolved.get('resolved')!=version:
                    raise ValueError('DTR package artifact is not exact-pinned')
            else:
                check_version(version)
                if resolved.get('version')!=version.lstrip('='):raise ValueError('npm direct resolution missing/mismatched')
    for path,entry in lock['packages'].items():
        if not path:continue
        local_dtr=path=='node_modules/@dtr/timeline-runtime' and entry.get('resolved')=='file:vendor/dtr/dtr-timeline-runtime-0.16.0.tgz'
        if not entry.get('integrity','').startswith('sha512-') or not (entry.get('resolved','').startswith('https://') or local_dtr):
            raise ValueError('npm dependency needs HTTPS resolution and integrity')
    return True

DTR_GIT='https://github.com/aodl/dtr.git'
DTR_REV='1c7fa8b3bd2c3973a9dc6525b2fe8bb744f21e2e'
def check_cargo_dependency(name,value,base,workspace_dependencies={}):
    if isinstance(value,str):return check_version(value)
    if value.get('workspace'):
        if name not in workspace_dependencies:raise ValueError('undefined workspace dependency: '+name)
        return
    if 'path'in value:
        if not(base/value['path']/'Cargo.toml').resolve().is_file():raise ValueError(f'missing local crate: {name}')
        return
    if value.get('git'):
        if value.get('git')!=DTR_GIT or value.get('rev')!=DTR_REV or set(value)-{'git','rev'}:
            raise ValueError('DTR Git dependency is not exact-pinned: '+name)
        return
    if 'version'in value:return check_version(value['version'])
    raise ValueError('unreviewed dependency: '+name)

def main():
    workspace=tomllib.loads((ROOT/'Cargo.toml').read_text())
    root_dependencies=workspace.get('workspace',{}).get('dependencies',{})
    for name,value in root_dependencies.items():check_cargo_dependency(name,value,ROOT,root_dependencies)
    for member in workspace['workspace']['members']:
        path=ROOT/member
        manifest=tomllib.loads((path/'Cargo.toml').read_text())
        for dep,value in manifest.get('dependencies',{}).items():
            check_cargo_dependency(dep,value,path,root_dependencies)
        if not(path/'src').is_dir():raise ValueError(f'missing source: {member}')
    lock=json.loads((ROOT/'package-lock.json').read_text())
    check_npm(json.loads((ROOT/'package.json').read_text()),lock)
    artifact=ROOT/'vendor/dtr/dtr-timeline-runtime-0.16.0.tgz'
    if hashlib.sha256(artifact.read_bytes()).hexdigest()!='c19e6e31db3f56aed51c693b3ce1413c2887ec5fdb8c1d9f6fee3f3a76342f22':raise ValueError('DTR package artifact hash')
    native=tomllib.loads((ROOT/'native/Cargo.toml').read_text())
    for name,value in native['workspace']['dependencies'].items():
        if isinstance(value,dict)and value.get('git'):check_cargo_dependency(name,value,ROOT/'native',native['workspace']['dependencies'])
        else:
            version=value if isinstance(value,str)else value.get('version','')
            if not re.fullmatch(r'=\d+\.\d+\.\d+',version):raise ValueError('native dependency is not exact-pinned: '+name)
    for member in native['workspace']['members']:
        path=ROOT/'native'/member
        manifest=tomllib.loads((path/'Cargo.toml').read_text())
        for name,value in manifest.get('dependencies',{}).items():
            if value.get('workspace'):
                if name not in native['workspace']['dependencies']:raise ValueError('undefined workspace dependency')
            elif 'path'in value:
                if not(path/value['path']/'Cargo.toml').resolve().is_file():raise ValueError('native path dependency')
            else:raise ValueError('unreviewed native direct dependency')
        for rust in (path/'src').rglob('*.rs'):
            if re.search(r'\b(ic_cdk|ic_stable_structures|SystemTime|Instant|thread_rng)\b',rust.read_text()):raise ValueError('ambient effect in native kernel/tool')
    runtime=(ROOT/'canisters/runtime-lab/src/lib.rs').read_text()
    export_pattern=r'#\[ic_cdk::(?:query|update)(?:\([^\]]*\))?\]\s*(?:async\s+)?fn\s+(\w+)'
    runtime_exports=set(re.findall(export_pattern,runtime))
    # TEMPORARY DEVELOPMENT ONLY — REMOVE BEFORE PUBLIC LAUNCH
    development_exports=set(re.findall(r'#\[cfg\(feature = "developer-speed"\)\]\s*'+export_pattern,runtime))
    if development_exports!={'dev_simulation_speed','set_dev_simulation_speed','bind_dev_speed_operator'}:raise ValueError('development exports must remain explicitly feature-gated')
    runtime_exports-=development_exports
    # Source includes feature-gated test-hooks methods. The compiled normal-
    # Wasm export check in verify_s14_local.py must still reject every test_ export.
    if set(runtime_exports)!={'prepare_rules21_transition','commit_rules21_transition','rules21_transition_status','prepare_rules20_transition','commit_rules20_transition','rules20_transition_status','prepare_rules19_recovery','commit_rules19_recovery','finish_rules19_recovery','rules19_recovery_status','prepare_compact_reservoir_transition','commit_compact_reservoir_transition','compact_reservoir_transition_status','prepare_delegation_transition','commit_delegation_transition','delegation_transition_status','prepare_economy_transition','commit_economy_transition','economy_transition_status','prepare_reservoir_transition','commit_reservoir_transition','reservoir_transition_status','prepare_spacing_transition','commit_spacing_transition','spacing_transition_status','prepare_shout_transition','commit_shout_transition','shout_transition_status','prepare_context_transition','commit_context_transition','context_transition_status','prepare_deflector_transition','commit_deflector_transition','deflector_transition_status','prepare_combined_transition','commit_combined_transition','combined_transition_status','prepare_war_cry_transition','commit_war_cry_transition','war_cry_transition_status','prepare_clearance_transition','commit_clearance_transition','clearance_transition_status','prepare_entry_transition','commit_entry_transition','entry_transition_status','runtime_health','get_api_doc','game_info','player_state','cannon_state','nearby_region','action_quote','payment_receipt','lab_status','retention_status','controller_work','controller_runtime','controller_funding','set_funding_paused','test_funding_fault','prepare_torus_transition','commit_torus_transition','torus_transition_status','prepare_million_transition','commit_million_transition','million_transition_status','prepare_playability_transition','commit_playability_transition','playability_transition_status','epoch_metadata','source_descriptor','observation','observation_bundle','retained_publication','artifact_bundle','artifact_chunk','retained_artifact_chunk','start_autonomous','pause_autonomous','test_apply','test_purchase_progress','test_source_interval','test_liquid_budget','test_trap_next_index_reply','poke'}:raise ValueError('application export drift')
    # The export macro collects only preceding methods; a later method can be
    # exported in Wasm yet silently absent from reflected/generated Candid.
    macro='ic_cdk::export_candid!();'
    methods=re.finditer(r'#\[ic_cdk::(?:query|update)(?:\([^\]]*\))?\]\s*(?:async\s+)?fn\s+\w+',runtime)
    if runtime.count(macro)!=1 or any(m.start()>runtime.index(macro) for m in methods):raise ValueError('Candid export macro must follow all application methods')
    if 'guard = "poke_guard"' not in runtime or 'is_controller' not in runtime:raise ValueError('application authorization guards missing')
    if any(name in runtime for name in ['ledger_hint','sync_ledger','scan_ledger_inner']):raise ValueError('retired scanner remains active')
    # Exactly one metadata-only Ledger call; never restore block scanning.
    if runtime.count('"query_blocks"')!=1 or not re.search(r'with_arg\(LedgerTipArgs\s*\{\s*start:\s*0,\s*length:\s*0,?\s*\}\)',runtime):raise ValueError('Ledger cutover must be zero-length metadata only')
    if 'certified_data_set'not in runtime or 'data_certificate()'not in runtime:raise ValueError('runtime certification inventory')
    for removed in ('crates/dtr-core','crates/dtr-source-model','native/dtr-host','native/dtr-wire','packages/client','packages/runtime','packages/observation','packages/storage'):
        if (ROOT/removed).exists():raise ValueError('editable DTR copy remains: '+removed)
    for manifest in ('canisters/runtime-lab/Cargo.toml','tools/s09-integration/Cargo.toml'):
        data=tomllib.loads((ROOT/manifest).read_text())
        for name,value in data.get('dependencies',{}).items():
            if name.startswith('dtr-'):check_cargo_dependency(name,value,ROOT/Path(manifest).parent)
    count=0
    for base in ('packages','apps','tools','tests/js'):
        for path in (ROOT/base).rglob('*.mjs'):
            subprocess.run(['node','--check',str(path)],check=True,capture_output=True,timeout=10);count+=1
    for path in list((ROOT/'crates').rglob('*.rs'))+list((ROOT/'kernels').rglob('*.rs')):
        if re.search(r'\b(ic_cdk|ic_stable_structures|SystemTime|Instant)\b',path.read_text()):raise ValueError(f'ambient host dependency in pure code: {path}')
    print(f'PASS: {len(workspace["workspace"]["members"])} workspace package manifests; {count} JavaScript syntax checks; application export inventory.')
    print(f'PASS: {len(native["workspace"]["members"])} native package manifests and application source inventory (not executable type/permission validation).')
    print('Qualification: Rust/Candid compilation, call behavior and access control execution are NOT verified here.')
if __name__=='__main__':
    try:main()
    except(Exception)as e:print(f'FAIL: {e}',file=sys.stderr);raise SystemExit(1)
