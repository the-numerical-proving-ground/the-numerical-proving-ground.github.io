// Record R5, the VSCL Proof Atlas, as a full-screen room with a small sidebar. The page works without this script (each plate, its caption, the index).
// With it, a plate or an index entry opens a native <dialog> through a same-document view transition (1.2 s open,
// 1.0 s close; an instant cut under reduced motion). In the dialog: Previous and Next (also the arrow keys), Zoom in,
// Zoom out and Fit (also + - 0, the wheel, a pinch, a drag), a polite live region ("Plate 3 of 8"), focus on the
// dialog's title, and focus returned to the opener on close. Nothing moves until the reader acts.
(function () {
  'use strict';
  var el = document.getElementById('atlas-data');
  if (!el) return;
  var data = JSON.parse(el.textContent), P = data.plates;
  var dlg = document.querySelector('.a3v'), img = dlg.querySelector('.a3v-i'), stage = dlg.querySelector('.a3v-stage');
  var title = dlg.querySelector('.a3v-t'), sat = dlg.querySelector('.a3v-sat'), live = dlg.querySelector('.a3v-live');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var cur = 0, opener = null, z = 1, px = 0, py = 0, fw = 0, fh = 0, hi = false;

  function bandImg(i) { return document.querySelector('#plate-' + P[i].n.toLowerCase() + ' .a4-open img'); }

  function fill(i) {
    cur = (i + P.length) % P.length;
    var p = P[cur];
    hi = false;
    img.removeAttribute('style');
    img.alt = p.alt;
    img.width = p.w; img.height = p.h;
    img.src = data.a3 + p.slug + '.webp';
    title.textContent = p.title;
    sat.textContent = p.hook;
    live.textContent = 'Plate ' + (cur + 1) + ' of ' + P.length + ': ' + p.title;
    dlg.style.setProperty('--sur', getComputedStyle(document.getElementById('plate-' + p.n.toLowerCase())).getPropertyValue('--sur'));
    if (img.complete && img.naturalWidth) fit(); else img.onload = function () { img.onload = null; if (!hi) fit(); };
  }

  function fit() {
    var r = stage.getBoundingClientRect();
    var s = Math.min(r.width / P[cur].w, r.height / P[cur].h);
    fw = P[cur].w * s; fh = P[cur].h * s; z = 1;
    px = (r.width - fw) / 2; py = (r.height - fh) / 2;
    place();
  }
  function place() {
    img.style.width = fw * z + 'px';
    img.style.height = fh * z + 'px';
    img.style.transform = 'translate(' + px + 'px,' + py + 'px)';
  }
  function zoomAt(k, cx, cy) {
    var r = stage.getBoundingClientRect();
    var nz = Math.min(Math.max(z * k, 1), 16);
    k = nz / z;
    px = cx - r.left - (cx - r.left - px) * k;
    py = cy - r.top - (cy - r.top - py) * k;
    z = nz;
    if (z > 1.4 && !hi && P[cur].zoom) {   // the full-resolution picture, once the reader zooms in
      hi = true;
      var want = cur, big = new Image();
      big.onload = function () { if (cur === want) img.src = big.src; };
      big.src = data.zoom + P[cur].slug + '.webp';
    }
    place();
  }
  function zoomBy(k) { var r = stage.getBoundingClientRect(); zoomAt(k, r.left + r.width / 2, r.top + r.height / 2); }

  function morph(update, closing) {
    if (!document.startViewTransition || reduce.matches) { update(); return Promise.resolve(); }
    document.documentElement.classList.toggle('a3-closing', !!closing);
    var t = document.startViewTransition(update);
    return t.finished.catch(function () {}).then(function () { document.documentElement.classList.remove('a3-closing'); });
  }

  function open(i, from) {
    opener = from || document.activeElement;
    var src = bandImg(i);
    var visible = src && src.getBoundingClientRect().bottom > 0 && src.getBoundingClientRect().top < innerHeight;
    if (visible) src.style.viewTransitionName = 'a3plate';
    morph(function () {
      if (src) src.style.viewTransitionName = '';
      img.style.viewTransitionName = 'a3plate';
      fill(i);
      dlg.showModal();
      fit();
      title.focus();
    }).then(function () { img.style.viewTransitionName = ''; });
  }
  function close() {
    var src = bandImg(cur);
    var r = src && src.getBoundingClientRect();
    var visible = r && r.bottom > 0 && r.top < innerHeight;
    img.style.viewTransitionName = visible ? 'a3plate' : '';
    morph(function () {
      img.style.viewTransitionName = '';
      if (visible) src.style.viewTransitionName = 'a3plate';
      dlg.close();
    }, true).then(function () { if (src) src.style.viewTransitionName = ''; });
  }

  dlg.addEventListener('close', function () { if (opener && opener.focus) opener.focus(); });
  dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });   // Esc: the same reverse morph
  dlg.querySelector('.a3v-bar').addEventListener('click', function (e) {
    var a = e.target.closest('button');
    if (!a) return;
    var act = a.dataset.a;
    if (act === 'prev') fill(cur - 1);
    else if (act === 'next') fill(cur + 1);
    else if (act === 'in') zoomBy(1.5);
    else if (act === 'out') zoomBy(1 / 1.5);
    else if (act === 'reset') fit();
    else if (act === 'close') close();
  });
  dlg.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') { e.preventDefault(); fill(cur + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); fill(cur - 1); }
    else if (e.key === '+' || e.key === '=') zoomBy(1.5);
    else if (e.key === '-') zoomBy(1 / 1.5);
    else if (e.key === '0') fit();
  });
  stage.addEventListener('wheel', function (e) { e.preventDefault(); zoomAt(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.clientX, e.clientY); }, { passive: false });
  stage.addEventListener('dblclick', function (e) { if (z > 1.01) fit(); else zoomAt(2.5, e.clientX, e.clientY); });
  var drag = null, pts = {};
  function pinch() {
    var k = Object.keys(pts); if (k.length < 2) return 0;
    var a = pts[k[0]], b = pts[k[1]]; return Math.hypot(a[0] - b[0], a[1] - b[1]);
  }
  stage.addEventListener('pointerdown', function (e) {
    pts[e.pointerId] = [e.clientX, e.clientY]; stage.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, px: px, py: py, d: pinch() };
  });
  stage.addEventListener('pointermove', function (e) {
    if (!drag || !pts[e.pointerId]) return;
    pts[e.pointerId] = [e.clientX, e.clientY];
    var d = pinch();
    if (d && drag.d) { var r = stage.getBoundingClientRect(); zoomAt(d / drag.d, r.left + r.width / 2, r.top + r.height / 2); drag.d = d; }
    else { px = drag.px + e.clientX - drag.x; py = drag.py + e.clientY - drag.y; place(); }
  });
  function up(e) { delete pts[e.pointerId]; if (!Object.keys(pts).length) drag = null; }
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);
  window.addEventListener('resize', function () { if (dlg.open) fit(); });

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('.a4-open');
    if (!t || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    open(+t.dataset.i, t);
  });
  document.documentElement.classList.add('a3-js');

  // the sidebar: the plate in view is marked (aria-current, shown inverted with a glyph); on a phone the list folds
  var links = Array.prototype.slice.call(document.querySelectorAll('.a4-side ol a'));
  var bands = links.map(function (a) { return document.querySelector(a.getAttribute('href')); });
  // the plate whose band holds the middle of the window is marked
  function mark() {
    var mid = innerHeight / 2, top = -Infinity, tops = bands.map(function (b) { return b ? b.getBoundingClientRect().top : Infinity; });
    tops.forEach(function (t) { if (t <= mid && t > top) top = t; });
    if (top === -Infinity) top = Math.min.apply(null, tops);
    links.forEach(function (a, i) { if (Math.abs(tops[i] - top) < 2) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  }
  addEventListener('scroll', mark, { passive: true }); mark();
  var tog = document.querySelector('.a4-tog'), side = document.querySelector('.a4-side');
  if (tog) tog.addEventListener('click', function () {
    var open = tog.getAttribute('aria-expanded') !== 'true';
    tog.setAttribute('aria-expanded', open ? 'true' : 'false');
    side.classList.toggle('open', open);
  });
  links.forEach(function (a) { a.addEventListener('click', function () { if (tog) { tog.setAttribute('aria-expanded', 'false'); side.classList.remove('open'); } }); });

  // one plate per band at every width (Max, 2026-12-09: "Artworks should not be side-by-side, the page should be vertical")
  addEventListener('resize', function () { mark(); });
  mark();

  // ---- the description unfolds: a real disclosure (button, aria-expanded, aria-controls); the box opens by
  // height (240 ms, ease-out) and its text follows a beat later; closing folds the same way; instant under reduced motion
  var boxes = Array.prototype.slice.call(document.querySelectorAll('.a4-dt'));
  boxes.forEach(function (b) {
    var box = document.getElementById(b.getAttribute('aria-controls'));
    b.setAttribute('aria-expanded', 'false'); box.hidden = true;
    var timer = 0;
    function done() { clearTimeout(timer); timer = 0; box.style.height = ''; box.classList.remove('anim', 'closing'); if (b.getAttribute('aria-expanded') !== 'true') box.hidden = true; }
    box.addEventListener('transitionend', function (e) { if (e.target === box && e.propertyName === 'height') done(); });
    b.addEventListener('click', function () {
      var open = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (timer) { clearTimeout(timer); timer = 0; box.style.height = ''; box.classList.remove('anim', 'closing'); box.hidden = false; }
      if (reduce.matches) { box.hidden = !open; box.classList.toggle('shown', open); return; }
      if (open) {
        box.hidden = false; box.classList.remove('shown');
        var h = box.scrollHeight; box.style.height = '0px'; void box.offsetHeight;
        box.classList.add('anim'); box.style.height = h + 'px';
        requestAnimationFrame(function () { box.classList.add('shown'); });
      } else {
        box.style.height = box.scrollHeight + 'px'; void box.offsetHeight;
        box.classList.remove('shown'); box.classList.add('anim', 'closing'); box.style.height = '0px';
      }
      timer = setTimeout(done, 500);
    });
  });
})();
