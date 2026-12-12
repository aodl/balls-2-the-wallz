#!/usr/bin/env python3
"""Actual Chromium renderer and controls with synthetic canonical Schema7 data."""
from field_guide_browser import field_guide_routes, choose_chapter
from human_input import open_account
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from math import dist
from pathlib import Path
import subprocess
from threading import Thread

from playwright.sync_api import TimeoutError as PlaywrightTimeout, expect, sync_playwright
from interaction_polish_browser import point, board_point, compass_and_turret, movement, natural_move_pan, rotate_to, scene, tile_cases
from floating_aim_browser import fire_gestures, scout_hover
from fluid_playability_browser import settled_panel

ROOT = Path(__file__).resolve().parents[1]
p = argparse.ArgumentParser(description=__doc__)
p.add_argument("--output", type=Path, required=True)
p.add_argument("--interaction-polish", action="store_true")
p.add_argument("--economy-only", action="store_true")
p.add_argument("--tactical-only", action="store_true")
p.add_argument("--visual-refinement", action="store_true")
p.add_argument("--video", action="store_true")
p.add_argument("--reservoir-only", action="store_true")
p.add_argument("--floating-aim", action="store_true")
p.add_argument("--reference", type=Path, help="optional Rules14 checkout for matching before captures")
args = p.parse_args()
out = args.output.resolve()
out.mkdir(parents=True, exist_ok=False)
subprocess.run(["node", "tools/fixtures/prepare-playability-actions.mjs", str(out / "fixture.json")], cwd=ROOT, check=True)


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def prepare(src, dest):
    dest.mkdir()
    (dest / "fixture.json").write_bytes((out / "fixture.json").read_bytes())
    fixture = (ROOT / "tools/fixtures/playability-action-browser.mjs").read_text()
    # The same fixture runs the actual source checkout, including the original
    # renderer and stylesheet when taking a before comparison.
    if src != ROOT:
        fixture = fixture.replace("../../apps/", str(src / "apps") + "/").replace("../../packages/", str(src / "packages") + "/")
    local = dest / "entry.mjs"
    if src == ROOT:
        fixture = fixture.replace("../../apps/", str(ROOT / "apps") + "/").replace("../../packages/", str(ROOT / "packages") + "/")
    local.write_text(fixture)
    subprocess.run([str(ROOT / "node_modules/.bin/esbuild"), str(local), "--bundle", "--platform=browser",
                    "--format=esm", "--outfile=" + str(dest / "fixture.mjs")], cwd=ROOT, check=True)
    local.unlink()
    app = src / "apps/b2z-observer"
    (dest / "index.html").write_text((app / "index.html").read_text().replace('src="./app.mjs"', 'src="./fixture.mjs"'))
    (dest / "cursors").mkdir()
    for name in ["style.css", "balls-to-the-wallz-b2z-wordmark.svg", "cursors/reticle.svg"]:
        (dest / name).write_bytes((app / name).read_bytes())


brand = "balls-to-the-wallz-b2z-wordmark.svg"
(out / brand).write_bytes((ROOT / "apps/b2z-observer" / brand).read_bytes())
prepare(ROOT, out / "after")
if args.reference:
    prepare(args.reference.resolve(), out / "before")
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=out))
thread = Thread(target=server.serve_forever, daemon=True)
thread.start()
url = f"http://localhost:{server.server_port}"


def settle(page, quarter):
    page.wait_for_function("""q=>fixture.camera.quarter===q&&!fixture.shell.controller.rotation""", arg=quarter)


def screen(page, filename):
    page.screenshot(path=out / (filename + ".png"), animations="disabled")


def declare(page):
    account = page.evaluate("fixture.world().cannons[0].account")
    page.locator("#join-action").click()
    page.locator("#sending-account").fill(account)
    page.locator("#identity-save").click()
    page.wait_for_function("()=>document.getElementById('workspace').hidden")
    page.evaluate("fixture.cycles()")


def rotated_pinch(page, context):
    point = page.evaluate("""()=>{
        fixture.shell.controller.cancel();
        const c=fixture.camera,origin=c.cellPoint(fixture.aim().cannon.cell);
        c.pan(174-origin.sx,124-origin.sy);fixture.draw();
        const r=document.getElementById('aim-handle').getBoundingClientRect();
        return [r.x+r.width/2,r.y+r.height/2];
    }""")
    x,y = point
    assert page.evaluate("([x,y])=>document.elementFromPoint(x,y)?.id==='aim-handle'", point), point
    cdp = context.new_cdp_session(page)
    initial = page.evaluate("fixture.proposal().degrees")
    def touches(kind, *points):
        cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [
            {"id":i,"x":px,"y":py} for i,px,py in points
        ]})
    touches("touchStart",(1,x,y))
    touches("touchMove",(1,x-13,y+10))
    page.wait_for_function("angle=>fixture.proposal().degrees!==angle", arg=initial)
    x,y=x-13,y+10
    state = page.evaluate("""([x,y])=>{
        const candidates=[[x-84,y],[x+84,y],[x,y+84],[x,y-84]];
        const second=candidates.find(([xx,yy])=>xx>24&&xx<296&&yy>24&&yy<616&&document.elementFromPoint(xx,yy)?.id==='board');
        return {second,angle:fixture.proposal().degrees,scale:fixture.camera.scale};
    }""",[x,y])
    assert state.get("second"), state
    xx,yy = state["second"]
    dx,dy = (xx-x)/7,(yy-y)/7
    touches("touchStart",(1,x,y),(2,xx,yy))
    touches("touchMove",(1,x-dx,y-dy),(2,xx+dx,yy+dy))
    touches("touchEnd")
    page.wait_for_function("scale=>fixture.camera.scale>scale", arg=state["scale"])
    assert page.evaluate("fixture.proposal().degrees") == state["angle"]
    assert page.evaluate("fixture.camera.quarter") == 1
    assert page.locator("#quantity-controls").is_visible()
    return {"quarter":1,"native_touch":True,"draft_heading":state["angle"]}


