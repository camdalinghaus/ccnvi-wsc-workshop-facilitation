/* Journey Together: the facilitation page. Engine (forked from ../web-directions/shared/core.js, 2026-11-16).
 *
 * Every direction page loads data.js, then this, then its own script. This
 * file knows nothing about layout. It provides:
 *   JT.Chart(el, opts)   the coast chart: fleet, wake, pins; a camera that follows
 *   JT.Track(onChange)   a virtual timeline (dwell per beat, travel between
 *                        stops) driven by wheel and keys (directions A and C)
 *   JT.beatHTML(i)       the markup for one screen of content
 *   boards               notes typed on screen, kept in this browser
 *   the mission          the draft, and a working version edited live
 *   keys                 see HELP below
 * The page sets JT.nav = { next, prev, go(beat), home, end } and JT.cur /
 * JT.curBeat as it moves. */
(function () {
  'use strict';
  var D = window.JT, E = D.entries, C = D.course, B = D.beats;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var all = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  document.body.insertAdjacentHTML('afterbegin', D.defs);

  // --- the course ------------------------------------------------------------
  var arc = [0];
  for (var i = 1; i < C.length; i++) arc.push(arc[i - 1] + Math.hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1]));
  function pointAt(s) {
    var lo = 0, hi = arc.length - 1;
    if (s <= 0) return C[0];
    if (s >= arc[hi]) return C[hi];
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (arc[m] < s) lo = m; else hi = m; }
    var t = (s - arc[lo]) / (arc[hi] - arc[lo] || 1);
    return [C[lo][0] + (C[hi][0] - C[lo][0]) * t, C[lo][1] + (C[hi][1] - C[lo][1]) * t];
  }
  E.forEach(function (e) { e.s = arc[e.at]; });
  var COURSE_D = 'M' + C.map(function (p) { return p[0] + ' ' + p[1]; }).join('L');
  // Beats per entry: first beat, how many, and each beat's place in its entry.
  var first = [], count = [];
  B.forEach(function (b, i) { if (first[b.e] == null) { first[b.e] = i; count[b.e] = 0; } b.j = count[b.e]++; });
  D.first = first; D.count = count;
  D.cur = 0; D.curBeat = 0;

  // --- the chart ---------------------------------------------------------------
  // opts: fx, fy (where the fleet sits in the view, as fractions), scale(vw, vh)
  // -> px per map unit, small (a locator: dot for a fleet, no labels), legend.
  //
  // Kept smooth (Cam, 2026-11-16: the travel was laggy). The base chart is its
  // own compositor layer and is never touched while sailing: moving the camera
  // is one transform. The wake is a separate, nearly empty layer, so growing
  // it doesn't repaint the coast. The chart's size never animates.
  //
  // The fleet is five vessels, each placed on the course by itself. At a stop
  // they lie rafted together; under way they string out in line astern and
  // follow the channel one behind the other, each turning to face the way it
  // is heading. They close up again on arrival.
  var CANOE_D = (/<path d="([^"]+)"/.exec(D.fleet) || [])[1];
  var CANOE = '<svg viewBox="-6 -6 362 108"><path d="' + CANOE_D + '"/></svg>';
  var VESSELS = [
    { svg: CANOE, w: 1.2, raft: [0.15, -0.05] },
    { svg: '<svg viewBox="1 3 44 10"><path d="M2,12 L44,12 L42,8 L37,8 L37,4 L9,4 L9,8 L4,8 Z"/></svg>', w: 1.25, raft: [-0.95, -0.42] },
    { svg: CANOE, w: 1.2, raft: [-1.5, 0.12] },
    { svg: '<svg viewBox="2 2 37 11"><path d="M3,12 L36,12 L38,8 L26,8 L26,3 L15,3 L15,8 L5,8 Z"/></svg>', w: 1.05, raft: [-0.55, 0.42] },
    { svg: CANOE, w: 1.2, raft: [-1.9, -0.4] },
  ];
  // The box that holds the whole route, with a margin, for an inset that shows all of it.
  var FIT = (function () {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    C.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    var pad = Math.max(x1 - x0, y1 - y0) * 0.09;
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
  })();
  function Chart(el, o) {
    o = o || {};
    var fx = o.fx == null ? 0.5 : o.fx, fy = o.fy == null ? 0.5 : o.fy, fxT = fx, fyT = fy, small = !!o.small;
    var seen = {}, pins = '';
    E.forEach(function (e) {
      if (seen[e.key]) return;
      seen[e.key] = 1;
      pins += '<div class="ch-pin ' + (e.kind === 'session' ? 'ch-s' : 'ch-h') + '" data-key="' + e.key + '"><b>' + (e.kind === 'session' ? e.n : D.anchor) + '</b>' + (small ? '' : '<span class="ch-lab"></span>') + '</div>';
    });
    el.classList.add('ch');
    if (small) el.classList.add('ch-small');
    var vb = ' viewBox="0 0 ' + D.W + ' ' + D.H + '" aria-hidden="true">';
    el.innerHTML = '<div class="ch-layer"><svg class="ch-svg"' + vb + '<use href="' + (small ? '#jt-mini' : '#jt-base') + '"/></svg><svg class="ch-wsvg"' + vb + '<path class="ch-wake" d="' + COURSE_D + '"/></svg>' + pins +
      (small ? '<div class="ch-fleet"><i class="ch-dot"></i></div>' : VESSELS.map(function (v, n) { return '<div class="ch-v" style="--w:' + v.w + ';--ph:' + (n * -1.3) + 's"><span class="ch-face"><span class="ch-bob">' + v.svg + '</span></span></div>'; }).join('')) + '</div>' +
      (o.legend === false ? '' : '<div class="ch-legend"><b>Illustrative only: the route is fictitious</b> · Coastline: BC Freshwater Atlas (OGL-BC) · Not for navigation</div>');
    var layer = el.firstChild, svgs = all('.ch-svg, .ch-wsvg', layer), wake = layer.querySelector('.ch-wake');
    var dot = layer.querySelector('.ch-fleet'), boats = all('.ch-v', layer), faces = all('.ch-face', layer);
    var pinEls = all('.ch-pin', layer), posOf = {};
    E.forEach(function (e) { posOf[e.key] = C[e.at]; });
    var S = 1, vw = 0, vh = 0, pin = 32, shown = 0, target = 0, direct = false, raf = 0, last = 0;
    var line = 0, speed = 0, face = 1, wakeAt = -99, prev = 0;
    function layout() {
      vw = el.clientWidth; vh = el.clientHeight;
      if (!vw || !vh) return;
      S = o.fit ? Math.min(vw / FIT.w, vh / FIT.h) : o.scale ? o.scale(vw, vh) : Math.max(0.75, Math.min(1.35, vw / 1000));
      pin = parseFloat(getComputedStyle(el).getPropertyValue('--pin')) || 32;
      svgs.forEach(function (g) { g.setAttribute('width', D.W * S); g.setAttribute('height', D.H * S); });
      pinEls.forEach(function (p) { var q = posOf[p.dataset.key]; p.style.left = (q[0] * S) + 'px'; p.style.top = (q[1] * S) + 'px'; });
      wakeAt = -99;
      draw();
    }
    function draw() {
      var p = pointAt(shown), mw = D.W * S, mh = D.H * S;
      // Keep the camera on the sheet: near the ends the fleet drifts off centre.
      var tx = mw <= vw ? (vw - mw) / 2 : Math.min(0, Math.max(vw - mw, fx * vw - p[0] * S));
      var ty = mh <= vh ? (vh - mh) / 2 : Math.min(0, Math.max(vh - mh, fy * vh - p[1] * S));
      // fit: the whole route stays in view and only the marker moves
      // fit: the whole route stays in view and only the marker moves. Held on the
      // sheet, so no strip of bare background shows at an edge (Cam, 2026-12-01).
      if (o.fit) {
        tx = vw / 2 - FIT.cx * S; ty = vh / 2 - FIT.cy * S;
        if (mw >= vw) tx = Math.min(0, Math.max(vw - mw, tx));
        if (mh >= vh) ty = Math.min(0, Math.max(vh - mh, ty));
      }
      layer.style.transform = 'translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0)';
      if (small) {
        dot.style.transform = 'translate3d(' + (p[0] * S).toFixed(1) + 'px,' + (p[1] * S).toFixed(1) + 'px,0)';
      } else {
        // The lead vessel rides just short of the camera point, so it doesn't
        // cover a pin. Rafted, the others sit round it; under way each one is
        // on the course a boat-length behind the one ahead.
        var lead = Math.max(0, shown - pin * 1.25 / S), a = pointAt(lead), gap = pin * 1.3 / S;
        // Which way the channel runs on screen here; held through the bends
        // where it runs straight up or down.
        var ahead = pointAt(lead + 14 / S), dx = (ahead[0] - a[0]) * (speed < 0 ? -1 : 1);
        if (line > 0.05 && Math.abs(dx) > 3 / S) { var f = dx > 0 ? 1 : -1; if (f !== face) { face = f; faces.forEach(function (n) { n.style.transform = 'scaleX(' + face + ')'; }); } }
        boats.forEach(function (b, n) {
          var q = pointAt(Math.max(0, lead - n * gap)), r = VESSELS[n].raft;
          var x = (a[0] * S + r[0] * pin) * (1 - line) + q[0] * S * line, y = (a[1] * S + r[1] * pin) * (1 - line) + q[1] * S * line;
          b.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
        });
      }
      // The wake only needs redrawing once the fleet has moved a visible amount.
      var w = Math.max(0.01, shown - (small ? 0 : pin * 1.25 / S));
      if (Math.abs(w - wakeAt) * S > 1.5) { wakeAt = w; // The wake's stroke doesn't scale with the chart, so its dashes are measured in screen px.
        wake.setAttribute('stroke-dasharray', (w * S).toFixed(1) + ' 999999'); }
    }
    function tick(now) {
      raf = 0;
      var dt = last ? Math.min(64, now - last) : 16;
      last = now;
      shown = direct || reduce ? target : shown + (target - shown) * (1 - Math.exp(-dt / 110));
      fx += (fxT - fx) * (reduce ? 1 : 1 - Math.exp(-dt / 160)); fy += (fyT - fy) * (reduce ? 1 : 1 - Math.exp(-dt / 160));
      // Speed over the ground in screen px/s, smoothed: it decides whether the
      // fleet is strung out or rafted.
      speed += ((shown - prev) * S / (dt / 1000) - speed) * 0.25; prev = shown;
      var want = Math.abs(speed) > 18 || Math.abs(target - shown) * S > 6 ? 1 : 0;
      line += (want - line) * (reduce ? 1 : 1 - Math.exp(-dt / (want ? 260 : 520)));
      draw();
      if (Math.abs(target - shown) > 0.05 || Math.abs(fxT - fx) > 0.0005 || Math.abs(fyT - fy) > 0.0005 || Math.abs(want - line) > 0.004 || Math.abs(speed) > 1) raf = requestAnimationFrame(tick);
      else { last = 0; speed = 0; if (line < 0.01) line = 0; draw(); }
    }
    function run() { if (!raf) raf = requestAnimationFrame(tick); }
    if (window.ResizeObserver) new ResizeObserver(layout).observe(el); else window.addEventListener('resize', layout);
    layout();
    return {
      // set(s): ease toward s. set(s, true): the caller is already easing (the
      // track), so follow it exactly rather than smoothing twice.
      set: function (s, exact) { target = s; direct = !!exact; run(); },
      jump: function (s) { target = shown = prev = s; speed = 0; line = 0; draw(); },
      focus: function (x, y, now) { fxT = x; fyT = y; if (now) { fx = x; fy = y; draw(); } else run(); },
      // Which entry the fleet is at: its pin opens a label, earlier pins go quiet.
      setEntry: function (k) {
        pinEls.forEach(function (p) {
          var lastIdx = -1;
          E.forEach(function (e, n) { if (e.key === p.dataset.key) lastIdx = n; });
          var now = E[k].key === p.dataset.key;
          p.classList.toggle('is-now', now); p.classList.toggle('is-done', lastIdx < k);
          var lab = p.querySelector('.ch-lab');
          if (lab && now) lab.innerHTML = '<i>' + E[k].t + '</i>' + (E[k].place ? ' ' + esc(E[k].place) : '');
        });
      },
      layout: layout,
    };
  }

  // --- saved state: notes, sort order, and the working mission statement -----------
  // Kept in this browser only (localStorage).
  var KEY = 'jt-facilitation-v1', store = { boards: {}, sort: {}, mission: null };
  function load() {
    try { var s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; store = { boards: s.boards || {}, sort: s.sort || {}, mission: typeof s.mission === 'string' ? s.mission : null }; } catch (err) { /* private window */ }
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (err) { /* private window */ } }
  load();

  // --- the mission statement -------------------------------------------------------
  // The draft stays as written at the top. Below it, on the screen where the
  // room wordsmiths it, a working version anyone can type into; it is kept
  // like the notes, and "Copy text" puts it on the clipboard.
  var draftIsPh = /^\[/.test(D.mission), draftText = D.mission.replace(/^\[|\]$/g, '');
  var working = function () { return store.mission != null ? store.mission : draftIsPh ? '' : draftText; };
  // Words flagged for discussion show in red, with a note under the draft (Cam, 2026-12-03).
  function flagged(h) { var f = D.missionFlag && esc(D.missionFlag); return f && h.indexOf(f) >= 0 ? h.replace(f, '<mark class="ms-flag">' + f + '</mark>') : h; }
  function missionHTML(mode) {
    var h = '<div class="ms-draft">' + (draftIsPh && mode !== 'edit' ? '' : '<span class="ms-k">Current draft</span>') + '<p' + (draftIsPh ? ' class="b-ph"' : '') + '>' + flagged(esc(draftText)) + '</p>' + (D.missionNote && !draftIsPh ? '<p class="ms-note">' + esc(D.missionNote) + '</p>' : '') + '</div>';
    if (mode === 'edit') h += '<div class="ms-work"><span class="ms-k">Working version</span><textarea class="ms-in" data-mission rows="4" placeholder="Type the working version here" aria-label="Working version of the mission statement"></textarea><button type="button" class="ms-copy">Copy text</button></div>';
    return '<div class="b-mission ms-' + mode + '">' + h + '</div>';
  }
  function paintMission() { all('[data-mission]').forEach(function (el) { if (document.activeElement !== el) el.value = working(); }); }
  document.addEventListener('input', function (ev) { if (ev.target.matches && ev.target.matches('[data-mission]')) { store.mission = ev.target.value; save(); } });
  document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && ev.target.matches && ev.target.matches('[data-mission]')) ev.target.blur(); });
  document.addEventListener('click', function (ev) {
    if (!ev.target.closest('.ms-copy')) return;
    try { navigator.clipboard.writeText(working()).then(function () { toast('Mission statement copied'); }, function () { toast('Could not copy here'); }); } catch (err) { toast('Could not copy here'); }
  });

  // --- boards: highlights typed on screen, then sorted and prioritised ---------------
  // Every board with the same id shows the same notes, so what is typed at one
  // stop comes back at a later one. A note carries dots (interest) and a star
  // (carry it forward). "Most dots first" re-orders a board for everyone.
  function notes(id, j) {
    // A board can carry a seed list from the build; it shows until that column is edited here.
    var seed = D.boards[id] && D.boards[id].seed;
    var l = (store.boards[id] && store.boards[id][j]) || (seed && seed[j]) || [];
    return l.map(function (n) { return typeof n === 'string' ? { t: n, v: 0, s: false } : n; });
  }
  function setNotes(id, j, l) { store.boards[id] = store.boards[id] || {}; store.boards[id][j] = l; save(); paintBoards(); }
  var DOTS = function (v) { return v > 6 ? '●×' + v : new Array(v + 1).join('●'); };
  function paintBoards() {
    all('[data-board]').forEach(function (bd) {
      var id = bd.dataset.board, ro = bd.dataset.ro === '1', sorted = !!store.sort[id];
      var sb = bd.querySelector('.bd-sort');
      if (sb) sb.setAttribute('aria-pressed', String(sorted));
      all('.bd-col', bd).forEach(function (col) {
        var list = notes(id, +col.dataset.col).map(function (n, k) { return { n: n, k: k }; });
        if (sorted) list.sort(function (a, z) { return (z.n.s - a.n.s) || (z.n.v - a.n.v) || (a.k - z.k); });
        col.querySelector('.bd-notes').innerHTML = list.length ? list.map(function (o) {
          var n = o.n;
          return '<li data-n="' + o.k + '"' + (ro ? '' : ' draggable="true"') + ' class="' + (n.s ? 'is-star' : '') + '"><span class="bd-t">' + esc(n.t) + '</span>' +
            (ro ? (n.v || n.s ? '<span class="bd-tools">' + (n.v ? '<span class="bd-dots">' + DOTS(n.v) + '</span>' : '') + (n.s ? '<span class="bd-st">★</span>' : '') + '</span>' : '')
              : '<span class="bd-tools"><button type="button" class="bd-dot' + (n.v ? ' has' : '') + '" title="Add a dot. Shift-click takes one away." aria-label="Add a dot">' + (n.v ? DOTS(n.v) : '○') + '</button>' +
                '<button type="button" class="bd-star" aria-pressed="' + n.s + '" title="Star: carry this forward" aria-label="Star">★</button>' +
                '<button type="button" class="bd-x" aria-label="Remove this note">×</button></span>') + '</li>';
        }).join('') : '';
      });
    });
  }
  function boardHTML(ref) {
    var def = D.boards[ref.id], ro = !!ref.readonly, cols = def.cols.map(function (c, j) { return { c: c, j: j }; });
    if (ref.only != null) cols = [cols[ref.only]];
    return '<div class="board' + (ref.only != null ? ' board-one' : '') + '" data-board="' + ref.id + '" data-ro="' + (ro ? 1 : 0) + '" style="--n:' + cols.length + '">' +
      (def.rank ? '<div class="bd-bar"><button type="button" class="bd-sort" aria-pressed="false">Most dots first</button></div>' : '') + cols.map(function (o) {
        return '<div class="bd-col" data-col="' + o.j + '">' + (ref.only != null ? '' : '<h4>' + esc(o.c) + '</h4>') + '<ul class="bd-notes"></ul>' +
          (ro ? '' : '<input class="bd-in" type="text" autocomplete="off" placeholder="Add a note" aria-label="Add a note under: ' + esc(o.c) + '">') + '</div>';
      }).join('') + '</div>';
  }
  var where = function (el) { var bd = el.closest('[data-board]'); return { id: bd.dataset.board, j: +el.closest('.bd-col').dataset.col, n: el.closest('li') ? +el.closest('li').dataset.n : -1 }; };
  document.addEventListener('keydown', function (ev) {
    var t = ev.target;
    if (!t.classList || !t.classList.contains('bd-in')) return;
    if (ev.key === 'Escape') { t.blur(); return; }
    if (ev.key !== 'Enter' || !t.value.trim()) return;
    var w = where(t), v = t.value.trim();
    t.value = '';
    setNotes(w.id, w.j, notes(w.id, w.j).concat({ t: v, v: 0, s: false }));
  });
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('.bd-dot, .bd-star, .bd-x, .bd-sort');
    if (!t) return;
    if (t.classList.contains('bd-sort')) { var id = t.closest('[data-board]').dataset.board; store.sort[id] = !store.sort[id]; save(); paintBoards(); return; }
    var w = where(t), l = notes(w.id, w.j);
    if (t.classList.contains('bd-x')) l.splice(w.n, 1);
    else if (t.classList.contains('bd-star')) l[w.n].s = !l[w.n].s;
    else l[w.n].v = Math.max(0, l[w.n].v + (ev.shiftKey ? -1 : 1));
    setNotes(w.id, w.j, l);
  });
  // Drag a note onto another column to move it there.
  var dragged = null;
  document.addEventListener('dragstart', function (ev) { var li = ev.target.closest && ev.target.closest('.bd-notes li[draggable]'); if (li) { dragged = where(li); ev.dataTransfer.effectAllowed = 'move'; try { ev.dataTransfer.setData('text/plain', li.textContent); } catch (err) { /* not needed */ } } });
  document.addEventListener('dragover', function (ev) { if (dragged && ev.target.closest('.bd-col')) ev.preventDefault(); });
  document.addEventListener('drop', function (ev) {
    var col = ev.target.closest('.bd-col');
    if (!dragged || !col) return;
    ev.preventDefault();
    var to = { id: col.closest('[data-board]').dataset.board, j: +col.dataset.col };
    if (to.id === dragged.id && to.j !== dragged.j && col.closest('[data-board]').dataset.ro !== '1') {
      var from = notes(dragged.id, dragged.j), moved = from.splice(dragged.n, 1)[0];
      store.boards[dragged.id][dragged.j] = from;
      setNotes(to.id, to.j, notes(to.id, to.j).concat(moved));
    }
    dragged = null;
  });
  window.addEventListener('storage', function (ev) { if (ev.key === KEY) { load(); paintBoards(); paintMission(); } });
  // Everything collected, as plain text, for pasting into the workshop notes.
  function notesText() {
    return Object.keys(D.boards).map(function (id) {
      return D.boards[id].cols.map(function (c, j) {
        var l = notes(id, j);
        return c + '\n' + (l.length ? l.map(function (n) { return '  - ' + n.t + (n.v ? ' (' + n.v + (n.v === 1 ? ' dot' : ' dots') + ')' : '') + (n.s ? ' [starred]' : ''); }).join('\n') : '  (none)');
      }).join('\n');
    }).join('\n\n') + (working() ? '\n\nMission statement, working version\n  ' + working() : '');
  }

  // --- one screen of content --------------------------------------------------------
  // Anything marked "rv" is revealed one step at a time by the page.
  var CUE = {
    wall: ['On the wall', '<svg class="cue-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z M9 4v14 M15 6v14"/></svg>'],
    pack: ['Table package', '<svg class="cue-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h6l2 2h10v10H3z"/></svg>'],
    poster: ['Posters', '<svg class="cue-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14v11l-5 5H5z M14 20v-5h5"/></svg>'],
    agenda: ['Printed agenda', '<svg class="cue-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18H6z M9 8h6 M9 12h6 M9 16h4"/></svg>'],
  };
  var un = function (s) { return String(s).replace(/^\[|\]$/g, ''); };
  function cuesHTML(b) {
    return b.cues ? '<div class="b-cues">' + b.cues.map(function (c) { return '<span class="cue cue-' + c.kind + '">' + CUE[c.kind][1] + '<b>' + CUE[c.kind][0] + '</b>' + esc(un(c.text)) + '</span>'; }).join('') + '</div>' : '';
  }
  function metaHTML(e) {
    return '<div class="b-meta"><span class="b-when">' + e.when + '</span>' +
      (e.kind === 'session' ? '<span class="b-stop">Stop ' + e.n + (e.place ? ' · ' + esc(e.place) : '') + '</span>' : '<span class="b-stop">' + D.anchor + ' Harbour' + (e.place ? ' · ' + esc(e.place) : '') + '</span>') +
      (e.obj ? '<span class="b-obj">Objective ' + e.obj + '</span>' : '') + '</div>';
  }
  // Diagrams (figs/, built in) and icon rows. fig is a name or a list of names.
  function figHTML(f) {
    var l = [].concat(f);
    return '<div class="b-figs" style="--n:' + l.length + '">' + l.map(function (k) { return '<figure class="b-fig fig-' + k + '">' + (D.figs[k] || '') + '</figure>'; }).join('') + '</div>';
  }
  function iconsHTML(b) {
    return b.icons ? '<ul class="b-icons" data-n="' + b.icons.length + '">' + b.icons.map(function (x) {
      return '<li><svg viewBox="0 0 24 24" class="fi" aria-hidden="true">' + (D.icons[x[0]] || '') + '</svg><span>' + esc(un(x[1])) + '</span></li>';
    }).join('') + '</ul>' : '';
  }
  // Paragraphs, with the icon row after the first line that ends in a colon (or at the end).
  function linesWithIcons(b, cls) {
    var l = b.lines || [], at = l.findIndex(function (x) { return /:\s*$/.test(x); }), h = '';
    l.forEach(function (x, n) { h += '<p class="' + cls + '">' + esc(un(x)) + '</p>'; if (n === at) h += iconsHTML(b); });
    return at < 0 ? h + iconsHTML(b) : h;
  }
  var planRow = function (x) { return '<li class="' + x.kind + '"><i>' + x.t + '</i>' + esc(x.title) + '</li>'; };
  function beatHTML(i) {
    var b = B[i], e = E[b.e], h = '';
    if (b.type === 'arrive') {
      h += '<h2 class="b-title">' + esc(e.title) + '</h2><p class="b-purpose">' + esc(e.purpose) + '</p>' +
        (e.items.length ? '<ul class="b-items">' + (e.lead ? '<li class="b-lead">' + esc(e.lead) + '</li>' : '') + e.items.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' : '');
    } else if (b.type === 'break' || b.type === 'adjourn' || b.type === 'close') {
      h += '<h2 class="b-title">' + esc(e.title) + '</h2>';
      if (b.type === 'adjourn') h += '<p class="b-back">Day Two starts at <b>9:00 am</b>. Coffee from 8:30.</p>';
      if (b.type === 'close') h += '<p class="b-back">' + esc(e.place || '') + '</p>';
    } else if (b.type === 'feature') {
      // A speaker's screen: a large photo beside their words (Lena's welcome, 2026-12-01).
      h += '<div class="ft"><figure class="ft-photo">' + (b.photos || []).map(function (src) { return '<img src="' + esc(src) + '" alt="">'; }).join('') +
        (b.ph ? '<figcaption>' + esc(un(b.ph)) + '</figcaption>' : '') + '</figure><div class="ft-text">' +
        (b.by ? '<p class="b-kicker">' + esc(b.by) + '</p>' : '') + '<h3 class="b-head">' + un(b.head || '') + '</h3>' +
        linesWithIcons(b, 'ft-p') + '</div></div>';
      return '<article class="beat beat-feature" data-beat="' + i + '">' + h + '</article>';
    } else {
      h += '<p class="b-kicker">' + esc(e.title) + '</p><h3 class="b-head">' + un(b.head || '') + '</h3>';
      if (b.by) h += '<p class="b-by">' + esc(b.by) + '</p>';
      if (b.fig && b.type !== 'breakout') h += figHTML(b.fig);
      if (b.icons) h += iconsHTML(b);
      if (b.type === 'objectives') {
        // The three objectives as stops on a course, the target output as the harbour at its end (Cam, 2026-12-01).
        var OBJ_ICON = ['people', 'buoy', 'north'];
        h += '<p class="b-intro">' + esc(D.objIntro) + '</p><div class="obj-route"><span class="or-fleet" aria-hidden="true">' + D.fleet + '</span><ol class="or">' + D.objectives.map(function (x, n) {
          return '<li class="rv"><b>' + x[0] + '</b><span><svg viewBox="0 0 24 24" class="fi" aria-hidden="true">' + (D.icons[OBJ_ICON[n]] || '') + '</svg>' + esc(x[1]) + '</span></li>';
        }).join('') + '<li class="or-end rv"><b>' + D.anchor + '</b><span><em>' + esc(D.target[0]) + '</em>' + esc(D.target[1]) + '</span></li></ol></div>';
      }
      if (b.type === 'dayplan') h += '<ul class="b-plan">' + E.filter(function (x) { return x.day === e.day && x.start >= e.end; }).map(planRow).join('') + '</ul>';
      if (b.type === 'route') {
        h += '<div class="b-route">' + [1, 2].map(function (d) {
          return '<div><p class="b-kicker">' + (d === 1 ? 'Day One · Wed Dec 2' : 'Day Two · Thu Dec 3') + '</p><ul class="b-plan">' + E.filter(function (x) { return x.day === d && (x.kind === 'session' || x.end == null); }).map(planRow).join('') + '</ul></div>';
        }).join('') + '</div>';
      }
      if (b.type === 'nations') h += D.nationLogos ? '<ul class="b-logos">' + D.nations.map(function (x, n) { return '<li><span class="lg">' + D.nationLogos[n] + '</span><span class="lg-n">' + esc(x) + '</span></li>'; }).join('') + '</ul>'
        : '<ul class="b-nations">' + D.nations.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
      if (b.type === 'think') {
        // Someone thinking the questions out into bubbles (Cam, 2026-12-01).
        h += '<div class="think" data-n="' + b.qs.length + '">' + (b.qsHead ? '<p class="th-k">' + esc(b.qsHead) + '</p>' : '') +
          '<svg class="th-person" viewBox="-40 -64 80 76" aria-hidden="true"><circle cx="0" cy="-40" r="17"/><path d="M-30 12 Q-30 -16 0 -16 Q30 -16 30 12 Z"/></svg>' +
          b.qs.map(function (q, n) { return '<div class="th-b th-' + n + '"><i>' + (n + 1) + '</i><span>' + un(q) + '</span><b class="th-t1"></b><b class="th-t2"></b></div>'; }).join('') + '</div>';
      } else if (b.type === 'breakout') {
        h += '<div class="bo' + (b.fig ? ' bo-fig' : '') + '"><div class="bo-main">' + (b.fig ? figHTML(b.fig) : '') + '<ol class="bo-steps">' + b.steps.map(function (x) { return '<li class="rv">' + esc(x) + '</li>'; }).join('') + '</ol></div>' +
          (b.qs ? '<aside class="bo-qs"><h4>' + esc(b.qsHead || 'The questions') + '</h4><ol>' + b.qs.map(function (q) { return '<li>' + un(q) + '</li>'; }).join('') + '</ol></aside>' : '') + '</div>';
      } else if (b.qs) h += '<ol class="b-qs">' + b.qs.map(function (q) { return '<li class="rv">' + un(q) + '</li>'; }).join('') + '</ol>';
      if (b.lines) h += '<ul class="b-lines">' + b.lines.map(function (x) { return '<li class="rv ' + (/^\[/.test(x) ? 'b-ph' : 'b-line') + '">' + esc(un(x)) + '</li>'; }).join('') + '</ul>';
    }
    if (b.photos && b.photos.length && b.type !== 'feature') h += '<div class="b-photos" style="--n:' + b.photos.length + '">' + b.photos.map(function (src) { return '<img src="' + esc(src) + '" alt="">'; }).join('') + '</div>';
    if (b.mission) h += missionHTML(b.mission);
    if (b.ph) h += '<p class="b-ph">' + esc(un(b.ph)) + '</p>';
    if (b.board) h += '<div class="b-board">' + boardHTML(b.board) + '</div>';
    h += cuesHTML(b);
    return '<article class="beat beat-' + b.type + (b.board || b.mission === 'edit' ? ' has-board' : '') + '" data-beat="' + i + '">' + h + '</article>';
  }
  // Between stops.
  function underwayHTML(to) {
    var e = E[B[to].e];
    return '<div class="underway"><span class="u-k">Under way</span><span class="u-next">Next: <b>' + e.t + '</b></span><span class="u-title">' + esc(e.title) + '</span>' + (e.place ? '<span class="u-place">' + esc(e.place) + '</span>' : '') + '</div>';
  }

  // --- a virtual timeline (directions A and C) -----------------------------------
  // Each beat is a short dwell; between two stops there is a stretch of travel
  // in proportion to the distance sailed. The wheel sets where to go and the
  // position eases after it every frame, so a notched mouse wheel and a
  // trackpad both travel smoothly; the keys glide from beat to beat. The dwell
  // is short (about one wheel notch), so scrolling never feels stuck.
  function Track(onChange) {
    var DW = 0.4, P = [], T = [], pos = 0;
    B.forEach(function (b, i) {
      P.push(pos); pos += DW;
      var nx = B[i + 1], d = nx && nx.e !== b.e ? E[nx.e].s - E[b.e].s : 0;
      T.push(d > 0 ? Math.max(0.8, Math.min(3.2, d / 300)) : 0);
      pos += T[i];
    });
    var END = P[P.length - 1] + DW * 0.5, p = 0, goal = 0, anim = 0, loop = 0, lastT = 0, want = null;
    function state(q) {
      var i = 0;
      while (i < B.length - 1 && P[i + 1] <= q) i++;
      var into = q - P[i];
      if (into < DW || !T[i]) return { i: i, travelling: false, s: E[B[i].e].s };
      var u = Math.min(1, (into - DW) / T[i]), a = E[B[i].e].s, z = E[B[i + 1].e].s;
      return { i: i, to: i + 1, travelling: true, u: u, s: a + (z - a) * u * u * (3 - 2 * u) };
    }
    function emit() { onChange(state(p)); }
    function travelBetween(a, z) { var lo = Math.min(a, z), hi = Math.max(a, z), n = 0; B.forEach(function (b, i) { var t0 = P[i] + DW, t1 = t0 + T[i]; n += Math.max(0, Math.min(hi, t1) - Math.max(lo, t0)); }); return n; }
    function glide(target, cap) {
      cancelAnimationFrame(anim); cancelAnimationFrame(loop); loop = 0;
      var p0 = p, t0 = performance.now(), dur = Math.min(cap || 9000, 420 + travelBetween(p0, target) * 1700);
      goal = target;
      if (reduce) { p = target; want = null; emit(); return; }
      (function step(now) {
        // Ease in and out gently (a sine), so the fleet gathers way and slows
        // into the stop instead of lurching.
        var k = Math.min(1, (now - t0) / dur), w = 0.5 - Math.cos(Math.PI * k) / 2;
        p = p0 + (target - p0) * w; emit();
        if (k < 1) anim = requestAnimationFrame(step); else want = null;
      })(t0);
    }
    function go(i, cap) { want = Math.max(0, Math.min(B.length - 1, i)); glide(P[want], cap); }
    function follow(now) {
      var dt = lastT ? Math.min(64, now - lastT) : 16;
      lastT = now;
      p += (goal - p) * (1 - Math.exp(-dt / 130));
      if (Math.abs(goal - p) < 0.0015) { p = goal; loop = 0; lastT = 0; emit(); return; }
      emit();
      loop = requestAnimationFrame(follow);
    }
    window.addEventListener('wheel', function (ev) {
      if (ev.ctrlKey || ev.target.closest('.bd-notes, .scrolls, #jt-help, #jt-zoom, textarea')) return;
      ev.preventDefault();
      cancelAnimationFrame(anim); want = null;
      var dy = ev.deltaMode === 1 ? ev.deltaY * 33 : ev.deltaMode === 2 ? ev.deltaY * 600 : ev.deltaY;
      if (!loop) goal = p;
      goal = Math.max(0, Math.min(END, goal + dy / 300));
      if (reduce) { p = goal; emit(); return; }
      if (!loop) { lastT = 0; loop = requestAnimationFrame(follow); }
    }, { passive: false });
    var api = {
      next: function () { var st = state(p); go((want != null ? want : st.i) + 1); },
      prev: function () { var st = state(p); go(want != null ? want - 1 : st.travelling ? st.i : st.i - 1); },
      go: function (i) { go(i, 2600); },
      home: function () { go(0, 2600); }, end: function () { go(B.length - 1, 2600); },
      jump: function (i) { cancelAnimationFrame(anim); cancelAnimationFrame(loop); loop = 0; want = null; p = goal = P[Math.max(0, Math.min(B.length - 1, i))]; emit(); },
    };
    return api;
  }

  function setAccent(a) { if (a) document.documentElement.dataset.accent = a; else delete document.documentElement.dataset.accent; try { localStorage.setItem('jt-accent', a); } catch (err) { /* private window */ } }
  try { if (localStorage.getItem('jt-accent')) document.documentElement.dataset.accent = localStorage.getItem('jt-accent'); } catch (err) { /* private window */ }

  // --- keys ----------------------------------------------------------------------
  var HELP = [
    ['→  ↓  Space  PgDn', 'Next point, then next screen (sails on when the stop is done)'], ['←  ↑  PgUp', 'Back'], ['1 – 9', 'Jump to that session stop'], ['Home / End', 'Start / end of the journey'],
    ['Hold M', 'Show the journey chart as it stands; let go to come back (or press and hold the corner map)'],
    ['C', 'Accent colour: salal or deep blue'],
    ['Z', 'Open the picture or document on screen; again for the next one'], ['N', 'Copy every note collected to the clipboard'], ['F', 'Fullscreen'], ['?', 'Show or hide this list'],
  ];
  document.body.insertAdjacentHTML('beforeend', '<div id="jt-help" hidden><div class="help-in"><h2>Keys</h2><dl>' + HELP.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('') +
    '</dl><p>Notes typed on a board are kept in this browser only. Scrolling the wheel also travels.</p></div></div><div id="jt-toast" hidden></div>');
  var help = document.getElementById('jt-help'), toastEl = document.getElementById('jt-toast'), toastT = 0;
  function toast(msg) { toastEl.textContent = msg; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { toastEl.hidden = true; }, 2200); }
  help.addEventListener('click', function () { help.hidden = true; });
  // A picture or document opens full screen on a click (or Z, which steps
  // through a screen's pictures); a click, Esc or any travel key closes it.
  document.body.insertAdjacentHTML('beforeend', '<div id="jt-zoom" hidden><img alt=""></div>');
  var zoom = document.getElementById('jt-zoom');
  function peek(on) { document.body.classList.toggle('peek', on); }
  window.addEventListener('keyup', function (ev) { if (ev.key === 'm' || ev.key === 'M') peek(false); });
  window.addEventListener('blur', function () { peek(false); });
  // the same by pressing and holding the corner map
  document.getElementById('port').addEventListener('pointerdown', function (ev) { if (ev.button === 0) { peek(true); ev.preventDefault(); } });
  ['pointerup', 'pointercancel'].forEach(function (t) { window.addEventListener(t, function () { if (document.body.classList.contains('peek')) peek(false); }); });
  function openZoom(src) { zoom.firstChild.src = src; zoom.hidden = false; }
  zoom.addEventListener('click', function () { zoom.hidden = true; });
  document.addEventListener('click', function (ev) { var p = ev.target.closest && ev.target.closest('.b-photos img, .ft-photo img'); if (p) openZoom(p.src); });
  window.addEventListener('keydown', function (ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) return;
    var nav = D.nav || {}, k = ev.key;
    // Hold M: the sheet drops away to show where the fleet is on the full chart,
    // and comes back on release (Cam, 2026-12-01: "take stock of where we are").
    if (k === 'm' || k === 'M') { peek(true); ev.preventDefault(); return; }
    if (k === 'z' || k === 'Z') {
      var pics = all('#content .b-photos img, #content .ft-photo img'), at = zoom.hidden ? -1 : pics.findIndex(function (p) { return p.src === zoom.firstChild.src; });
      if (pics[at + 1]) openZoom(pics[at + 1].src); else zoom.hidden = true;
      ev.preventDefault(); return;
    }
    if (!zoom.hidden && /^(Escape|Arrow|Page| $|Home|End|Backspace)/.test(k)) { zoom.hidden = true; ev.preventDefault(); return; }
    switch (k) {
      case 'ArrowRight': case 'ArrowDown': case 'PageDown': nav.next && nav.next(); break;
      case ' ': ev.shiftKey ? nav.prev && nav.prev() : nav.next && nav.next(); break;
      case 'ArrowLeft': case 'ArrowUp': case 'PageUp': case 'Backspace': nav.prev && nav.prev(); break;
      case 'Home': nav.home && nav.home(); break;
      case 'End': nav.end && nav.end(); break;
      case 'c': case 'C': setAccent(document.documentElement.dataset.accent === 'blue' ? '' : 'blue'); toast(document.documentElement.dataset.accent === 'blue' ? 'Accent: deep blue' : 'Accent: salal'); break;
      case 'n': case 'N':
        try { navigator.clipboard.writeText(notesText()).then(function () { toast('Notes copied'); }, function () { toast('Could not copy here'); }); } catch (err) { toast('Could not copy here'); }
        break;
      case 'f': case 'F':
        try { if (document.fullscreenElement) document.exitFullscreen(); else { var q = document.documentElement.requestFullscreen(); if (q && q.catch) q.catch(function () {}); } } catch (err) { /* F11 still works */ }
        break;
      case '?': case '/': case 'h': case 'H': help.hidden = !help.hidden; break;
      case 'Escape': help.hidden = true; break;
      default:
        if (/^[1-9]$/.test(k)) { var hit = -1; E.forEach(function (e, n) { if (e.kind === 'session' && e.n === +k) hit = n; }); if (hit >= 0 && nav.go) nav.go(first[hit]); break; }
        return;
    }
    ev.preventDefault();
  });

  // Pictures load ahead, so a screen never opens on empty frames.
  B.forEach(function (b) { (b.photos || []).forEach(function (p) { new Image().src = p; }); });

  // Where to start: #b-N opens at beat N.
  var m = /^#b-(\d+)$/.exec(location.hash);
  D.startBeat = m ? Math.max(0, Math.min(B.length - 1, +m[1])) : 0;
  D.remember = function (i) { try { history.replaceState(null, '', '#b-' + i); } catch (err) { /* file:// in some browsers */ } };

  // The contour lines behind the content: put them first inside a container.
  D.decoInto = function (el) { el.insertAdjacentHTML('afterbegin', D.deco); };
  D.Chart = Chart; D.Track = Track; D.beatHTML = beatHTML; D.underwayHTML = underwayHTML; D.metaHTML = metaHTML;
  D.refresh = function () { paintBoards(); paintMission(); };
  D.pointAt = pointAt; D.esc = esc; D.all = all; D.reduce = reduce;
})();
