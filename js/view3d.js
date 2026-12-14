/* 4x4 Systems Explained: what both 3D views share for handling them
   (owner, 2026-12-10: hard to check, turn and zoom on a phone).

   orbit():  mouse: drag to turn, scroll to zoom, click. Touch: one finger
             turns the view any way and two fingers pinch to zoom (CSS
             touch-action: none); the page scrolls from outside the picture
             (owner, 2026-12-14: with pan-y the page jumped up and down
             whenever a turn started slightly up or down).
   tools():  the + / - zoom and full-screen buttons on the picture. Full screen
             uses the browser's own where it has one (not on iPhones) and
             always the .is-full class, which pins the picture over the page.
             On Android it also turns the picture sideways; held upright
             elsewhere, a hint suggests turning the phone.
   fit():    widens the camera on a tall, narrow picture (a phone held
             upright), so what fits across at the picture's usual shape still
             fits; past 66 degrees it steps the camera back instead.
*/
window.SYS_VIEW = (function () {
  "use strict";

  function orbit(canvas, o) {
    const pts = new Map();
    let drag = null, pinch = 0;

    function spread() {
      const p = [...pts.values()];
      return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
    }

    canvas.addEventListener("pointerdown", (e) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ }
      if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, moved: false };
      if (pts.size === 2) { pinch = spread(); if (drag) drag.moved = true; }
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) { if (o.hover) o.hover(e); return; }
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size >= 2) {
        const d = spread();
        if (pinch > 0 && d > 0) o.zoom(pinch / d);
        pinch = d;
        return;
      }
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      drag.x = e.clientX; drag.y = e.clientY;
      if (drag.moved) o.turn(dx, dy);
    });
    function up(e, tapped) {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (tapped && drag && !drag.moved && !pts.size && o.tap) o.tap(e);
      if (pts.size < 2) pinch = 0;
      if (!pts.size) drag = null;
      else if (drag) { const p = [...pts.values()][0]; drag.x = p.x; drag.y = p.y; } // one finger left after a pinch: carry on turning from there
    }
    canvas.addEventListener("pointerup", (e) => up(e, true));
    canvas.addEventListener("pointercancel", (e) => up(e, false)); // the browser took the gesture (e.g. a system swipe)
    canvas.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && o.leave) o.leave(e); });
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      o.zoom(1 + Math.sign(e.deltaY) * 0.1);
    }, { passive: false });
  }

  const ICON_FULL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  const ICON_SHUT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';

  function button(cls, label, html) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "vt-btn " + cls;
    b.setAttribute("aria-label", label);
    b.title = label;
    b.innerHTML = html;
    return b;
  }

  // The tools on a picture: box is its .view-box, zoom(f) changes the camera's
  // distance by f, resize() lays the picture out again.
  function tools(box, zoom, resize) {
    const bar = document.createElement("div");
    bar.className = "view-tools";
    const zin = button("vt-in", "Zoom in", "+");
    const zout = button("vt-out", "Zoom out", "&minus;");
    const full = button("vt-full", "Full screen", ICON_FULL);
    full.setAttribute("aria-pressed", "false");
    bar.append(zin, zout, full);
    box.appendChild(bar);
    const turnHint = document.createElement("p");
    turnHint.className = "rotate-hint";
    turnHint.setAttribute("aria-hidden", "true");
    turnHint.textContent = "Turn your phone sideways for a bigger picture";
    box.appendChild(turnHint);
    zin.addEventListener("click", () => zoom(0.8));
    zout.addEventListener("click", () => zoom(1.25));

    const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
    let isFull = false;

    function setFull(on) {
      if (on === isFull) return;
      isFull = on;
      box.classList.toggle("is-full", on);
      document.documentElement.classList.toggle("has-full-view", on);
      full.setAttribute("aria-pressed", on ? "true" : "false");
      full.setAttribute("aria-label", on ? "Close full screen" : "Full screen");
      full.title = full.getAttribute("aria-label");
      full.innerHTML = on ? ICON_SHUT : ICON_FULL;
      resize();
    }

    full.addEventListener("click", () => {
      if (!isFull) {
        setFull(true);
        const req = box.requestFullscreen || box.webkitRequestFullscreen;
        if (req) {
          try {
            const p = req.call(box);
            // on a phone, turn the picture sideways (Android browsers allow it in full screen)
            if (p && p.then) p.then(() => { if (screen.orientation && screen.orientation.lock) return screen.orientation.lock("landscape"); }).catch(() => {});
          } catch (err) { /* refused: the page-filling class is enough */ }
        }
      } else {
        if (fsEl() === box) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
        setFull(false);
      }
    });
    // the browser's own full screen closed (Esc, back gesture): close ours too
    ["fullscreenchange", "webkitfullscreenchange"].forEach((ev) => document.addEventListener(ev, () => {
      if (isFull && fsEl() !== box) setFull(false);
    }));
    document.addEventListener("keydown", (e) => { if (isFull && e.key === "Escape") setFull(false); });
  }

  // Set the camera's field of view for a picture of this shape; returns how
  // far to step the camera back (1 = not at all). fov0 is the field of view
  // (degrees, up and down) at the picture's usual width-to-height ratio ref.
  const MAX_FOV = 66;
  function fit(camera, aspect, fov0, ref) {
    const t0 = Math.tan((fov0 * Math.PI) / 360);
    const need = (t0 * ref) / aspect;          // what the picture's height has to take in
    const cap = Math.tan((MAX_FOV * Math.PI) / 360);
    camera.fov = (Math.atan(Math.min(Math.max(need, t0), cap)) * 360) / Math.PI;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    return Math.max(1, need / cap);
  }

  return { orbit: orbit, tools: tools, fit: fit };
})();