def test(browser, variant, width, height, reduced=False):
    ctx = browser.new_context(viewport={"width": width, "height": height}, has_touch=width <= 390,
                              reduced_motion="reduce" if reduced else "no-preference")
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"{url}/{variant}/?case=orbit&orbit")
    page.wait_for_function("()=>Boolean(globalThis.fixture)")
    declare(page)
    page.wait_for_function("()=>document.querySelector('.brand img').naturalWidth===1711")
    pose = page.evaluate("""()=>{
        // Own the scripted composition before setting its camera, even if
        // the returning player's first navigation frame has not fired yet.
        document.dispatchEvent(new CustomEvent('b2z-entry-cancel'));
        fixture.shell.controller.cancel();
        fixture.camera.scale=innerWidth>700?68:40;
        fixture.camera.centre(7.5,4.5);fixture.draw();
        return fixture.summary().camera;
    }""")
    assert pose == [7.5, 4.5, 68 if width > 700 else 40], pose
    measures = []
    pinch = None
    for quarter, letter in enumerate("NESW"):
        rotate_to(page,quarter,legacy=variant=="before")
        button=page.locator("[data-board-quarter='0']")
        after = page.evaluate("fixture.summary().camera")
        assert after == pose, (pose, after)
        if variant == "after":
            assert button.is_disabled()
            assert button.get_attribute("aria-pressed") == "true"
            positions = page.evaluate("""()=>[...document.querySelectorAll('#board-compass button')].map(b=>{
                const r=b.getBoundingClientRect();return [Number(b.dataset.compassSlot),r.x+r.width/2,r.y+r.height/2,r.width,r.height];
            }).sort((a,b)=>a[0]-b[0])""")
            assert all(item[3:] == [44, 44] for item in positions)
            assert abs(positions[0][1]-positions[2][1])<1
            assert abs(positions[1][2]-positions[3][2])<1
        screen(page, f"{variant}-{width}-{letter}")
        measures.append({"quarter": quarter, "pose": after})
    rotate_to(page,0,legacy=variant=="before")
    page.evaluate("fixture.select(1)")
    page.wait_for_function("()=>!document.getElementById('war-cry-editor').hidden&&Boolean(fixture.aim())")
    if variant == "after":
        assert page.locator("#cycles-display").is_visible()
    assert page.locator("#action-prompt").text_content() == "Pay to Fire"
    if variant == "after":
        assert page.locator("#war-cry-editor").evaluate("el=>[...el.childNodes].filter(n=>n.nodeType===3).every(n=>!n.textContent.trim())")
        assert page.get_by_role("textbox", name="Shout (optional) · public on-chain text").is_visible()
        assert page.locator("#payment-guidance").count() == 0
    screen(page, f"{variant}-{width}-fire")
    if variant == "after":
        memo = page.locator("#text-memo").text_content()
        rotate_to(page,1)
        assert page.locator("#text-memo").text_content() == memo
        assert page.evaluate("fixture.summary().selected") == 1
        if width == 320:
            page.set_viewport_size({"width":320,"height":350})
            # The resize response precedes the arena's measured RAF. Use the
            # committed contracted layout for the hit test, as on expansion.
            page.wait_for_function("""()=>{
                const layout=fixture.shell.layoutState();
                return fixture.camera.viewport.height===350
                    && document.documentElement.classList.contains('short-edit')
                    && !layout.dirty && !layout.pendingFrame
                    && layout.revision===layout.committedRevision;
            }""")
            cycles=page.locator("#cycles-display")
            assert cycles.is_visible() and cycles.bounding_box()["y"] >= 0
            assert cycles.evaluate("""node=>{const r=node.getBoundingClientRect();
                return node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}""")
            screen(page, "after-320-contracted")
            page.set_viewport_size({"width":320,"height":640})
            # Playwright can return before the application restores the
            # contracted camera and commits the normal editor reservation.
            page.wait_for_function("""()=>fixture.camera.viewport.height===640
                && !document.documentElement.classList.contains('short-edit')
                && fixture.shell.layoutState().quantityReservation==='rail'""")
            pinch = rotated_pinch(page, ctx)
        rotate_to(page,0)
        page.evaluate("fixture.shell.controller.cancel();fixture.camera.centre(7.5,4.5);fixture.draw()")
    page.locator("#close-panel").click()
    point = page.evaluate("fixture.camera.cellPoint(4007)")
    page.mouse.click(point["sx"], point["sy"])
    page.locator("#reorient-action").click()
    page.locator("#deflector-directions button").filter(has_text="E").click()
    page.get_by_placeholder("Shout (optional)").fill("Turn")
    assert page.locator("#text-memo").text_content() == "DROT 1 E|Turn"
    if variant == "after":
        assert page.locator("#cycles-display").is_visible()
    screen(page, f"{variant}-{width}-diverter")
    if width > 700:
        page.locator("#close-panel").click()
        tile = page.evaluate("fixture.camera.cellPoint(6005)")
        page.mouse.click(tile["sx"], tile["sy"])
        page.locator("#build-action").click()
        page.wait_for_function("()=>fixture.aim()?.cannon.cell===6005")
        assert page.locator("#text-memo").text_content().endswith(" 6005")
        screen(page, f"{variant}-{width}-construction")
        page.locator("#close-panel").click()
        page.locator("#board").press("b")
        page.wait_for_function("()=>!document.getElementById('trajectory-guide').hidden")
        page.evaluate("fixture.shell.controller.cancel();fixture.camera.centre(7.5,4.5);fixture.draw()")
        page.wait_for_function("()=>!document.getElementById('trajectory-guide').hidden")
        screen(page, f"{variant}-{width}-guide")
    assert not errors, errors
    ctx.close()
    return {"size": [width, height], "reduced_motion": reduced, "camera": measures, "rotated_pinch": pinch}


