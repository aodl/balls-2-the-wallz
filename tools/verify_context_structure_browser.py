#!/usr/bin/env python3
"""Rules13 UI over the ordinary authenticated disposable IC observer."""
import argparse
import json
import re
import socket
import subprocess
from pathlib import Path
from human_input import choose_cell, explore_arena
from verify_s14_deployment import copy_verified_memo
from playwright.sync_api import sync_playwright

PAYMENT_STATE = """()=>{
    const {session,status,composer}=__b2zExperience,ticket=session.sequence.last;
    const button=document.querySelector('[data-copy=text]');
    return {memo:document.querySelector('#text-memo').textContent,
      amount:document.querySelector('#transfer-amount').textContent,mode:composer.mode,cell:composer.cell,
      canPrepare:status.canPrepare,kind:status.kind,root:ticket.root_hash,
      head:String(ticket.publication.head.segment_id),stateHash:ticket.publication.head.state_hash,
      pendingHead:String(session.pendingAuthorityHead??''),
      ready:document.querySelector('#transfer-controls').dataset.paymentReady,
      disabled:button.matches(':disabled'),ariaDisabled:button.getAttribute('aria-disabled')};
}"""
READY_PAYMENT = """expected=>{
    const state=(%s)();
    return state.memo===expected.memo && (expected.cell===undefined || state.cell===expected.cell)
      && state.mode===expected.mode && state.canPrepare && !state.pendingHead
      && state.ready==='true' && !state.disabled && state.ariaDisabled!=='true' ? state : null;
}""" % PAYMENT_STATE

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("--configuration",type=Path,required=True)
parser.add_argument("--output",type=Path,required=True)
args=parser.parse_args()
config=json.loads(args.configuration.read_text())
out=args.output.resolve()
out.mkdir(parents=True,exist_ok=False)
with socket.socket() as sock:
    sock.bind(("127.0.0.1",0))
    port=sock.getsockname()[1]
