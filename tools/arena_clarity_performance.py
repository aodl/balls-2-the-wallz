#!/usr/bin/env python3
"""Compare built arena fixtures with matched, repeatable camera moves in Chromium."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import threading

from playwright.sync_api import sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


MEASURE = """async ({x,y,pass})=>{
 const c=fixture.camera,canvas=document.querySelector('#board'),gl=canvas.getContext('webgl2');
 const debug=gl.getExtension('WEBGL_debug_renderer_info');
 const timer=gl.getExtension('EXT_disjoint_timer_query_webgl2');
 const initial=fixture.summary().stats;
 const raw=[],gpu=[],submit=[],samples=[];
 let begin,prev,beforeUploads;
 const pending=[];
 const measuredSince=performance.now();
 await new Promise(resolve=>{
   function frame(now){
     begin??=now;
     const elapsed=now-begin, t=(elapsed-2000)/1000;
     c.centre(x+Math.sin(t)*1.2,y+Math.sin(t/2)*.45);
     c.scale=pass==='wide'?4+Math.sin(t)*.4:40+Math.sin(t*.7)*5;
     if(elapsed>=2000 && !beforeUploads)beforeUploads={...textureOps};
     if(beforeUploads && prev!==undefined)raw.push(now-prev);
     while(pending.length&&gl.getQueryParameter(pending[0],gl.QUERY_RESULT_AVAILABLE)){
       const q=pending.shift();
       if(!gl.getParameter(timer.GPU_DISJOINT_EXT))gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1000000);
       gl.deleteQuery(q);
     }
     const query=pass==='gpu'&&timer&&pending.length<4?gl.createQuery():null;
     if(query)gl.beginQuery(timer.TIME_ELAPSED_EXT,query);
     const start=performance.now();
     fixture.draw(); // No injected frame-time pressure. All versions use the same normal pixel budget.
     if(beforeUploads){
       const stats=fixture.summary().stats;
       submit.push(performance.now()-start);
       const signature=[canvas.width,canvas.height,stats.draw_calls,stats.triangles,stats.terrain_revision,
         stats.seam_revision??0,stats.seam_requested_upload_bytes??0].join(':');
       if(!samples.some(s=>s.signature===signature))samples.push({signature,backing:[canvas.width,canvas.height],
         draws:stats.draw_calls,triangles:stats.triangles,terrainRevision:stats.terrain_revision,
         seamRevision:stats.seam_revision??0,seamUploadBytes:stats.seam_requested_upload_bytes??0,
         budget:stats.pixel_budget});
     }
     if(query){gl.endQuery(timer.TIME_ELAPSED_EXT);pending.push(query)}
     prev=now;
     if(elapsed<8000)requestAnimationFrame(frame);else resolve();
   }
   requestAnimationFrame(frame);
 });
 for(const query of pending)gl.deleteQuery(query);
 return {observedMs:performance.now()-measuredSince,frameMs:raw,drawAndLayoutWallMs:submit,gpuTimerMs:gpu,timerSupported:!!timer,
   renderer:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
   css:[innerWidth,innerHeight],dpr:devicePixelRatio,initialFieldBytes:initial.seam_requested_upload_bytes??0,
   textureOpsBeforeSample:beforeUploads,textureOpsAfterSample:{...textureOps},samples};
}"""

COUNT_TEXTURE_OPS = """globalThis.textureOps={texImage2D:0,texSubImage2D:0,texStorage2D:0};
for(const name of Object.keys(textureOps)){
 const original=WebGL2RenderingContext.prototype[name];
 WebGL2RenderingContext.prototype[name]=function(...args){textureOps[name]++;return original.apply(this,args)};
}"""


def measure():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--repeats", type=int, default=4)
    parser.add_argument("--passes", nargs="+", default=["tactical", "wide"])
    parser.add_argument("--scenes", nargs="+", choices=["fieldGuide", "clarityDense", "clarityEmpty"],
                        default=["fieldGuide", "clarityDense", "clarityEmpty"])
    parser.add_argument("fixture", metavar="NAME=PATH", nargs="+")
    args = parser.parse_args()

    servers = {}
    for fixture in args.fixture:
        name, path = fixture.split("=", 1)
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=path))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        servers[name] = server

    rows = []
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(headless=True, chromium_sandbox=True)
            variants = list(servers)
            scenes = {"fieldGuide": (2, 0.2), "clarityDense": (22, 22), "clarityEmpty": (208, 208)}
            for repeat in range(args.repeats):
                for name in variants if repeat % 2 == 0 else reversed(variants):
                    context = browser.new_context(viewport={"width": 1528, "height": 892}, device_scale_factor=1)
                    context.add_init_script(COUNT_TEXTURE_OPS)
                    page = context.new_page()
                    page.goto(f"http://localhost:{servers[name].server_port}/?case=fieldGuide&rules20")
                    page.wait_for_function("()=>!!window.fixture")
                    for scene in args.scenes:
                        x, y = scenes[scene]
                        for trial in args.passes:
                            page.evaluate("scene=>{fixture.pauseFrames(true); fixture.render(scene)}", scene)
                            result = page.evaluate(MEASURE, {"x": x, "y": y, "pass": trial})
                            assert result["frameMs"], result
                            rows.append(dict(repeat=repeat + 1, build=name, scene=scene, trial=trial, **result))
                            args.output.write_text(json.dumps({
                                "browser": browser.version, "warmupMs": 2000, "sampleMs": 6000,
                                "audio": "No input gesture or fixture audio activation",
                                "recording": False, "rows": rows,
                            }, indent=2) + "\n")
                            print(name, repeat + 1, scene, trial, round(sorted(result["frameMs"])[len(result["frameMs"])//2], 1), flush=True)
                    context.close()
    finally:
        for server in servers.values():
            server.shutdown()
            server.server_close()


if __name__ == "__main__":
    measure()