def reservoir_quotes(browser):
    rows = []
    for width, height in [(1440, 900), (390, 844), (320, 640)]:
        context = browser.new_context(viewport={"width": width, "height": height}, has_touch=width < 700,
                                      permissions=["clipboard-read", "clipboard-write"], reduced_motion="reduce")
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        for suffix, enabled in [("case=orbit&spacing", False), ("case=reservoir&reservoir", True)]:
            page.goto(f"{url}/after/?{suffix}")
            page.wait_for_function("()=>Boolean(globalThis.fixture)")
            if page.locator("#join-action").is_visible():
                declare(page)
            else:
                assert page.evaluate("fixture.summary().account===fixture.world().cannons[0].account")
            t = 4005  # adjacent to the existing cannon
            scene(page, t, 66 if width >= 700 else 42, width / 2, height / 3)
            last_board_point = board_point(page, t)
            (page.touchscreen.tap if width < 700 else page.mouse.click)(*last_board_point)
            page.wait_for_function("n=>fixture.proposal().cell===n", arg=t)
            button = page.locator("#reservoir-action")
            assert button.is_visible() == enabled
            if not enabled:
                continue
            header=page.locator('#workspace .panel-header')
            assert header.get_by_role('button').count() == 5
            assert button.evaluate("n=>n.closest('.panel-header')!==null&&n.getBoundingClientRect().width===44")
            expect(page.locator('#build-action')).to_have_attribute('aria-pressed','true')
            assert page.locator('#build-action').is_disabled()
            button.click()
            expect(button).to_have_attribute('aria-pressed','true')
            assert not page.get_by_placeholder("Shout (optional)").is_visible()
            copy=page.locator('[data-copy=text]')
            memo=page.locator('#text-memo')

            def check_packet(cell):
                expect(memo).to_have_text(f'RESERVOIR {cell}')
                expect(page.locator('#transfer-amount')).to_have_text('0.01 ICP')
                expect(copy).to_be_enabled()

            def pick(cell, left=None):
                nonlocal last_board_point
                points=[(left or width/2,height/3),(48,height*.72),(width-48,height*.72),(width/2,154),
                        (48,height*.42),(width-48,height*.42),(width/2,height*.75)]
                for x,y in points:
                    scene(page,cell,42,x,y)
                    at=point(page,cell)
                    # The fixture centres successive world cells at the same screen
                    # point. Separate the clicks so they cannot trigger double-zoom.
                    if (width<700 or dist(at,last_board_point)>14) and page.evaluate("([x,y])=>document.elementFromPoint(x,y)?.id==='board'",at):
                        break
                else:
                    raise AssertionError(f'no unobstructed board pose for {cell}')
                (page.touchscreen.tap if width < 700 else page.mouse.click)(*at)
                last_board_point = at
                page.wait_for_function("n=>fixture.proposal().cell===n", arg=cell)
                assert page.evaluate("fixture.proposal().mode")=='reservoir'

            check_packet(4005)
            pick(4006)
            check_packet(4006)
            pick(4005, width/2+28)
            check_packet(4005)
            for field,value in [('amount','0.01'),('owner','s5ir5-gqaaa-aaaas-amyna-cai'),('text','RESERVOIR 4005')]:
                page.locator(f'[data-copy={field}]').click()
                assert page.evaluate('navigator.clipboard.readText()')==value
            screen(page, f"reservoir-quote-{width}")

            pick(4006)
            check_packet(4006)
            assert page.locator('#replace-choice').count()==0
            copy.click()
            assert page.evaluate('navigator.clipboard.readText()')=='RESERVOIR 4006'
            pick(4005,width/2+28)
            check_packet(4005)
            if width==1440:
                # A pending request for the old cell may settle after selection
                # changes. Its denial must not show a stale manual Copy field.
                page.evaluate("""()=>{
                    window.realReservoirWrite=navigator.clipboard.writeText.bind(navigator.clipboard);
                    window.reservoirCopyRequests=0;
                    navigator.clipboard.writeText=()=>new Promise((_, reject)=>{
                        window.reservoirCopyRequests++;
                        window.denyReservoirWrite=()=>reject(new DOMException('Denied','NotAllowedError'));
                    });
                }""")
                copy.click()
                page.wait_for_function('()=>typeof window.denyReservoirWrite==="function"')
                expect(copy).to_be_disabled()
                expect(copy).to_be_focused()
                copy.evaluate("button=>button.click()")
                assert page.evaluate("window.reservoirCopyRequests")==1
                pick(4006)
                expect(copy).to_be_disabled()
                page.evaluate('denyReservoirWrite();navigator.clipboard.writeText=realReservoirWrite')
                check_packet(4006)
                expect(page.locator('#manual-copy')).to_be_hidden()
                pick(4005,width/2+28)
                check_packet(4005)
                page.evaluate("""()=>fixture.status({resolved:{canPrepare:false,kind:'delivery',label:'Reconnecting'}})""")
                pick(4006)
                expect(memo).to_have_text('RESERVOIR 4006')
                expect(copy).to_be_disabled()
                page.evaluate("""()=>fixture.status({resolved:{canPrepare:true,kind:'playing',label:'Live'}})""")
                check_packet(4006)
                pick(4005,width/2+28)
                check_packet(4005)

            if width==320:
                page.set_viewport_size({'width':320,'height':350})
                page.wait_for_function("""()=>fixture.camera.viewport.height===350
                    && document.documentElement.classList.contains('short-edit')
                    && fixture.shell.layoutState().revision===fixture.shell.layoutState().committedRevision""")
                assert all(r['width']>=44 and r['x']>=0 and r['x']+r['width']<=320
                           for r in [b.bounding_box() for b in header.get_by_role('button').all()])
                expect(page.locator('#status-button')).to_be_visible()
                screen(page,'reservoir-quote-320-contracted')
                page.set_viewport_size({'width':320,'height':640})
                page.wait_for_function('()=>fixture.camera.viewport.height===640')

            pick(4010)  # three cells from enemy territory
            expect(copy).to_be_disabled()
            expect(memo).to_have_text('')
            assert 'enemy territory' in page.locator('#preparation-note').text_content().lower()
            screen(page, f"reservoir-enemy-clearance-{width}")
            assert page.evaluate("fixture.reservoirs()!==null"), "verified state must mount excavation layer"
            open_account(page)
            page.get_by_text('Saved instructions',exact=True).click()
            records=page.locator('#saved-list article')
            expect(records).to_have_count(2)
            expect(records.nth(0)).to_contain_text('RESERVOIR 4006')
            expect(records.nth(1)).to_contain_text('RESERVOIR 4005')
            records.nth(1).get_by_text('View saved instructions').click()
            expect(records.nth(1)).to_contain_text('Memo RESERVOIR 4005')
            expect(copy).to_be_disabled()
        assert not errors, errors
        rows.append({"size": [width,height], "historical_capability_hidden": True, "fixed_amount": "0.01 ICP",
                     "memo": "RESERVOIR 4005", "native_copy": True, "consecutive_quotes": True, "enemy_distance_3_rejected": True})
        context.close()
    return rows