url=f"http://127.0.0.1:{port}"
policy={**config,"host":url}
(out/"local-policy.json").write_text(json.dumps(policy))
subprocess.run(["node","tools/build_observer_playability.mjs","--local-test-config",str(out/"local-policy.json"),"--output",str(out/"assets")],check=True)
with (out/"server.log").open("w") as log:
    server=subprocess.Popen(["python3.11","tools/serve_observer.py","--port",str(port),
        "--deployment-assets",str(out/"assets"),"--live-config",str(args.configuration.resolve().parent),
        "--ic-gateway",config["host"],"--live-canister",config["canister_id"]],stdout=log,stderr=subprocess.STDOUT)
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(headless=True,chromium_sandbox=True)
            results=[]
            for width,height in [(1440,900),(390,844),(320,640)]:
                ctx=browser.new_context(viewport={"width":width,"height":height},has_touch=width<400,
                                        reduced_motion="reduce",permissions=["clipboard-read","clipboard-write"])
                writes,errors=[],[]
                def guard(route):
                    if route.request.method=="POST" and not route.request.url.endswith(("/query","/read_state")):
                        writes.append(route.request.method)
                        route.abort()
                    else:
                        route.continue_()
                ctx.route("**/*",guard)
                ctx.add_init_script("""window.copied=[];const real=navigator.clipboard.writeText.bind(navigator.clipboard);
                    navigator.clipboard.writeText=async value=>{await real(value);copied.push(value);};""")
                page=ctx.new_page()
                page.on("pageerror",lambda error:errors.append(str(error)))
                page.goto(url,wait_until="domcontentloaded")
                page.wait_for_function("()=>__b2zExperience?.session?.ready",timeout=90000)
                assert page.evaluate("__b2zExperience.session.config.rules_version")==13
                assert page.evaluate("!__b2zExperience.session.error")
                page.wait_for_function("()=>__b2zExperience.session.operational?.run.pace.mode==='Trickle'")
                canvas=page.locator("#board")
                camera=lambda:page.evaluate("[__b2zCamera.x,__b2zCamera.y,__b2zCamera.scale]")
                def settle():
                    page.wait_for_timeout(350)
                def activate(element):
                    page.locator(element).click()
                def capture(name):
                    page.screenshot(path=str(out/f"{width}-{name}.png"),animations="disabled")
                def toolbar(expected):
                    boxes=page.locator(".panel-header button:visible").evaluate_all(
                        "ns=>ns.map(n=>[n.id,n.getBoundingClientRect().width,n.getBoundingClientRect().height])")
                    assert [row[0] for row in boxes]==expected,boxes
                    assert all(min(row[1:])>=44 for row in boxes),boxes
                def pick(cell,expected_title):
                    target=page.evaluate("(cell)=>__b2zCamera.cellPoint(cell)",cell)
                    if not target["visible"] or not page.evaluate("p=>document.elementFromPoint(p.sx,p.sy)?.id==='board'",target):
                        # A deliberate pointer drag brings the actual canonical tile to the visible arena.
                        for _ in range(20):
                            target=page.evaluate("(cell)=>__b2zCamera.cellPoint(cell)",cell)
                            x,y=target["sx"],target["sy"]
                            dx=max(-width*.35,min(width*.35,width*.48-x))
                            dy=max(-height*.22,min(height*.22,height*.28-y))
                            if abs(dx)<3 and abs(dy)<3:
                                break
                            start_x=width*.15 if dx>=0 else width*.85
                            start_y=height*.22 if dy>=0 else height*.38
                            if not page.evaluate("p=>document.elementFromPoint(...p)?.id==='board'",[start_x,start_y]):
                                start_y=height*.15
                            page.mouse.move(start_x,start_y);page.mouse.down()
                            page.mouse.move(start_x+dx,start_y+dy,steps=5);page.mouse.up()
                            settle()
                    target=page.evaluate("(cell)=>__b2zCamera.cellPoint(cell)",cell)
                    assert target["visible"] and page.evaluate("p=>document.elementFromPoint(p.sx,p.sy)?.id==='board'",target),target
                    prior=camera()
                    if width<400:
                        page.touchscreen.tap(target["sx"],target["sy"])
                    else:
                        page.mouse.click(target["sx"],target["sy"])
                    # A single empty-tile click commits only after the shared
                    # double-click arbitration window. Wait for its exact
                    # panel state instead of racing that navigation fence.
                    page.wait_for_function("title=>document.querySelector('#panel-title')?.textContent===title",
                                           arg=expected_title,timeout=10000)
                    settle()
                    assert camera()==prior,"selection moved camera"
                explore_arena(page)
                activate("#join-action")
                page.locator("#sending-account").fill(config["listening_account"])
                activate("#identity-save")
                page.wait_for_function("()=>document.querySelector('#workspace').hidden")
                settle()
                assert not page.locator("#prepared-card").is_visible()
                activate("#centre-cannon")
                page.locator("#own-cannons").get_by_role("button", name=re.compile(r"^Cannon #1\b")).click()
                settle()
                page.wait_for_function("()=>__b2zTools.selection()===1 && __b2zCamera.cellPoint(__b2zExperience.session.referenceWorld.cannons.find(c=>c.id===1).cell).visible")
                assert page.evaluate("__b2zExperience.composer.mode")=="ball"
                assert not page.locator("#locate-context").is_visible()
                toolbar(["focus-cannon","fire-action","move-action","close-panel"])
                assert page.locator("#quantity-controls").is_visible()
                assert page.locator("#war-cry").is_visible()
                assert page.locator("#text-memo").text_content().startswith("FIRE 1 ")
                capture("cannon-automatic-fire")
                activate("#close-panel")
                pick(config["build_tile"],"Owned tile")
                toolbar(["focus-cannon","build-action","deflect-action","close-panel"])
                assert not page.locator("#prepared-card").is_visible()
                capture("owned-tile-toolbar")
                activate("#build-action")
                assert page.locator("#text-memo").text_content().endswith(" "+str(config["build_tile"]))
                capture("cannon-construction-payment")
                activate("#build-action")  # Return to the tile's four-button context.
                activate("#deflect-action")
                direction=page.locator("#deflector-directions button")
                assert direction.all_text_contents()==["N","E","S","W"]
                for index,key in enumerate("NESW"):
                    direction.nth(index).click()
                    assert page.locator("#text-memo").text_content()==f"DEFLECT {config['build_tile']} {key}"
                assert page.locator("#transfer-amount").text_content()=="0.1 ICP"
                capture("deflector-construction-payment")
                activate("#close-panel")
                pick(config["new_deflector_cell"],f"Diverter #{config['structure']}")
                toolbar(["focus-cannon","reorient-action","move-action","close-panel"])
                assert page.locator("#panel-title").text_content()==f"Diverter #{config['structure']}"
                assert page.evaluate("__b2zExperience.composer.mode")=="deflector_reorient"
                assert page.locator("#deflector-directions").is_visible()
                fresh_memo=f"DROT {config['structure']} S"
                assert page.locator("#action-prompt").text_content()=="Current E · Proposed S"
                assert page.locator("#text-memo").text_content()==fresh_memo
                assert direction.nth(1).is_disabled()
                assert direction.nth(2).get_attribute("aria-pressed")=="true"
                assert not writes and page.evaluate("copied.length===0")
                direction.nth(0).click()
                expected=f"DROT {config['structure']} N"
                assert page.locator("#text-memo").text_content()==expected
                assert page.locator("#transfer-amount").text_content()=="0.0001 ICP"
                page.bring_to_front()
                # The installed fixture can spend a full 100 s Trickle interval
                # waiting for a new certified head. Copy only once this exact
                # packet becomes actionable at the current head.
                page.wait_for_function(READY_PAYMENT,arg={"memo":expected,"mode":"deflector_reorient"},timeout=130000)
                evidence = {}
                def save_copy_evidence():
                    (out/f"{width}-reorient-copy.json").write_text(json.dumps(evidence,indent=2)+"\n")
                copy_outcome=copy_verified_memo(page, expected, evidence, save_copy_evidence, errors,
                    evidence_key="reorient_copy",observe_authority_boundary=True)
                if copy_outcome=="authority-lost":
                    # Exercise confirmation on a fresh authorized gesture too.
                    # Retain the first gesture and its exact successful write.
                    page.wait_for_function(READY_PAYMENT,arg={"memo":expected,"mode":"deflector_reorient"},timeout=130000)
                    copy_outcome=copy_verified_memo(page, expected, evidence, save_copy_evidence, errors,
                        evidence_key="reorient_copy",observe_authority_boundary=True)
                assert copy_outcome=="confirmed",evidence
                assert page.evaluate("copied.at(-1)") == expected
                assert page.evaluate("navigator.clipboard.readText()") == expected
                capture("deflector-reorient-payment")
                activate("#move-action")
                page.wait_for_function("()=>__b2zExperience.composer.mode==='deflector_move'")
                # Fresh Move presents a legal default. Exercise a subsequent definite
                # destination from that proposal, including when the pane covers it.
                move_default=page.wait_for_function("""id=>{
                    const state=(%s)();
                    return state.mode==='deflector_move' && Number.isInteger(state.cell)
                      && state.memo==='DMOVE '+id+' '+state.cell
                      && state.canPrepare && !state.pendingHead && state.ready==='true'
                      && !state.disabled && state.ariaDisabled!=='true' ? state : null;
                }""" % PAYMENT_STATE,arg=config["structure"],timeout=130000).json_value()
                assert config["old_deflector_cell"] == config["new_deflector_cell"] + 1
                move_input=choose_cell(page,str(config["old_deflector_cell"]))
                expected_move = f"DMOVE {config['structure']} {config['old_deflector_cell']}"
                page.wait_for_function("s=>document.querySelector('#text-memo').textContent===s",arg=expected_move)
                evidence["move"]={"default":move_default,"input":move_input,"after_input":page.evaluate(PAYMENT_STATE)}
                save_copy_evidence()
                # A quote can remain visible while a newly observed head is
                # being verified. Require the exact packet and Copy readiness
                # in the same sample after the native destination gesture.
                move_ready=page.wait_for_function(READY_PAYMENT,arg={"memo":expected_move,
                    "mode":"deflector_move","cell":config["old_deflector_cell"]},timeout=130000).json_value()
                assert move_ready["amount"]=="0.0001 ICP"
                evidence["move"]["ready"]=move_ready
                save_copy_evidence()
                capture("deflector-move-payment")
                final=page.evaluate("()=>[...__b2zExperience.visible.deflectors.values()].map(d=>[d.id,d.cell,d.orientation]).sort((a,b)=>a[0]-b[0])")
                assert [config["structure"],config["new_deflector_cell"],"NE"] in final
                assert all(d[1]!=config["old_deflector_cell"] for d in final)
                assert not errors and not writes,(errors,writes)
                results.append({"viewport":[width,height],"structures":final,"exact_clipboard":expected,
                                "fresh_reorient":fresh_memo,"current_facing_disabled":True,
                                "roster_focus":"direct", "board_selection":"camera retained","query_only":True,
                                "copy_outcome":copy_outcome,"move_memo":move_ready["memo"]})
                ctx.close()
            assert len({json.dumps(row["structures"]) for row in results})==1
            (out/"results.json").write_text(json.dumps({"status":"PASS","profiles":results},indent=2)+"\n")
            browser.close()
    finally:
        server.terminate()
        server.wait(timeout=15)
