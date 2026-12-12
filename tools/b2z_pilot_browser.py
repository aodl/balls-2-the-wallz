"""Read-only, per-player browser witness for the bounded B2Z runner."""
import argparse
import json
import os
from pathlib import Path
import re
import time

from human_input import explore_arena
from b2z_pilot_receipt import BACKEND, LIVE, capture_attempt, capture_reference, find_activity_receipt, focus_owned_target, matched, number

ORIGIN = 'https://s2jxj-liaaa-aaaas-amynq-cai.icp0.io/'

# Observe the reason for a null sample in the same JS turn. The diagnostic
# has no authority and is never used for ready.json or a receipt witness.
OBSERVE = """()=>{
    const sample=(""" + LIVE + """)();
    const e=globalThis.__b2zExperience, s=e?.session, l=globalThis.__dtrLive;
    const a=s?.deliveryDiagnostics?.acceptedHeads.at(-1), now=performance.now();
    return {sample,diagnostic:{
        visible:!document.hidden,connected:!!l?.connected,ready:!!s?.ready,
        kind:e?.status?.kind,can_prepare:!!e?.status?.canPrepare,
        head:a?.head,root:a?.root,sequence_root:s?.sequence?.last?.root_hash,
        freshness_root:s?.freshnessRoot,certificate_ns:s?.certificateTimeNs,
        certified_elapsed_ms:Number.isFinite(s?.certifiedAt)?now-s.certifiedAt:null,initial_age_ms:s?.certificateAgeMs,
        operational_age_ms:Number.isFinite(s?.operationalAt)?now-s.operationalAt:null,pending:s?.pendingAuthorityHead?.toString(),
        delivery_failures:l?.delivery?.failures,resyncs:l?.resyncs,
        rendered_logical_time:l?.playback?.consumed_ticks,at_ms:Date.now()
    }};
}"""


# Only periodic visual samples include the camera. Account readiness may
# precede the end of the return-to-territory animation by several frames.
BOARD = """()=>{
    const observation=(""" + OBSERVE + """)(), sample=observation.sample;
    const camera=globalThis.__b2zCamera, view=globalThis.__b2zExperience?.visible;
    if(sample && camera && view){
        sample.pose=[camera.x,camera.y,camera.scale,camera.angle];
        sample.displayed_cannons=[...view.cannons.values()].filter(c=>c.account===sample.account)
            .map(c=>{const {sx,sy,visible}=camera.cellPoint(c.cell);return {id:c.id,cell:c.cell,sx,sy,visible};});
    }
    return observation;
}"""


def write(out, name, data):
    path = out / name
    tmp = path.with_suffix(path.suffix+'.tmp')
    tmp.write_text(json.dumps(data, indent=2)+'\n')
    tmp.replace(path)


def open_player(browser, account, errors, navigation, origin=ORIGIN):
    from playwright.sync_api import expect
    ctx = browser.new_context(viewport={'width':1440,'height':900}, service_workers='block')
    def guard(route):
        request = route.request
        if request.method in ('GET','HEAD','OPTIONS') or (
                request.method == 'POST' and request.url.endswith(('/query','/read_state'))):
            route.continue_()
        else:
            errors.append('Unexpected request method or IC endpoint')
            route.abort()
    ctx.route('**/*', guard)
    page = ctx.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('framenavigated', lambda f: navigation.append(f.url) if f == page.main_frame else None)
    page.goto(origin, wait_until='domcontentloaded', timeout=60000)
    page.wait_for_function('()=>globalThis.__dtrLive?.connected',timeout=90000)
    explore_arena(page)
    page.locator('#join-action').click()
    page.locator('#sending-account').fill(account)
    page.locator('#identity-save').click()
    expect(page.locator('#account-name')).to_have_text(account)
    expect(page.locator('#entry-note')).to_be_hidden(timeout=30000)
    if page.locator('#workspace').is_visible():
        page.locator('#close-panel').click()
    return page