def economy_quotes(browser):
    rows=[]
    for width,height in [(1440,900),(390,844),(320,640)]:
        context=browser.new_context(viewport={"width":width,"height":height},
            permissions=["clipboard-read","clipboard-write"],reduced_motion="reduce",has_touch=width<700)
        page=context.new_page()
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.clock.set_fixed_time(20_000*86400+3600)
        for case in ['economy_unannounced','economy']:
            page.goto(f"{url}/after/?case={case}&economy")
            page.wait_for_function("()=>Boolean(globalThis.fixture)")
            page.locator('#status-button').click()
            page.locator('#daily-economy summary').click()
            expect(page.locator('#daily-current')).to_have_text('Current multiplier ×2')
            if case=='economy_unannounced':
                expect(page.locator('#daily-next')).to_have_text('Next multiplier has not been published.')
            else:
                expect(page.locator('#daily-next')).to_have_text('Next multiplier ×2 · Cannon 0.02 ICP · Diverter 0.002 ICP · Ball 0.0002 ICP')
                expect(page.locator('#daily-countdown')).to_have_text('Next pricing transition in 23:00:00 · 00:00 UTC')
                screen(page,f"daily-pricing-{width}")
            page.locator('#close-panel').click()
        declare(page)
        scene(page,4005,46,width/2,height/3)
        page.mouse.click(*board_point(page,4005))
        expect(page.locator('#reservoir-action')).to_have_attribute('aria-pressed','true')
        expect(page.locator('#transfer-amount')).to_have_text('0.1 ICP')
        expect(page.locator('#text-memo')).to_have_text('RESERVOIR 4005')
        page.locator('[data-copy=text]').click()
        assert page.evaluate('navigator.clipboard.readText()')=='RESERVOIR 4005'
        assert not errors,errors
        rows.append({'width':width,'quote':'0.1 ICP','current_multiplier':2,'upcoming_multiplier':2,'clipboard':'RESERVOIR 4005'})
        context.close()
    return rows


