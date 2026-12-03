/* OdvezemeTo.cz — motion v2. Bez knihoven. Princip: vše se pohybuje doprava (ven). */
(function () {
  "use strict";
  var RM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  /* společný observer: přidá .is-in, jednou */
  function onView(els, cb, opts) {
    if (!("IntersectionObserver" in window) || RM) { els.forEach(function (el) { cb(el); }); return; }
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (e) { if (e.isIntersecting) { cb(e.target); io.unobserve(e.target); } });
    }, opts || { rootMargin: "0px 0px -10% 0px", threshold: 0.15 });
    els.forEach(function (el) { io.observe(el); });
  }
  var addIn = function (el) { el.classList.add("is-in"); };

  /* ---------- 1. scroll progress v hlavičce ---------- */
  var header = $(".site-header");
  if (header) {
    var lastY = window.scrollY, lastT = performance.now(), ticking = false;
    var upd = function () {
      ticking = false;
      var h = document.documentElement.scrollHeight - window.innerHeight;
      var p = h > 0 ? Math.min(1, Math.max(0, window.scrollY / h)) : 0;
      var now = performance.now(), v = Math.min(1, Math.abs(window.scrollY - lastY) / Math.max(1, now - lastT) / 2.5);
      lastY = window.scrollY; lastT = now;
      header.style.setProperty("--p", p.toFixed(4));
      header.style.setProperty("--v", v.toFixed(2));
    };
    window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(upd); } }, { passive: true });
    upd();
  }

  /* ---------- 2. stírání nadpisů + schody ---------- */
  var wipes = $$(".head h2, .page-hero h1, .head .eyebrow, .page-hero .eyebrow, .callout h2, .cta-band h2");
  wipes.forEach(function (el) { el.classList.add("wipe"); });
  /* pozor: IntersectionObserver počítá i clip-path cíle → sledujeme rodičovský blok, ne samotný nadpis */
  var wipeHosts = [];
  wipes.forEach(function (el) { var h = el.parentElement; if (wipeHosts.indexOf(h) < 0) wipeHosts.push(h); });
  onView(wipeHosts, function (h) { Array.prototype.forEach.call(h.children, function (c) { if (c.classList.contains("wipe")) c.classList.add("is-in"); }); },
    { rootMargin: "0px 0px -8% 0px", threshold: 0 });
  onView($$(".stairs"), addIn, { rootMargin: "0px 0px -5% 0px", threshold: 0.5 });

  /* ---------- 3. hero h1: písmena dělají místo ---------- */
  var h1 = $(".hero h1");
  if (h1 && !RM) {
    var i = 0;
    var split = function (node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(function (w) {
            if (!w) return;
            if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(w)); return; }
            var word = document.createElement("span"); word.style.whiteSpace = "nowrap"; word.style.display = "inline-block";
            Array.prototype.forEach.call(w, function (c) {
              var s = document.createElement("span"); s.className = "ch"; s.textContent = c; s.style.setProperty("--i", i++); word.appendChild(s);
            });
            frag.appendChild(word);
          });
          node.replaceChild(frag, n);
        } else if (n.nodeType === 1) split(n);
      });
    };
    h1.setAttribute("aria-label", h1.textContent.replace(/\s+/g, " ").trim());
    split(h1);
    $$(".ch, span", h1).forEach(function (s) { s.setAttribute("aria-hidden", "true"); });
    h1.classList.remove("reveal");
    h1.classList.add("kin");
  }

  /* ---------- 4. počítadla ---------- */
  onView($$(".fact__big"), function (el) {
    var t = el.firstChild;
    if (!t || t.nodeType !== 3) return;
    var target = parseInt(t.textContent, 10);
    if (!target || RM) return;
    var t0 = performance.now(), dur = 1100;
    (function tick(now) {
      var k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 4);
      t.textContent = String(Math.round(target * e));
      if (k < 1) requestAnimationFrame(tick);
    })(t0);
  });

  /* ---------- 5. před/po: jemné postrčení jako nápověda ---------- */
  onView($$(".ba"), function (ba) {
    var r = $('input[type="range"]', ba);
    if (!r || RM) return;
    var touched = false, base = +r.value;
    ["pointerdown", "keydown", "touchstart"].forEach(function (ev) { ba.addEventListener(ev, function () { touched = true; }, { once: true }); });
    setTimeout(function () {
      var t0 = performance.now(), dur = 1600;
      (function tick(now) {
        if (touched) return;
        var k = Math.min(1, (now - t0) / dur);
        var v = base + Math.sin(k * Math.PI * 2) * 14 * (1 - k);
        r.value = v.toFixed(1); r.dispatchEvent(new Event("input"));
        if (k < 1) requestAnimationFrame(tick); else { r.value = base; r.dispatchEvent(new Event("input")); }
      })(t0);
    }, 500);
  }, { threshold: 0.6 });

  /* ---------- 6. kroky: krabička skáče ze schodu na schod ---------- */
  $$(".steps").forEach(function (list) {
    var steps = $$(".step", list);
    if (steps.length < 2) return;
    var hop = document.createElement("span");
    hop.className = "steps__hopper"; hop.setAttribute("aria-hidden", "true"); hop.innerHTML = "<b></b>";
    list.appendChild(hop);
    var cur = -1;
    var place = function (idx, animate) {
      var s = steps[idx], lr = list.getBoundingClientRect(), sr = s.getBoundingClientRect();
      var x = sr.right - lr.left - 34 - 20, y = sr.top - lr.top - 30 - 1;
      hop.style.transform = "translate(" + x + "px," + y + "px)";
      steps.forEach(function (st, j) { st.classList.toggle("is-done", j <= idx); });
      if (animate) { hop.classList.remove("is-hop"); void hop.offsetWidth; hop.classList.add("is-hop"); }
    };
    var update = function () {
      var r = list.getBoundingClientRect(), vh = window.innerHeight;
      var p = (vh * 0.75 - r.top) / Math.max(1, r.height + vh * 0.1);
      var idx = Math.max(0, Math.min(steps.length - 1, Math.floor(p * steps.length)));
      if (idx !== cur) { place(idx, cur !== -1 && !RM); cur = idx; }
    };
    window.addEventListener("scroll", function () { requestAnimationFrame(update); }, { passive: true });
    window.addEventListener("resize", function () { if (cur > -1) place(cur, false); });
    update();
  });

  /* ---------- 7. vyklízecí místnost ---------- */
  $$("[data-room]").forEach(function (room) {
    var stage = $(".room__stage", room), wrap = $(".room__items", room);
    var btn = $("[data-room-go]", room), count = $(".room__count b", room), live = $("[data-room-live]", room);
    /* rozložení věcí v rámečku: x, y(bottom), w, h v % plochy; štítky jsou běžné věci, žádné hodnocení */
    var LAYOUT = [
      { l: "skříň", x: 12, b: 12, w: 13, h: 58 },
      { l: "gauč", x: 25.5, b: 12, w: 26, h: 17 },
      { l: "", x: 27, b: 29, w: 10, h: 11 },
      { l: "krabice", x: 37.5, b: 29, w: 13, h: 13 },
      { l: "", x: 39, b: 42, w: 9, h: 9 },
      { l: "lednice", x: 52, b: 12, w: 11, h: 42 },
      { l: "kolo", x: 63.5, b: 12, w: 15, h: 19, round: true },
      { l: "", x: 15, b: 70, w: 8, h: 8 },
      { l: "lampa", x: 64, b: 31, w: 6, h: 25 },
      { l: "", x: 52.5, b: 54, w: 10, h: 10 },
      { l: "boty", x: 71, b: 31, w: 9, h: 8 }
    ];
    var items = [], left = 0, done = false, interacted = false, playing = false, hintTimer, autoTimer, gen = 0, endTimers = [];

    function setCount() {
      if (count) count.textContent = String(left);
    }
    function build() {
      gen++; playing = false; done = false;
      endTimers.forEach(clearTimeout); endTimers = [];
      wrap.getAnimations && wrap.getAnimations({ subtree: true }).forEach(function (a) { a.cancel(); });
      wrap.innerHTML = ""; items = [];
      room.classList.remove("is-empty", "is-sweep", "is-done");
      LAYOUT.forEach(function (d, k) {
        var el = document.createElement("button");
        el.type = "button";
        el.className = "item" + (d.round ? " item--round" : "") + (d.h > d.w * 2.4 ? " item--tall" : "");
        el.style.left = d.x + "%"; el.style.bottom = d.b + "%"; el.style.width = d.w + "%"; el.style.height = d.h + "%";
        if (d.l) { var lab = document.createElement("span"); lab.textContent = d.l; el.appendChild(lab); }
        el.setAttribute("aria-label", "Odnést: " + (d.l || "krabice"));
        el.dataset.k = k;
        wrap.appendChild(el);
        var it = { el: el, gone: false, x: d.x, w: d.w, b: d.b, h: d.h };
        items.push(it);
        bindDrag(it);
        el.addEventListener("click", function (e) { if (e.detail === 0) { interacted = true; fling(it, 0); } }); /* klávesnice: Enter/mezerník */
      });
      left = items.length; setCount();
      if (btn) { btn.textContent = "Vyklidit"; btn.dataset.state = "go"; }
      scheduleHint();
    }

    function stageW() { return stage.getBoundingClientRect().width; }

    function fling(it, fromX, delay) {
      if (it.gone) return;
      it.gone = true; left--; setCount();
      var sg = gen; setTimeout(function () { if (sg === gen) settle(); }, (delay || 0) + 140);
      var el = it.el, r = el.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      var dist = sr.right - r.left + 60;
      var rot = (Math.random() * 6 - 1.5).toFixed(1);
      el.classList.remove("is-hint");
      el.classList.add("is-moving");
      var kf = RM
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [
            { transform: "translateX(" + fromX + "px)" },
            { transform: "translateX(" + (fromX - 10) + "px) scaleX(.94)", offset: 0.18 },
            { transform: "translateX(" + dist + "px) rotate(" + rot + "deg) scaleX(1.06)" }
          ];
      var a = el.animate(kf, { duration: RM ? 150 : 620, delay: delay || 0, easing: "cubic-bezier(.55,0,.6,1)", fill: "forwards" });
      var myGen = gen;
      a.onfinish = function () {
        if (myGen !== gen) return; /* animace z předchozího naplnění */
        el.style.visibility = "hidden";
        if (items.every(function (i) { return i.gone && i.el.style.visibility === "hidden"; })) finish();
      };
    }

    /* gravitace: co leželo na odneseném kusu, spadne na nejbližší oporu */
    function settle() {
      var FLOOR = 12, changed = true, guard = 0;
      while (changed && guard++ < 6) {
        changed = false;
        items.filter(function (i) { return !i.gone; }).sort(function (a, b) { return a.b - b.b; }).forEach(function (it) {
          var support = FLOOR;
          items.forEach(function (o) {
            if (o === it || o.gone) return;
            var overlap = Math.min(it.x + it.w, o.x + o.w) - Math.max(it.x, o.x);
            var top = o.b + o.h;
            if (overlap > 0.5 && top <= it.b + 0.5 && top > support) support = top;
          });
          if (support < it.b - 0.3) {
            var fall = it.b - support; it.b = support; changed = true;
            it.el.style.transition = "bottom " + Math.round(260 + fall * 14) + "ms cubic-bezier(.5,0,.9,.55)";
            it.el.style.bottom = support + "%";
            it.el.addEventListener("transitionend", function te(e) {
              if (e.propertyName !== "bottom") return;
              it.el.removeEventListener("transitionend", te);
              it.el.style.transition = "";
              if (!RM && !it.gone) it.el.animate([{ transform: "scale(1.08,.86)", transformOrigin: "50% 100%" }, { transform: "none", transformOrigin: "50% 100%" }], { duration: 260, easing: "cubic-bezier(.3,1.6,.5,1)" });
            });
          }
        });
      }
    }

    function finish() {
      if (done) return;
      done = true; playing = false;
      var myGen = gen;
      var later = function (fn, ms) { endTimers.push(setTimeout(function () { if (myGen === gen && done) fn(); }, RM ? 0 : ms)); };
      room.classList.add("is-empty");
      if (live) live.textContent = "Vyklizeno a zameteno. Uděláme místo.";
      later(function () { room.classList.add("is-sweep"); }, 250);
      later(function () { room.classList.add("is-done"); }, 900);
      if (btn) { btn.textContent = "Zaplnit znovu"; btn.dataset.state = "reset"; }
    }

    function playAll() {
      if (playing || done) return;
      playing = true; clearTimers();
      var order = items.filter(function (i) { return !i.gone; })
        .sort(function (a, b) { return b.el.offsetLeft - a.el.offsetLeft; });
      order.forEach(function (it, n) { fling(it, 0, n * (RM ? 0 : 110)); });
    }

    function bindDrag(it) {
      var el = it.el, sx = 0, dx = 0, lastX = 0, lastT = 0, vel = 0, active = false, moved = false;
      el.addEventListener("pointerdown", function (e) {
        if (it.gone || playing || done) return;
        e.preventDefault(); /* žádné označování textu při tažení */
        active = true; moved = false; interacted = true; clearTimers();
        sx = e.clientX; dx = 0; lastX = e.clientX; lastT = performance.now(); vel = 0;
        el.setPointerCapture(e.pointerId);
        el.classList.add("is-drag"); el.classList.remove("is-hint");
      });
      el.addEventListener("pointermove", function (e) {
        if (!active) return;
        dx = Math.max(-30, e.clientX - sx);
        if (Math.abs(dx) > 4) moved = true;
        var now = performance.now(); vel = (e.clientX - lastX) / Math.max(1, now - lastT); lastX = e.clientX; lastT = now;
        el.style.transform = "translateX(" + dx + "px) rotate(" + Math.max(-4, Math.min(4, vel * 3)) + "deg)";
        el.classList.toggle("is-moving", dx > 20);
      });
      var end = function () {
        if (!active) return;
        active = false; el.classList.remove("is-drag");
        if (!moved) { el.style.transform = ""; fling(it, 0); return; } /* klik/ťuk = odnést */
        if (dx > stageW() * 0.18 || vel > 0.6) { el.style.transform = ""; fling(it, dx); }
        else {
          el.classList.remove("is-moving");
          el.animate([{ transform: el.style.transform }, { transform: "translateX(-6px)" }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.3,1.5,.5,1)" });
          el.style.transform = "";
        }
      };
      el.addEventListener("pointerup", end);
      el.addEventListener("pointercancel", end);
    }

    function clearTimers() { clearTimeout(hintTimer); clearTimeout(autoTimer); items.forEach(function (i) { i.el.classList.remove("is-hint"); }); }
    function scheduleHint() {
      if (RM) return;
      clearTimers();
      hintTimer = setTimeout(function () {
        if (interacted) return;
        var target = items.filter(function (i) { return !i.gone; }).sort(function (a, b) { return b.el.offsetLeft - a.el.offsetLeft; })[0];
        if (target) target.el.classList.add("is-hint");
      }, 1400);
      autoTimer = setTimeout(function () { if (!interacted && room.dataset.visible === "1") playAll(); }, 7000);
    }

    if (btn) btn.addEventListener("click", function () {
      interacted = true;
      if (btn.dataset.state === "reset") { build(); interacted = true; clearTimers(); }
      else playAll();
    });

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (en) {
        en.forEach(function (e) { room.dataset.visible = e.isIntersecting ? "1" : "0"; });
      }, { threshold: 0.5 }).observe(room);
    }
    build();
  });

  /* ---------- 8. film: jednou se přehraje, zůstane na závěrečné kartě ---------- */
  $$("[data-film]").forEach(function (fig) {
    var v = $("video", fig), bar = $(".film__progress", fig), replay = $("[data-film-replay]", fig), snd = $("[data-film-sound]", fig);
    if (!v) return;
    var played = false;
    var play = function () { var p = v.play(); if (p && p.catch) p.catch(function () {}); };
    v.addEventListener("timeupdate", function () { if (v.duration) bar.style.setProperty("--fp", (v.currentTime / v.duration).toFixed(3)); });
    v.addEventListener("ended", function () { bar.style.setProperty("--fp", 1); });
    if (!RM && "IntersectionObserver" in window) {
      new IntersectionObserver(function (en) {
        en.forEach(function (e) {
          if (e.isIntersecting && !played) { played = true; play(); }
          else if (!e.isIntersecting && !v.paused) v.pause();
        });
      }, { threshold: 0.6 }).observe(v);
    }
    if (replay) replay.addEventListener("click", function () { v.currentTime = 0; played = true; play(); });
    if (snd) snd.addEventListener("click", function () {
      played = true;
      if (!v.muted) { v.muted = true; snd.textContent = "Se zvukem"; return; }
      var t = (v.duration && v.currentTime < v.duration - 0.05) ? v.currentTime : 0;
      if (v.dataset.sound !== "1") {
        v.dataset.sound = "1";
        Array.prototype.slice.call(v.querySelectorAll("source")).forEach(function (el) { v.removeChild(el); }); /* titulky (track) zůstávají */
        v.src = "/assets/video/reel-1280-zvuk.mp4";
        v.addEventListener("loadedmetadata", function once() { v.removeEventListener("loadedmetadata", once); v.currentTime = t; play(); });
        v.load();
      } else if (t === 0) { v.currentTime = 0; }
      v.muted = false; play();
      snd.textContent = "Bez zvuku";
    });
  });
})();