def observe_outcome(page, req, out, errors, navigation, origin, matches):
    pid, account = req['plan_id'], req['account']
    report = req['receipt']
    receipt, current = report['receipt'], req['reference']
    logical = number(report['reference']['logical_time'])
    target = req['target']
    if (not target or account != receipt['account'] or
            number(receipt['position']) != number(req['block_index'])):
        raise ValueError('Missing or unmatched receipt target')
    sample = page.evaluate(LIVE)
    if not matches(sample, current, account) or sample['rendered_logical_time'] < logical:
        return None
    page.locator('#identify-button').click()
    if not page.locator('#arena-activity').evaluate('n=>n.open'):
        page.locator('#arena-activity summary').click()
    else:
        page.locator('#activity-refresh').click()
    try:
        end = time.monotonic()+12
        row = None
        while time.monotonic()<end:
            row = find_activity_receipt(page, req['action'], receipt)
            if row:
                break
            page.wait_for_timeout(300)
        if not row:
            return None
    finally:
        page.locator('#reader-close').click()
    label = focus_owned_target(page, account, target)
    try:
        if target['kind'] != 'reservoirs':
            page.wait_for_function("""t=>{
              const view=__b2zExperience.visible;
              const entity=(t.kind==='cannons'?view.cannons:view.deflectors).get(t.entry);
              return entity?.cell===t.cell && __b2zCamera.cellPoint(t.cell).visible &&
                     (t.kind==='cannons'?entity.account===document.querySelector('#account-name').textContent:
                        entity.orientation===t.orientation)
            }""",arg=target,timeout=10000)
        # The runner can publish a later authenticated boundary while the
        # activity reader is open. Pin it once for both sides of this frame.
        current = capture_reference(req, json.loads((out/'request.json').read_text()))
        after = capture_attempt(out, pid, lambda: page.evaluate(OBSERVE), page.screenshot,
            lambda s: matches(s, current, account) and s['rendered_logical_time'] >= logical)
        if not after:
            return None
        if errors or navigation != [origin]:
            raise RuntimeError('Browser navigation or request boundary violated')
        cannon = target['entry'] if target['kind']=='cannons' else None
        return {**after,'version':'b2z-pilot-browser-4','plan_id':pid,'status':'PASS',
                'navigations_after_initial':0,'page_errors':[],'cannon':cannon,
                'visible_cannon_ids':[cannon] if cannon is not None else [],
                'target':target,'selection':label,'activity':row,'at_ms':int(time.time()*1000)}
    finally:
        page.locator('#close-panel').click()


