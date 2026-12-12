import unittest
from b2z_pilot_receipt import BACKEND, activity_row_matches, matched, receipt_row_matches

class LiveWitness(unittest.TestCase):
    def test_rendered_ready_between_frames_is_insufficient(self):
        from pathlib import Path
        import subprocess
        from b2z_pilot_receipt import LIVE
        from b2z_pilot_browser import BOARD

        # Execute the same synchronous predicate used before and after a capture.
        subprocess.run(["node", "--input-type=module"], check=True, text=True,
            cwd=Path(__file__).resolve().parents[1], input="""
import assert from 'node:assert/strict';
import {freshObservation} from './apps/b2z-observer/warm-return.mjs';
const document={hidden:false,querySelector:()=>({textContent:'player'})};
const live=""" + LIVE + """;
const board=""" + BOARD + """;
const s={ready:true,root:'root',freshnessRoot:'root',sequence:{last:{root_hash:'root'}},
  deliveryDiagnostics:{acceptedHeads:[{root:'root',head:'15',identity:{}}]},
  certificateTimeNs:'1797031429274521474',certificateAgeMs:25626,certifiedAt:0,operationalAt:3000};
globalThis.__b2zExperience={session:s,status:{canPrepare:true}};
globalThis.__dtrLive={connected:true,delivery:{}};
let now=4373, wall=1797031459273;
globalThis.performance={now:()=>now};
Date.now=()=>wall;
function check(expected){
  assert.equal(freshObservation(s,now,wall),expected);
  assert.equal(Boolean(live()),expected);
}
check(true);
globalThis.__b2zCamera={x:2,y:3,scale:48,angle:0,cellPoint:cell=>({sx:cell,sy:5,visible:true})};
globalThis.__b2zExperience.visible={cannons:new Map([
 [3,{account:'player',id:3,cell:81}],[4,{account:'other',id:4,cell:27}]])};
const sample=board().sample;
assert.deepEqual(sample.pose,[2,3,48,0]);
assert.deepEqual(sample.displayed_cannons,[{id:3,cell:81,sx:81,sy:5,visible:true}]);
assert.equal(live().pose,undefined);
now=4374;check(false);assert.equal(board().sample,null);
now=4373;wall++;check(false);
now=4463.1;wall=1797031459363;check(false);
now=4373;wall=1797031459273;check(true);
for (const changes of [{pendingAuthorityHead:16n},{freshnessRoot:'other'},
  {certificateTimeNs:undefined},{certifiedAt:now+1},{operationalAt:now-15000},
  {operationalAt:undefined},{operationalAt:now+1},{statusFailureKind:'verification'}]){
  globalThis.__b2zExperience.session={...s,...changes};
  assert.equal(live(),null,JSON.stringify(changes,(_,v)=>String(v)));
}
globalThis.__b2zExperience.session=s;
globalThis.__b2zExperience.status.canPrepare=false;
assert.equal(live(),null);
""")


