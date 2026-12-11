"""Disposable Rules20 emitter, orientation, destination and removal transitions."""
import argparse
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright,expect
import functools,json,threading
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("fixture",type=Path)
parser.add_argument("output",type=Path)
args=parser.parse_args()
args.output.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(SimpleHTTPRequestHandler,directory=args.fixture))
threading.Thread(target=server.serve_forever,daemon=True).start()
report={}
def save(k,v):
 report[k]=v;(args.output/'transitions.json').write_text(json.dumps(report,indent=2))
with sync_playwright() as pw:
 b=pw.chromium.launch(headless=True,chromium_sandbox=True);p=b.new_page(viewport={'width':1100,'height':750},reduced_motion='reduce')
 p.set_default_timeout(7000);p.goto(f'http://localhost:{server.server_port}/?case=fieldGuide&rules20')
 p.wait_for_function('()=>!!window.fixture')
 p.locator('#join-action').click();p.locator('#sending-account').fill(p.evaluate('fixture.world().cannons[0].account'));p.locator('#identity-save').click()
 p.wait_for_function("()=>document.querySelector('#workspace').hidden")
 p.evaluate("fixture.select(1)")
 p.locator('#move-action').click();assert p.evaluate('fixture.choose(996004)')
 def ready():return p.evaluate('!!fixture.paymentTestArcade.paymentInstructions()')
 assert ready()
 p.evaluate("fixture.publish('fieldGuide','occupied',true);fixture.draw()")
 assert not ready() and p.evaluate('fixture.proposal().cell')==996004
 p.evaluate("fixture.publish('fieldGuide','initial',true);fixture.draw()")
 assert ready()
 p.evaluate("fixture.select(2);fixture.select(1)")
 p.locator('#move-action').click()
 assert p.evaluate('fixture.proposal().cell')==996004 and ready()
 save('invalidated_destination_and_draft',True)
 p.evaluate("fixture.publish('fieldGuide','landlocked',true);fixture.select(1)")
 assert p.locator('#move-action').is_disabled()
 p.wait_for_function('()=>fixture.destinations().ready',timeout=60000)
 assert p.evaluate('fixture.destinations().cell') is None
 expect(p.locator('#inspect-note')).to_have_text('No owned destination clears other structures and enemy territory.')
 expect(p.locator('#inspect-note')).to_be_visible()
 p.evaluate("fixture.select(2);fixture.publish('fieldGuide','initial',true);fixture.select(1)")
 p.wait_for_function('()=>fixture.destinations().ready && fixture.destinations().cell===999')
 save('exhausted_search_and_source_switch',True)
 p.keyboard.press('Escape')
 clockwise={'NW':('NE','N','E'),'NE':('SE','E','S'),'SE':('SW','S','W'),'SW':('NW','W','N')}
 for direction,(proposed,current_label,proposed_label) in clockwise.items():
  p.reload();p.wait_for_function('()=>!!window.fixture')
  p.evaluate("d=>{fixture.publish('fieldGuide',d,true);fixture.paymentTestArcade.selectDeflector(1);fixture.pose(fixture.world().deflectors[0].cell,48)}",direction)
  expect(p.locator(f'[data-deflector-orientation="{direction}"]')).to_be_disabled()
  expect(p.locator(f'[data-deflector-orientation="{proposed}"]')).to_have_attribute('aria-pressed','true')
  expect(p.locator('#action-prompt')).to_have_text(f'Current {current_label} · Proposed {proposed_label}')
  expect(p.locator('#text-memo')).to_have_text(f'DROT 1 {proposed_label}')
  assert ready()
 save('all_four_fresh_reorientations',True)
 p.keyboard.press('Escape')
 def revision():
  return p.evaluate("()=>{const s=fixture.summary().stats;return [s.seam_revision,s.seam_requested_upload_bytes,s.terrain_revision]}")
 p.evaluate("fixture.publish('fieldGuide','initial',true);fixture.draw()")
 initial=revision()
 for q in range(4):
  p.evaluate('q=>fixture.pose(2,35+q,q)',q)
  assert revision()==initial
 transitions=[initial]
 for phase in ['moved','recoloured','retired','initial']:
  p.evaluate("phase=>{fixture.publish('fieldGuide',phase,true);fixture.draw()}",phase)
  transitions.append(revision())
 assert all(a[0]<z[0] and a[1]<z[1] for a,z in zip(transitions,transitions[1:]))
 save('four_orientations_unchanged_uploads_and_changed_emitters',transitions)
 p.evaluate("fixture.select(2);fixture.publish('fieldGuide','retired',true);fixture.draw()")
 assert p.evaluate('fixture.summary().selected') is None
 expect(p.locator('#roster-note')).to_contain_text('no longer present')
 save('removed_cannon',True)
 b.close()