def tactical(browser):
    rows = []
    for width, height in [(1440,900), (390,844), (320,640)]:
        ctx=browser.new_context(viewport={'width':width,'height':height},has_touch=width<700,
                                permissions=['clipboard-read','clipboard-write'],reduced_motion='reduce')
        page=ctx.new_page()
        errors=[]
        page.on('pageerror',lambda error:errors.append(str(error)))
        page.goto(f"{url}/after/?case=tactical&economy")
        page.wait_for_function("()=>Boolean(globalThis.fixture)")
        declare(page)

        def pick(cell, offset=0, touch=False):
            for x,y in [(width/2+offset,height/3),(45,height*.66),(width-45,height*.62),
                        (width/2,154),(45,height*.42),(width-47,height*.42)]:
                scene(page,cell,50,x,y)
                at=point(page,cell)
                if page.evaluate("([x,y])=>document.elementFromPoint(x,y)?.id==='board'",at):
                    (page.touchscreen.tap if touch else page.mouse.click)(*at)
                    return at
            raise AssertionError(f'no unobstructed cell {cell}')

        def selection():
            return page.evaluate("[...fixture.shell.selectedBalls().keys()]")

        pick(4005,touch=width<700)
        expect(page.locator('#reservoir-action')).to_have_attribute('aria-pressed','true')
        expect(page.locator('#action-prompt')).to_have_text('Build Reservoir')
        expect(page.locator('#amount-detail')).to_have_text('1 reservoir')
        expect(page.locator('#transfer-amount')).to_have_text('0.1 ICP')
        expect(page.locator('#text-memo')).to_have_text('RESERVOIR 4005')
        page.locator('[data-copy=text]').click()
        assert page.evaluate('navigator.clipboard.readText()')=='RESERVOIR 4005'
        screen(page,f'tactical-{width}-reservoir')
        page.evaluate("fixture.publish('tactical','blocked')")
        expect(page.locator('[data-copy=text]')).to_be_disabled()
        expect(page.locator('#preparation-note')).to_have_text('Reservoir occupies this tile.')
        assert page.evaluate("!fixture.inspectSite(4005).selectable")
        page.evaluate("fixture.publish('tactical','initial')")
        expect(page.locator('[data-copy=text]')).to_be_enabled()
        for occupied in [2004,2009,7009,6005,4007]:
            assert page.evaluate("n=>!fixture.inspectSite(n).selectable",occupied), occupied
        assert page.evaluate("!fixture.inspectSite(500500).selectable")
        legal_builds=page.evaluate("""()=>{
          const result=[];
          for(let y=0;y<17;y++)for(let x=0;x<8;x++){
            const cell=y*1000+x,site=fixture.inspectSite(cell);
            if(site.quotes.new.startsWith('NEW ')&&site.quotes.deflect.startsWith('DEFLECT '))result.push(cell);
            if(result.length===2)return result;
          }
          return result;
        }""")
        assert len(legal_builds)==2,legal_builds
        page.locator('#close-panel').click()
        pick(legal_builds[0],35,touch=width<700)
        expect(page.locator('#action-prompt')).to_have_text('Build Cannon')
        expect(page.locator('#amount-detail')).to_have_text('1 cannon + 1 ball')
        page.locator('#quantity-plus').click()
        expect(page.locator('#amount-detail')).to_have_text('1 cannon + 2 balls')
        page.locator('#reservoir-action').click()
        expect(page.locator('#amount-detail')).to_have_text('1 reservoir')
        pick(legal_builds[1],-35,touch=width<700)
        expect(page.locator('#text-memo')).to_have_text(f'RESERVOIR {legal_builds[1]}')
        page.locator('#deflect-action').click()
        expect(page.locator('#action-prompt')).to_have_text('Build Diverter')
        expect(page.locator('#amount-detail')).to_have_text('1 diverter')
        assert page.locator('#text-memo').text_content().startswith('DEFLECT ')

        # Plan legal moves. An illegal click must leave both the cell and current
        # packet intact, at the same screen pose and on the canonical world seam.
        page.locator('#close-panel').click()
        page.locator('#centre-cannon').click()
        if page.locator('#own-cannons button').is_visible():
            page.locator('#own-cannons button').first.click()
        page.locator('#move-action').click()
        expect(page.locator('#action-prompt')).to_have_text('Pay to Move')
        assert page.evaluate('fixture.proposal().cell') is None
        expect(page.locator('[data-copy=text]')).to_be_disabled()
        page.wait_for_function('()=>Number.isInteger(fixture.destinations().cell)')
        site=page.evaluate('fixture.destinations().cell')
        pick(site,touch=width<700)
        page.wait_for_function('n=>fixture.proposal().cell===n',arg=site)
        expect(page.locator('[data-copy=text]')).to_be_enabled()
        old=page.locator('#text-memo').text_content()
        assert old.startswith('MOVE ')
        pick(500500,19,touch=width<700)
        page.wait_for_timeout(450)
        expect(page.locator('#text-memo')).to_have_text(old)
        page.locator('[data-copy=text]').click()
        assert page.evaluate('navigator.clipboard.readText()')==old

        if width==1440:
            page.locator('#close-panel').click()
            balls=page.evaluate("fixture.displayedBalls().map(b=>b.id)")
            assert len(balls)==4
            def click_ball(id, additive=False):
                at=page.evaluate("""id=>{
                  const c=fixture.camera,b=fixture.displayedBalls().find(x=>x.id===id);
                  fixture.shell.controller.cancel();c.scale=75;c.centre(b.x,b.y);fixture.draw();
                  const p=c.point(b.x,b.y,.14);
                  return [p.sx,p.sy];
                }""",id)
                assert page.evaluate("([x,y])=>document.elementFromPoint(x,y)?.id==='board'",at)
                page.wait_for_timeout(410)
                if additive:
                    page.keyboard.down('Control')
                try:
                    page.mouse.click(*at)
                finally:
                    if additive:
                        page.keyboard.up('Control')
            click_ball(balls[0])
            assert selection()==balls[:1]
            click_ball(balls[1],True)
            click_ball(balls[2],True)
            assert selection()==balls[:3]
            page.evaluate('fixture.camera.scale=45;fixture.camera.centre(6,4);fixture.draw()')
            assert page.locator('#trajectory-guide g[data-kind]:not([hidden])').count()==3
            screen(page,'tactical-three-balls')
            click_ball(balls[1],True)
            assert selection()==[balls[0],balls[2]]
            click_ball(balls[1],True)
            click_ball(balls[3],True)
            assert selection()==balls[3:]
            page.evaluate("fixture.camera.centre(500,500);fixture.draw()")
            guide=page.locator(f'#trajectory-guide g[data-ball-id="{balls[3]}"]')
            expect(guide).to_be_hidden()
            assert selection()==balls[3:]
            page.locator('#centre-cannon').click()
            if page.locator('#own-cannons button').is_visible():
                page.locator('#own-cannons button').first.click()
            if page.locator('#locate-context').is_visible():
                page.locator('#locate-context').click()
            page.locator('#move-action').click()
            page.evaluate('fixture.camera.centre(500,500);fixture.draw()')
            assert selection()==balls[3:]
            expect(guide).to_be_hidden()
            screen(page,'tactical-balls-and-move')
            page.evaluate("fixture.publish('tactical','retired',true);fixture.draw()")
            assert selection()==[]
            expect(guide).to_be_hidden()
        assert not errors,errors
        rows.append({'width':width,'reservoir_default':True,'native_reservoir_memo':'RESERVOIR 4005',
                     'invalid_move_preserved':old,'ball_comparison':width==1440})
        ctx.close()
    return rows