class ReceiptRows(unittest.TestCase):
    def test_move_accepted_is_not_purchase_applied(self):
        r={"position":{"$integer":"123"},"account":"fixture","kind":"cannon_moved","reason":"ACCEPTED","status":"applied"}
        row=["123","fixture","Accepted","Moved cannon"]
        self.assertTrue(receipt_row_matches(row,"ACCEPTED","cannon_moved",r))
        self.assertFalse(receipt_row_matches(["124",*row[1:]],"ACCEPTED","cannon_moved",r))
        self.assertFalse(receipt_row_matches(row,"WRONG_OWNER","cannon_moved",r))
        self.assertFalse(receipt_row_matches(row,"ACCEPTED","purchase_completed",r))
        self.assertFalse(receipt_row_matches(row,"ACCEPTED","cannon_moved",{**r,"status":"rejected"}))
    def test_purchase_keeps_quantity_and_status_assertions(self):
        r={"position":123,"account":"fixture","kind":"purchase_completed","reason":"ACCEPTED","status":"partially_applied","actual_quantity":1,"requested_quantity":2}
        row=["123","fixture","partially applied · 1/2 balls · used 0.1 ICP","purchase_completed"]
        self.assertTrue(receipt_row_matches(row,"ACCEPTED","purchase_completed",r))
        self.assertFalse(receipt_row_matches([*row[:2],"applied · 2/2 balls",row[3]],"ACCEPTED","purchase_completed",r))
        self.assertFalse(receipt_row_matches([row[0],"other",*row[2:]],"ACCEPTED","purchase_completed",r))

    def test_activity_matches_block_actor_action_and_result(self):
        purchase = dict(requested_quantity=3, actual_quantity=2, status="partially_applied")
        structure = dict(id=2, cell=10, orientation="SE")
        cases = [
            ("New", dict(quantity=3, angle=40, cell=None), "Build Cannon", "purchase_completed", purchase),
            ("Fire", dict(quantity=3, angle=40, cannon=1), "Fire Cannon #1", "purchase_completed", dict(purchase, cannon=1)),
            ("Move", dict(cannon=1, cell=10), "Move Cannon #1", "cannon_moved", dict(cannon=1, after=10)),
            ("BuildDiverter", dict(cell=10, direction="S"), "Build Diverter", "deflector_built", dict(structure=structure)),
            ("MoveDiverter", dict(cell=10, id=2), "Move Diverter #2", "deflector_moved", dict(structure=structure)),
            ("ReorientDiverter", dict(id=2, direction="S"), "Turn Diverter #2 S", "deflector_reoriented", dict(structure=structure)),
            ("BuildReservoir", dict(cell=10), "Build Reservoir", "reservoir_built", dict(cell=10)),
        ]
        for key, fields, label, kind, extra in cases:
            with self.subTest(key=key):
                receipt = dict(position={"$integer":"88"}, account="abcdef000000123456",
                               kind=kind, reason="ACCEPTED", status="applied")
                receipt.update(extra)
                row = dict(account=receipt["account"], label="abcdef…123456 · "+label,
                           stamp="Today · Block 88", outcome="Partially applied · 2 launched" if "quantity" in fields else "Applied")
                self.assertTrue(activity_row_matches(row, {key: fields}, receipt))
                for changed in (dict(account="other"), dict(stamp="Today · Block 89"), dict(outcome="Pending")):
                    self.assertFalse(activity_row_matches({**row, **changed}, {key: fields}, receipt))
                for field, value in [("direction","W"), ("quantity",2), ("cell",11), ("id",3), ("cannon",2)]:
                    if fields.get(field) is not None:
                        self.assertFalse(activity_row_matches(row, {key: {**fields, field:value}}, receipt))

    def test_browser_requires_exact_player_and_verified_boundary(self):
        reference = dict(network='ic',canister=BACKEND,head={'$integer':'9007199254740993'},
                         root='root',epoch='transition',source_id='source',config_hash='config')
        sample = {**reference,'account':'player','head':'9007199254740993'}
        self.assertTrue(matched(sample,reference,'player'))
        self.assertFalse(matched(None,reference,'player'))
        for field in sample:
            with self.subTest(field=field):
                self.assertFalse(matched({**sample,field:'other'},reference,'player'))
        self.assertFalse(matched({**sample,'canister':'other'},{**reference,'canister':'other'},'player'))

    def test_explicit_pocketic_identity_never_satisfies_production_witness(self):
        reference = dict(network='pocketic-local', canister='local', head=12,
                         root='root', epoch='e', source_id='s', config_hash='c')
        sample = {**reference, 'account':'player', 'head':'12'}
        self.assertFalse(matched(sample, reference, 'player'))
        self.assertTrue(matched(sample, reference, 'player', network='pocketic-local', backend='local'))
        self.assertFalse(matched(sample, reference, 'player', network='pocketic-local', backend='other'))

    def test_reader_may_span_verified_advance_for_same_receipt_only(self):
        from b2z_pilot_receipt import capture_reference
        old = dict(network='ic', canister=BACKEND, epoch='e', epoch_index=5,
                   source_id='s', config_hash='c', rules_hash='r', schema_hash='v',
                   head=22, root='old', logical_time=17533, source_cursor=20)
        new = dict(old, head={'$integer': '23'}, root='new', logical_time=17534)
        request = dict(phase='after', reference=old, plan_id='plan', account='a',
                       player='p', block_index=19, action={'New': {}},
                       receipt={'position': 19}, target={'entry': 6})
        latest = dict(request, reference=new)
        self.assertEqual(capture_reference(request, request), old)
        self.assertEqual(capture_reference(request, latest), new)
        for field in request.keys() - {'reference'}:
            with self.subTest(field=field), self.assertRaises(ValueError):
                capture_reference(request, {**latest, field: None})
        before = dict(request, phase='before')
        with self.assertRaises(ValueError):
            capture_reference(before, before)
        for field, value in dict(network='other', canister='other', epoch='other',
                                 epoch_index=6, source_id='other', config_hash='other',
                                 rules_hash='other', schema_hash='other', head=22,
                                 logical_time=17532, source_cursor=19).items():
            with self.subTest(field=field), self.assertRaises(ValueError):
                capture_reference(request, dict(latest, reference={**new, field:value}))
        with self.assertRaises(ValueError):
            capture_reference(latest, request)

    def test_capture_preserves_interrupted_attempts_before_and_after_the_frame(self):
        import json
        from pathlib import Path
        from tempfile import TemporaryDirectory
        from b2z_pilot_receipt import capture_attempt
        ready = {'sample': {'root': 'a'}, 'diagnostic': {'can_prepare': True}}
        delayed = {'sample': None, 'diagnostic': {'can_prepare': False}}
        advanced = {'sample': {'root': 'b'}}
        with TemporaryDirectory() as folder:
            out = Path(folder)
            def capture(first, last, image):
                observations = iter([first, last])
                return capture_attempt(out, 'plan', lambda: next(observations), lambda: image,
                                       lambda sample: sample == ready['sample'])
            for first, last in ((ready, delayed), (delayed, ready), (ready, advanced)):
                self.assertIsNone(capture(first, last, b'interrupted'))
                self.assertFalse((out / 'plan.png').exists())
            self.assertEqual(capture(ready, ready, b'valid'), ready['sample'])
            self.assertEqual((out / 'plan.png').read_bytes(), b'valid')
            records = list(out.glob('plan-unverified-*.json'))
            self.assertEqual(len(records), 3)
            self.assertIn({'before': ready, 'after': delayed},
                          [json.loads(r.read_text()) for r in records])
            for r in records:
                self.assertEqual(r.with_suffix('.png').read_bytes(), b'interrupted')


