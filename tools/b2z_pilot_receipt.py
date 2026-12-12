"""Compare an actual public receipt row with an independently authenticated receipt."""

LIVE = """()=>{
    const e=globalThis.__b2zExperience, s=e?.session, l=globalThis.__dtrLive;
    const a=s?.deliveryDiagnostics?.acceptedHeads.at(-1);
    if(!l?.connected || !s?.ready || s.pendingAuthorityHead!=null || !e.status?.canPrepare ||
       !a || a.root!==s.sequence.last?.root_hash || a.root!==s.root || document.hidden) return null;
    // Rendered status describes the last frame. Recheck both clocks at the
    // actual sample, including warm-up and both sides of a screenshot.
    const now=performance.now();
    if(s.error || s.statusFailureKind==='verification' || s.freshnessRoot!==a.root ||
       !Number.isFinite(s.operationalAt) || now<s.operationalAt || now-s.operationalAt>=15000 ||
       !Number.isFinite(s.certifiedAt) || now<s.certifiedAt || !Number.isFinite(s.certificateAgeMs) ||
       typeof s.certificateTimeNs!=='string' || !/^[0-9]{1,20}$/.test(s.certificateTimeNs)) return null;
    const wallAge=Date.now()-Number(BigInt(s.certificateTimeNs)/1000000n);
    if(Math.max(wallAge,now-s.certifiedAt+Math.max(0,s.certificateAgeMs))>=30000) return null;
    return {head:a.head,root:a.root,epoch:a.epoch,network:a.network,canister:a.canister,
            source_id:a.identity.source_id,config_hash:a.identity.config_hash,
            account:document.querySelector('#account-name').textContent,
            rendered_logical_time:l.playback?.consumed_ticks??-1,
            resyncs:l.resyncs,delivery_failures:l.delivery.failures};
}"""


def number(v):
    return int(v["$integer"]) if isinstance(v, dict) else int(v)

def receipt_row_matches(columns, reason, kind, receipt):
    if len(columns) != 4 or columns[0] != str(number(receipt["position"])) or columns[1] != receipt["account"]:
        return False
    if reason != receipt["reason"] or kind != receipt.get("kind", ""):
        return False
    if receipt.get("status") not in ("applied", "partially_applied"):
        return False
    text = columns[2]
    if "actual_quantity" in receipt:
        expected = receipt["status"].replace("_", " ")
        return text.startswith(expected + " · ") and f'{receipt["actual_quantity"]}/{receipt["requested_quantity"]} balls' in text
    return receipt["reason"] == "ACCEPTED" and text == "Accepted"


def activity_row_matches(row, action, receipt):
    """Match the public request and rendered outcome to an independent receipt."""
    if len(action) != 1 or receipt.get('reason') != 'ACCEPTED':
        return False
    key, fields = next(iter(action.items()))
    expected = {
        'New': ('purchase_completed', 'Build Cannon'),
        'Fire': ('purchase_completed', f"Fire Cannon #{fields.get('cannon')}"),
        'Move': ('cannon_moved', f"Move Cannon #{fields.get('cannon')}"),
        'BuildDiverter': ('deflector_built', 'Build Diverter'),
        'MoveDiverter': ('deflector_moved', f"Move Diverter #{fields.get('id')}"),
        'ReorientDiverter': ('deflector_reoriented', f"Turn Diverter #{fields.get('id')} {fields.get('direction')}"),
        'BuildReservoir': ('reservoir_built', 'Build Reservoir'),
    }.get(key)
    if not expected or receipt.get('kind') != expected[0]:
        return False
    if 'cannon' in fields and receipt.get('cannon') != fields['cannon']:
        return False
    if 'id' in fields and receipt.get('structure', {}).get('id') != fields['id']:
        return False
    if key == 'BuildReservoir' and receipt.get('cell') != fields['cell']:
        return False
    if key == 'Move' and receipt.get('after') != fields['cell']:
        return False
    if key in ('MoveDiverter', 'BuildDiverter') and receipt.get('structure', {}).get('cell') != fields['cell']:
        return False
    if 'direction' in fields:
        orientation = {'N': 'NW', 'E': 'NE', 'S': 'SE', 'W': 'SW'}.get(fields['direction'])
        if not orientation or receipt.get('structure', {}).get('orientation') != orientation:
            return False
    account = receipt['account']
    status = {'applied': 'Applied', 'partially_applied': 'Partially applied'}.get(receipt.get('status'))
    if not status:
        return False
    if key in ('New', 'Fire'):
        if fields.get('quantity') != receipt.get('requested_quantity') or not receipt.get('actual_quantity'):
            return False
        status += f" · {receipt['actual_quantity']} launched"
    return (row.get('account') == account
            and row.get('label') == f'{account[:6]}…{account[-6:]} · {expected[1]}'
            and row.get('stamp', '').endswith(f" · Block {number(receipt['position'])}")
            and row.get('outcome') == status)