def visual_refinement(browser):
    """Use real controls and WebGL with pinned Rules20 presentation data."""
    rows = []
    errors = []
    for width, height in ((1440, 900), (390, 844), (320, 640), (320, 350)):
        ctx = browser.new_context(
            viewport={"width": width, "height": max(height, 640)},
            has_touch=width < 700, permissions=["clipboard-read", "clipboard-write"],
            reduced_motion="reduce" if height == 350 else "no-preference",
            record_video_dir=out / "video" if args.video else None)
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url + "/after/?case=rules20Visual&rules20")
        page.wait_for_function("()=>!!window.fixture")
        world = page.evaluate("()=>JSON.stringify(fixture.world(), (_,v)=>typeof v==='bigint'?String(v):v)")
        declare(page)

        def pick(cell, quarter=0):
            # Explicitly place the exact comparison pose, then use a native click.
            for x, y in ((width*.72, height*.56), (width*.5, height*.42),
                         (width*.74, height*.38), (width*.36, height*.7)):
                scene(page, cell, 70, x, y)
                page.evaluate("q=>{fixture.camera.angle=-q*Math.PI/2;fixture.draw()}", quarter)
                at = point(page, cell)
                if page.evaluate("([x,y])=>document.elementFromPoint(x,y)?.id==='board'", at):
                    page.mouse.click(*at)
                    return
            raise AssertionError(("no usable target", width, height, cell))

        def prepared(cell):
            # The native hit is resolved on the next draw. Wait for that
            # selection before checking the accessible controls and packet.
            try:
                page.wait_for_function("""cell=>{const p=fixture.proposal();
                    return p.mode==='reservoir'&&p.cell===cell;}""", arg=cell)
                expect(page.locator("#reservoir-action")).to_have_attribute("aria-pressed", "true")
            except (AssertionError, PlaywrightTimeout) as error:
                observed = page.evaluate("""()=>({context:fixture.paymentTestArcade.context(),
                    selected:fixture.paymentTestArcade.selectedTile(), camera:fixture.summary().camera,
                    proposal:fixture.proposal()})""")
                raise AssertionError(("Reservoir action",width,height,cell,observed,errors)) from error
            expect(page.locator("#amount-detail")).to_have_text("1 reservoir")
            expect(page.locator("#transfer-amount")).to_have_text("0.1 ICP")
            expect(page.locator("#text-memo")).to_have_text(f"RESERVOIR {cell}")
            expect(page.locator("#full-recipient")).to_have_text("s5ir5-gqaaa-aaaas-amyna-cai")
            expect(page.locator("#about-action")).to_be_visible()
            expect(page.locator("#payment-risk")).to_be_hidden()
            assert page.evaluate("fixture.proposal().cell") == cell
            page.evaluate("fixture.draw()")
            assert page.evaluate("fixture.inspect().reservoirProposal") == cell

        targets = (4005, 4006, 4007, 3003, 500499, 6004, 4008, 0, 999, 999000) if width == 1440 else (4005,)
        for cell in targets:
            if page.locator("#workspace").is_visible():
                page.keyboard.press("Escape")
            pick(cell)
            if cell == 4008:
                assert page.evaluate("(cell)=>fixture.inspectSite(cell).quotes.new.startsWith('NEW ')", cell)
            if cell in (4005, 4006, 4007, 3003, 500499, 6004):
                prepared(cell)
                expect(page.locator("#build-action")).to_be_disabled()
                expect(page.locator("#deflect-action")).to_be_disabled()
            else:
                page.locator("#reservoir-action").click()
                prepared(cell)
            page.locator("#reservoir-action").click()
            prepared(cell)
            if cell == 4005:
                if height < 640:
                    page.set_viewport_size({"width": width, "height": height})
                settled_panel(page)
                page.locator("[data-copy=text]").click()
                assert page.evaluate("navigator.clipboard.readText()") == f"RESERVOIR {cell}"
                settled_panel(page)
                screen(page, f"reservoir-preview-{width}-{height}")
        assert page.evaluate("fixture.reservoirs().occupied")==3
        assert page.evaluate("()=>JSON.stringify(fixture.world(), (_,v)=>typeof v==='bigint'?String(v):v)")==world
        if width == 1440:
            page.keyboard.press("Escape")
            # Escape clears the proposal synchronously. The renderer's inspection
            # describes its last draw, so sample it after one new frame.
            expect(page.locator("#workspace")).to_be_hidden()
            assert page.evaluate("fixture.proposal().cell") is None
            page.evaluate("fixture.draw()")
            assert page.evaluate("fixture.inspect().reservoirProposal") is None
            pick(4005)
            prepared(4005)
            before=page.evaluate("fixture.summary().camera")
            page.evaluate("()=>{fixture.render('rules20Visual','placed');fixture.draw()}")
            assert page.evaluate("fixture.inspect().reservoirProposal") is None
            assert page.evaluate("fixture.reservoirs().occupied")==4
            assert page.evaluate("fixture.summary().camera")==before
            screen(page, "reservoir-displayed-addition-desktop")
            page.keyboard.press("Escape")
            ball = page.evaluate("""()=>{
              const b=fixture.displayedBalls()[0],c=fixture.camera;
              fixture.shell.controller.cancel();c.angle=0;c.scale=75;c.centre(b.x,b.y);fixture.draw();
              const p=c.point(b.x,b.y,.14);return {id:b.id,x:p.sx,y:p.sy};
            }""")
            page.mouse.click(ball['x'],ball['y'])
            group=page.locator(f'#trajectory-guide [data-ball-id="{ball["id"]}"]')
            expect(group).to_have_attribute("data-kind","world")
            screen(page,"ball-world-guide")
            def pan_right():
                page.mouse.move(100,230)
                page.mouse.down()
                page.mouse.move(1320,230,steps=15)
                page.mouse.up()

            pan_right()
            assert page.evaluate("""id=>{
              const b=fixture.displayedBalls().find(point=>point.id===id);
              return !fixture.camera.point(b.x,b.y,.14).visible;
            }""",ball["id"])
            expect(group).to_have_attribute("data-kind","world")
            assert float(group.locator("line").get_attribute("x1")) <= width-12+.01
            screen(page,"ball-clipped-world-guide")
            pan_right()
            expect(group).to_be_hidden()
            assert page.locator("#trajectory-hud,.trajectory-chip").count()==0
            assert page.evaluate("[...fixture.shell.selectedBalls().keys()]")==[ball["id"]]
            samples=page.evaluate("""async id=>{
              const b=fixture.displayedBalls().find(point=>point.id===id),c=fixture.camera;
              const group=document.querySelector(`#trajectory-guide [data-ball-id="${id}"]`);
              const rows=[];
              for(let quarter=0;quarter<4;quarter++){
                c.angle=-quarter*Math.PI/2;
                for(let step=0;step<=40;step++){
                  c.scale=c.maxScale*(c.fitScale/c.maxScale)**(step/40);
                  c.centre(b.x,b.y);
                  fixture.draw();
                  if(group.hidden)throw Error('Selected guide disappeared at '+c.scale);
                  rows.push({scale:c.scale,kind:group.dataset.kind,quarter});
                  if(quarter===0)await new Promise(requestAnimationFrame);
                }
              }
              return rows;
            }""",ball["id"])
            assert len(samples)==164 and all(r["kind"]=="attached" for r in samples if r["scale"]<4)
            screen(page,"ball-attached-at-widest")
            if args.video:
                # Render a single uninterrupted closest-to-widest pass for review.
                page.evaluate("""async id=>{
                  const b=fixture.displayedBalls().find(p=>p.id===id),c=fixture.camera;
                  c.angle=0;
                  let start,progress=0;
                  while(progress<1){
                    const now=await new Promise(requestAnimationFrame);
                    start??=now;
                    progress=Math.min(1,(now-start)/4500);
                    c.scale=c.maxScale*(c.fitScale/c.maxScale)**progress;
                    c.centre(b.x,b.y);fixture.draw();
                  }
                }""",ball["id"])
            page.keyboard.press("Escape")
            expect(group).to_be_hidden()
        else:
            page.keyboard.press("Escape")
            ball = page.evaluate("""()=>{
              const b=fixture.displayedBalls()[0],c=fixture.camera;
              fixture.shell.controller.cancel();c.scale=15;c.centre(b.x,b.y);fixture.draw();
              const p=c.point(b.x,b.y,.14);
              return {id:b.id,x:p.sx,y:p.sy};
            }""")
            page.touchscreen.tap(ball['x'],ball['y'])
            group=page.locator(f'#trajectory-guide [data-ball-id="{ball["id"]}"]')
            expect(group).to_be_visible()
            cdp=ctx.new_cdp_session(page)
            def pinch(kind,distance=0):
                points=[] if kind=="touchEnd" else [
                    {"id":i,"x":width/2+i*distance,"y":height/2-35} for i in (-1,1)]
                cdp.send("Input.dispatchTouchEvent",{"type":kind,"touchPoints":points})
            pinch("touchStart",64)
            for distance in (55,40,26,12):
                pinch("touchMove",distance)
            pinch("touchEnd")
            page.wait_for_function("()=>fixture.camera.scale<13")
            expect(group).to_have_attribute("data-kind","attached")
            expect(group).to_be_visible()
            screen(page,f"ball-heading-pinch-{width}-{height}")
        rows.append({"viewport": [width,height], "reservoir_targets": list(targets),
                     "copy": "exact", "local_preview_preserved_world": True,
                     "native_offscreen_heading":width==1440, "native_heading_pinch":width<700})
        assert not errors,errors
        ctx.close()
    return rows