def serve(browser, out, players, ignored, deadline, *, origin=ORIGIN, network='ic', backend=BACKEND):
    if (origin, network, backend) != (ORIGIN, 'ic', BACKEND):
        if network != 'pocketic-local' or not re.fullmatch(r'http://127[.]0[.]0[.]1:[0-9]+/', origin):
            raise ValueError('Explicit loopback PocketIC witness required')
    def matches(sample, reference, account):
        return matched(sample, reference, account, network=network, backend=backend)

    # Keep only the active player's page alive. Each switch uses a fresh,
    # isolated context to avoid cross-account state and ten idle pollers.
    page = active = plan = done = last_pose = None
    errors, navigation = [], []
    request = out/'request.json'
    last_check, last_key = 0, None
    try:
        while time.monotonic() < deadline and not (out.parent/'browser-stop').exists():
            if not request.exists():
                time.sleep(.5)
                continue
            r = json.loads(request.read_text())
            pid = r['plan_id']
            if not re.fullmatch('[0-9a-f]{64}',pid) or players.get(r['player']) != r['account']:
                raise ValueError('Unregistered player or invalid plan ID')
            if pid in (ignored, done) or (r['phase']=='sample' and time.time()*1000 >= r['until']):
                if page:
                    page.context.close()
                    page = active = None
                time.sleep(.5)
                continue
            if active != r['account'] or plan != pid:
                plan = None
            if plan is None and r['phase'] not in ('warm','before','sample'):
                raise RuntimeError('No continuous pre-dispatch browser witness for this plan')
            if active != r['account']:
                if page:
                    page.context.close()
                errors, navigation = [], []
                active = r['account']
                page = open_player(browser, active, errors, navigation, origin)
            if errors or navigation != [origin]:
                raise RuntimeError('Browser navigation or request boundary violated')
            observation = page.evaluate(BOARD if r['phase']=='sample' else OBSERVE)
            sample = observation['sample']
            diag = observation['diagnostic']
            key = (pid, r['phase'], bool(sample), diag.get('head'), diag.get('kind'), diag.get('pending'))
            if key != last_key or time.monotonic() - last_check >= 30:
                write(out,'status.json',dict(plan_id=pid,**observation,at_ms=diag['at_ms']))
                with (out/'observations.jsonl').open('a') as trace:
                    print(json.dumps(dict(plan_id=pid,phase=r['phase'],**diag), allow_nan=False), file=trace)
                last_check, last_key = time.monotonic(), key
            if r['phase'] == 'sample':
                # The observer cross-checks this frame against its verified
                # history. The frame never enters the payment handshake.
                pose = (pid, sample['pose']) if sample and sample.get('pose') else None
                stable = pose and pose == last_pose
                last_pose = pose
                if stable and sample['account']==active and sample['network']==network and sample['canister']==backend:
                    frame = capture_attempt(out, pid, lambda: page.evaluate(BOARD), page.screenshot,
                        lambda s: matches(s,sample,active) and s.get('pose')==sample['pose'])
                    if frame and not errors and navigation == [origin]:
                        write(out,pid+'.json',dict(kind='board_sample',plan_id=pid,
                              **frame,at_ms=int(time.time()*1000)))
                        done = pid
                page.wait_for_timeout(500)
                continue
            if r['phase'] == 'warm':
                if sample and sample['account']==active and sample['canister']==backend and sample['network']==network:
                    write(out,'connected.json',dict(plan_id=pid,**sample,at_ms=int(time.time()*1000)))
                page.wait_for_timeout(500)
                continue
            if plan != pid and matches(sample,r['reference'],active):
                sample = capture_attempt(out, pid+'-before', lambda: page.evaluate(OBSERVE),
                    page.screenshot, lambda s: matches(s, r['reference'], active))
                if sample and not errors and navigation == [origin]:
                    plan = pid
                    write(out,'ready.json',dict(plan_id=pid,**sample,at_ms=int(time.time()*1000)))
            if plan == pid and r.get('receipt') and r.get('target'):
                proof = observe_outcome(page,r,out,errors,navigation,origin,matches)
                if proof:
                    write(out,pid+'.json',proof)
                    done = pid
            page.wait_for_timeout(500)
    except BaseException as error:
        write(out,'failure.json',dict(plan_id=plan,error=repr(error),page_errors=errors,navigations=len(navigation)))
        if page and not page.is_closed():
            page.screenshot(path=str(out/'failure.png'))
        raise
    finally:
        if page:
            page.context.close()
        write(out,'final.json',dict(last_plan=plan,last_observed=done,page_errors=errors))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--directory',type=Path,required=True)
    parser.add_argument('--players',type=Path,default=Path('config/agents/players.public.json'))
    parser.add_argument('--skip-existing-request',action='store_true')
    parser.add_argument('--hours',type=int,choices=range(1,169),metavar='1..168',default=8)
    args = parser.parse_args()
    os.umask(0o077)
    args.directory.mkdir(parents=True,exist_ok=True)
    rows = json.loads(args.players.read_text())['players']
    players = {r['alias']:r['account_identifier'] for r in rows}
    if len(players)!=len(rows) or len(set(players.values()))!=len(rows) or not all(
            re.fullmatch('[0-9a-f]{64}',a) for a in players.values()):
        raise ValueError('Invalid public player bindings')
    request = args.directory/'request.json'
    ignored = json.loads(request.read_text())['plan_id'] if args.skip_existing_request and request.exists() else None
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True,chromium_sandbox=True)
        try:
            serve(browser,args.directory,players,ignored,time.monotonic()+args.hours*3600)
        finally:
            browser.close()


if __name__ == '__main__':
    main()