def find_activity_receipt(page, action, receipt):
    rows = page.locator('#activity-list li').evaluate_all("""nodes=>nodes.map(n=>({
        stamp:n.querySelector('small')?.textContent,
        account:n.querySelector('strong')?.title,
        label:n.querySelector('strong')?.textContent,
        outcome:n.querySelector('span')?.textContent,
    }))""")
    found = [row for row in rows if activity_row_matches(row, action, receipt)]
    if len(found) > 1:
        raise ValueError('Duplicate rendered receipt')
    return found[0] if found else None


def focus_owned_target(page, account, target):
    """Navigate the declared account's roster without copying or sending a payment."""
    from playwright.sync_api import expect
    expect(page.locator('#account-name')).to_have_text(account)
    kind = target['kind']
    entry = number(target['entry'])
    launcher, prefix = {
        'cannons': ('centre-cannon', 'Cannon #'),
        'diverters': ('diverter-launcher', 'Diverter #'),
        'reservoirs': ('reservoir-launcher', 'Reservoir near tile '),
    }[kind]
    title = f'{prefix}{entry}'
    button = page.locator('#'+launcher)
    # Only a single owned Cannon has direct navigation. Never infer that
    # shortcut from a missing roster or from a timed-out row assertion.
    direct = kind == 'cannons' and button.get_attribute('aria-label') == 'My cannon'
    button.click()
    if direct:
        label = 'My cannon'
        expect(page.locator('#own-cannons')).to_be_hidden()
    else:
        row = page.locator(f'#own-{kind} button[data-entry="{entry}"]')
        expect(row).to_be_visible()
        if kind == 'reservoirs':
            owned, total = target['owned'], target['total']
            detail = (f"{owned} owned tile{'s' if owned != 1 else ''}" if owned == total
                      else f'You own {owned} of {total} tiles')
            expect(row).to_have_accessible_name(f'{title} · {detail}')
        elif kind == 'diverters':
            direction = {'NW':'N', 'NE':'E', 'SE':'S', 'SW':'W'}[target['orientation']]
            expect(row).to_have_accessible_name(f'{title} · Facing {direction}')
        else:
            expect(row.locator('strong')).to_have_text(f'#{entry}')
        label = row.get_attribute('aria-label')
        row.click()
    expect(page.locator('#panel-title')).to_have_text(title)
    expect(page.locator('#panel-title')).to_be_visible()
    if kind == 'reservoirs':
        expect(page.locator('#reservoir-inspection')).to_have_text(detail)
    expect(page.locator('#account-name')).to_have_text(account)
    return {'title': title, 'label': label}


BACKEND = 's5ir5-gqaaa-aaaas-amyna-cai'


def matched(sample, reference, account, *, network='ic', backend=BACKEND):
    return bool(sample and sample.get('account') == account
                and sample.get('network') == reference['network'] == network
                and sample.get('canister') == reference['canister'] == backend
                and sample['head'] == str(number(reference['head']))
                and all(sample[k] == reference[k] for k in ('root','epoch','source_id','config_hash')))


def capture_reference(request, latest):
    """Follow only the runner's verified advances for this same receipt and target."""
    old, new = request['reference'], latest['reference']
    if request['phase'] != 'after' or {**latest, 'reference': old} != request:
        raise ValueError('Presentation request changed during navigation')
    if new == old:
        return old
    fixed = ('network', 'canister', 'epoch', 'epoch_index', 'source_id',
             'config_hash', 'rules_hash', 'schema_hash')
    if (any(new[k] != old[k] for k in fixed)
            or number(new['head']) <= number(old['head'])
            or number(new['logical_time']) < number(old['logical_time'])
            or number(new['source_cursor']) < number(old['source_cursor'])):
        raise ValueError('Conflicting presentation boundary')
    return new


def capture_attempt(out, name, observe, screenshot, accepts):
    """Keep failed browser observations separate from publishable witness images."""
    import json
    import time

    before = observe()
    image = screenshot()
    after = observe()
    if accepts(before['sample']) and accepts(after['sample']):
        (out / (name + '.png')).write_bytes(image)
        return after['sample']
    stem = f'{name}-unverified-{time.time_ns()}'
    with (out / (stem + '.png')).open('xb') as capture:
        capture.write(image)
    with (out / (stem + '.json')).open('x') as record:
        json.dump({'before': before, 'after': after}, record, allow_nan=False)
    return None
