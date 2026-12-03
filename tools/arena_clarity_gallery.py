"""Matched disposable camera studies. Run against a built verify_arena_clarity fixture."""
import argparse, functools, json, threading
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('fixture',type=Path)
parser.add_argument('output',type=Path)
args=parser.parse_args()
args.output.mkdir(parents=True,exist_ok=True)
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(SimpleHTTPRequestHandler,directory=args.fixture))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,chromium_sandbox=True)
    ctx=browser.new_context(viewport={'width':1528,'height':892},device_scale_factor=1,record_video_dir=args.output)
    page=ctx.new_page()
    page.goto(f'http://localhost:{server.server_port}/?case=fieldGuide&rules20')
    page.wait_for_function('()=>!!window.fixture')
    rows=[]
    page.emulate_media(reduced_motion='reduce')
    for scene,fixture,x,y in [('structures','fieldGuide',2,.2),('empty','clarityEmpty',208,208),('dense','clarityDense',22,22)]:
        page.evaluate('name=>fixture.render(name)',fixture)
        for scale in [86,40,19,3]:
            row=page.evaluate("""([x,y,scale])=>{fixture.pauseFrames(true);fixture.shell.controller.cancel();const c=fixture.camera;c.centre(x,y);c.scale=scale;fixture.draw(0);const b=document.querySelector('#board'),g=b.getContext('webgl2'),info=g.getExtension('WEBGL_debug_renderer_info');return {camera:fixture.summary().camera,time:fixture.summary().time,quarter:c.quarter,backing:[b.width,b.height],css:[innerWidth,innerHeight],dpr:devicePixelRatio,renderer:info?g.getParameter(info.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER),stats:fixture.summary().stats}}""",[x,y,scale])
            rows.append(dict(scene=scene,scale=scale,**row))
            page.screenshot(path=str(args.output/f'{scene}-{scale}.png'))
    page.emulate_media(reduced_motion='no-preference')
    movements={}
    for case,x,y in [('fieldGuide',2,.2),('clarityDense',22,22)]:
        page.evaluate('name=>fixture.render(name)',case)
        metrics=page.evaluate("""async([x,y])=>{const c=fixture.camera;c.centre(x,y);c.scale=40;fixture.pauseFrames(false);fixture.metricsReset();const t=performance.now(),frames=[];let prev=t;await new Promise(done=>{function pan(now){frames.push(now-prev);prev=now;c.centre(x+Math.sin((now-t)/1200),y);c.scale=40+5*Math.sin((now-t)/1800);if(now-t<6000)requestAnimationFrame(pan);else done()}requestAnimationFrame(pan)});frames.shift();frames.sort((a,b)=>a-b);return {samples:frames.length,intervals:[.5,.95,.99].map(q=>frames[Math.floor(frames.length*q)]),over50ms:frames.filter(n=>n>50).length,application:fixture.metrics(),backing:[board.width,board.height]}}""",[x,y])
        movements[case]=metrics
    (args.output/'metadata.json').write_text(json.dumps({'browser':browser.version,'poses':rows,'movement':movements},indent=2))
    ctx.close()
    browser.close()