def ownership_inspection(browser):
    """Use fresh browser contexts for ownership, independent of the build journey."""
    rows = []
    for width, height in ((1440,900),(390,844),(320,640),(320,350)):
        ctx = browser.new_context(viewport={"width":width,"height":height},has_touch=width<700,
                                  reduced_motion="reduce" if height==350 else "no-preference")
        page = ctx.new_page()
        errors = []
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(url + "/after/?case=rules20Visual&rules20")
        page.wait_for_function("()=>!!window.fixture")
        declare(page)
        page.locator("#identify-button").click()
        page.locator("#help-button").click()
        choose_chapter(page, 1)
        page.locator("#inspect-ownership").click()
        board = page.locator("#board")
        expect(board).to_be_focused()
        cannon = page.evaluate("fixture.world().cannons[0]")
        scene(page, cannon["cell"], 70)
        board.press("Enter")
        result = page.locator("#ownership-result")
        expect(result).to_contain_text(f'Cannon #{cannon["id"]} · Player #')
        expect(result).to_contain_text("Your account")
        page.locator("#ownership-details summary").click()
        expect(page.locator("#ownership-account")).to_have_text(cannon["account"])
        board.press("B")
        expect(result).to_contain_text("Ball #")
        if width < 700 and height >= 640:
            # Touch selects a canonical tile without arming a build or a payment.
            page.locator("#ownership-details summary").click()
            page.evaluate("""()=>{
                window.ownershipPointers=[];
                for(const type of ['pointerdown','pointerup','pointercancel']){
                    document.addEventListener(type, e => ownershipPointers.push({
                        type, pointer:e.pointerType, target:e.target.id || e.target.tagName,
                        trusted:e.isTrusted, x:e.clientX, y:e.clientY,
                        tile:fixture.camera.cellPoint(4005),
                        pane:document.querySelector('#workspace').getBoundingClientRect().toJSON()
                    }), {capture:true, passive:true});
                }
            }""")
            # Closing details changes the panel height. A centre hit during
            # reflow can still land on the panel when native touch arrives.
            settled_panel(page)
            for fraction in (.48, .56, .64, .72):
                scene(page, 4005, 70, width*.56, height*fraction)
                at = point(page, 4005)
                if page.evaluate("""([x,y])=>[0,-12,12].every(dx=>[0,-12,12].every(dy=>
                        document.elementFromPoint(x+dx,y+dy)?.id==='board'))""", at):
                    page.touchscreen.tap(*at)
                    break
            else:
                raise AssertionError(("no unobstructed ownership target", width,height))
            try:
                expect(result).to_contain_text("Tile 4005 · Player #")
                expect(result).to_contain_text("Your account")
            finally:
                events = page.evaluate("ownershipPointers")
                trace = dict(viewport=[width,height], point=at, events=events, result=result.text_content())
                (out/f"ownership-{width}-{height}.json").write_text(json.dumps(trace, indent=2))
                screen(page, f"ownership-touch-{width}-{height}")
            assert [e["type"] for e in events] == ["pointerdown", "pointerup"], trace
            assert all(e["trusted"] and e["pointer"] == "touch" and e["target"] == "board"
                       for e in events), trace
        assert page.locator("#prepared-card").is_hidden()
        assert page.evaluate("fixture.proposal().cell") is None
        pane = page.locator("#workspace").bounding_box()
        obstacles = page.locator("#structure-rail, #board-compass button, #minimap, .camera-controls")
        expect(page.locator("#structure-rail")).to_be_visible()
        for obstacle in obstacles.all():
            box = obstacle.bounding_box()
            if box and obstacle.is_visible():
                assert (pane["x"] >= box["x"] + box["width"] or box["x"] >= pane["x"] + pane["width"] or
                        pane["y"] >= box["y"] + box["height"] or box["y"] >= pane["y"] + pane["height"]), (
                            width, height, pane, box)
        screen(page, f"exact-owner-{width}-{height}")
        page.keyboard.press("Escape")
        expect(page.locator("#workspace")).to_be_hidden()
        rows.append({"viewport":[width,height],"keyboard":"PASS",
                     "touch":"PASS" if width<700 and height>=640 else "NOT RUN"})
        assert not errors,errors
        ctx.close()
    return rows