class BrowserContinuity(unittest.TestCase):
    def test_a_switched_context_cannot_finish_the_previous_page_witness(self):
        import json
        import time
        from pathlib import Path
        from tempfile import TemporaryDirectory
        from unittest.mock import Mock, patch
        import b2z_pilot_browser as pilot

        with TemporaryDirectory() as directory:
            out = Path(directory)
            request = out/'request.json'
            def send(pid, phase, account):
                request.write_text(json.dumps(dict(plan_id=pid*64,phase=phase,
                    player=account,account=account,reference={})))

            send('a','before','first')
            def open_page(browser, account, errors, navigation, origin):
                navigation.append(origin)
                page = Mock()
                page.evaluate.return_value = dict(sample=None, diagnostic=dict(at_ms=0))
                if account == 'first':
                    page.wait_for_timeout.side_effect = lambda _: send('b','warm','second')
                else:
                    page.wait_for_timeout.side_effect = lambda _: send('a','after','first')
                return page

            with patch.object(pilot,'open_player',side_effect=open_page) as opened, \
                 patch.object(pilot,'matched',return_value=True), \
                 patch.object(pilot,'capture_attempt',return_value={'head':'1'}):
                with self.assertRaisesRegex(RuntimeError,'continuous pre-dispatch'):
                    pilot.serve(None,out,{'first':'first','second':'second'},None,time.monotonic()+1)
                self.assertEqual(opened.call_count,2)


if __name__ == "__main__": unittest.main()
