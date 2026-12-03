# Arena clarity on owner hardware

Open the permanent European game. Try observing first, then use normal owner sign-in if you wish to evaluate that path. The automated review used a fresh local profile and a disposable browser declaration. [Permanent European game](https://s2jxj-liaaa-aaaas-amynq-cai.icp0.io/)

## Accelerated desktop

1. Record OS, browser/version, device and GPU, power mode and whether the device is under thermal load. Use a normal browser window and the existing automatic canvas quality settings. Confirm the actual WebGL renderer in the trace below. A browser acceleration preference by itself does not identify the active renderer.
2. Frame the Cannons, Diverter and Reservoir at ordinary tactical distance. Warm up for 30 seconds. Run the trace and immediately make 12 seconds of continuous slow horizontal and vertical pans, zooming out and back once. Repeat three times after returning to the same pose. Save all three outputs.
3. Check whether ceramic seams remain readable below the selected-object contours. Note input response, judder, and any persistent backing-resolution reduction. Repeat separately at a wide view. Compare with the archived Natural-height Panels reference using the same device and dimensions if practical. The supplied live before/after captures share a camera and backing size but have different certified heads and liquid phases.

This optional browser console snippet observes frames and the canvas. It makes no network requests or game changes. Run it without video capture when measuring pacing.

```js
(() => {
  const canvas = document.querySelector("#board");
  const gl = canvas.getContext("webgl2");
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  const intervals = [];
  const backingChanges = [];
  let start, previous, backing;
  function sample(t) {
    start ??= t;
    if (previous !== undefined) intervals.push(t - previous);
    previous = t;
    const next = [canvas.width, canvas.height, globalThis.__b2zRender?.pixel_budget];
    if (String(next) !== String(backing)) {
      backing = next;
      backingChanges.push({elapsedMs: Math.round(t - start), backing});
    }
    if (t - start < 12000) return requestAnimationFrame(sample);
    const ordered = [...intervals].sort((a, b) => a - b);
    const p = q => ordered[Math.min(ordered.length - 1, Math.floor(q * ordered.length))];
    console.log(JSON.stringify({
      renderer, browser: navigator.userAgent, css: [innerWidth, innerHeight], dpr: devicePixelRatio,
      p50Ms: p(.5), p95Ms: p(.95), p99Ms: p(.99), longFrames: intervals.filter(n => n > 50).length,
      backingChanges, intervals
    }));
  }
  requestAnimationFrame(sample);
})();
```

The 60 fps desktop target remains 16.67 ms per frame. Judge sustained pacing separately from render resolution. A browser trace measures delivered frame intervals.

## Physical phone

Repeat on a representative phone in its normal browser and physical orientation. Record model, OS/browser, power and thermal condition. Pan and pinch through the same tactical range. Open Account, focus the sending-account field, bring up the real keyboard and check whether the input and Continue remain reachable. Open Cannon Move, use the floating Shout editor, adjust selection with the keyboard still open and return through About. Check native clipboard paste into a text editor before trying payment.

Observe ambient colour distinctions, listening quality, and which controls a genuinely new player can find without guidance. Record these observations separately from frame timings. If a transfer is deliberately submitted as part of later owner gameplay, use the game’s current verified instructions.