try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, chromium_sandbox=True)
        report = {"reservoir": reservoir_quotes(browser)} if args.reservoir_only else {} if args.economy_only or args.tactical_only or args.visual_refinement else {"after": [test(browser, "after", w, h, w == 390) for w, h in [(1440,900),(390,844),(320,640)]]}
        if args.economy_only: report={"economy":economy_quotes(browser)}
        if args.tactical_only: report={"tactical":tactical(browser)}
        if args.visual_refinement: report={"rules20_visual":visual_refinement(browser),"ownership":ownership_inspection(browser),"field_guide":field_guide_routes(browser,url+"/after/?case=fieldGuide&rules20",out)}
        if args.reference:
            report["before"] = [test(browser, "before", 1440, 900)]
        if args.interaction_polish:
            candidate = url + "/after/?case=reservoir&reservoir"
            interaction = {"movement": [movement(browser, candidate, declare, screen, w, h, d)
                                        for w,h in [(1440,900),(390,844),(320,640)] for d in [False,True]]}
            for variant, sizes in (("after", [(1440,900),(320,640)]),("before", [(1440,900),(320,640)] if args.reference else [])):
                for w,h in sizes:
                    ctx=browser.new_context(viewport={"width":w,"height":h},has_touch=w<700,
                                            permissions=["clipboard-read","clipboard-write"])
                    page=ctx.new_page()
                    errors=[]
                    page.on("pageerror",lambda e: errors.append(str(e)))
                    page.goto(candidate if variant=="after" else f"{url}/{variant}/?case=orbit&spacing")
                    page.wait_for_function("()=>Boolean(globalThis.fixture)")
                    declare(page)
                    tile_cases(page,screen,variant,w)
                    if variant=="after" and w==1440:
                        interaction["animation"]=compass_and_turret(page,screen)
                    assert not errors,errors
                    ctx.close()
            interaction["natural_move_pan"] = natural_move_pan(browser, candidate, declare)
            report["interaction_polish"] = interaction
        if args.floating_aim:
            gestures=[]
            for w,h in [(1440,900),(390,844),(320,640)]:
                ctx=browser.new_context(viewport={"width":w,"height":h},has_touch=w<700,
                                        permissions=["clipboard-read","clipboard-write"])
                page=ctx.new_page()
                errors=[]
                page.on("pageerror",lambda e:errors.append(str(e)))
                page.goto(f"{url}/after/?case=orbit&spacing")
                page.wait_for_function("()=>Boolean(globalThis.fixture)")
                declare(page)
                if w==1440:
                    report["eligible_hover"]=scout_hover(page,screen)
                gestures.append(fire_gestures(page,ctx,screen,w))
                assert not errors,errors
                ctx.close()
            report["click_aim"]=gestures
        browser.close()
    (out / "results.json").write_text(json.dumps(report, indent=2) + "\n")
finally:
    server.shutdown()
