/* OdvezemeTo.cz — experimentální layout v3 (parallax, páska, horizontální kroky, otevírání rámečku). Bez knihoven. */
(function () {
  "use strict";
  var RM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var vh = window.innerHeight, vw = window.innerWidth;
  window.addEventListener("resize", function () { vh = window.innerHeight; vw = window.innerWidth; measure(); frame(); });

  var giants = $$(".giant"), ribbons = $$(".ribbon"), hsteps = $$(".hsteps[data-hscroll]"), openings = $$(".opening");

  /* ---------- páska: duplikace obsahu na plnou šířku ---------- */
  var ribbonPaused = false;
  try { ribbonPaused = localStorage.getItem("ribbonPaused") === "1"; } catch (e) {}
  ribbons.forEach(function (rb) {
    var track = rb.querySelector(".ribbon__track"), set = rb.querySelector(".ribbon__set");
    if (!track || !set) return;
    set.setAttribute("aria-hidden", "false");
    while (track.scrollWidth < vw * 3) { var c = set.cloneNode(true); c.setAttribute("aria-hidden", "true"); track.appendChild(c); }
    rb._w = set.getBoundingClientRect().width; rb._x = -rb._w; rb._track = track;
    if (RM) return;
    /* WCAG 2.2.2: pohyb delší než 5 s musí jít zastavit — tlačítko + pauza při najetí myší */
    var btn = document.createElement("button");
    btn.type = "button"; btn.className = "ribbon__toggle";
    var paint = function () {
      var p = !!rb._paused;
      btn.setAttribute("aria-pressed", String(p));
      btn.setAttribute("aria-label", p ? "Spustit běžící pásku" : "Zastavit běžící pásku");
      btn.innerHTML = p
        ? '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>'
        : '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="2.5" width="3.5" height="11" rx="1" fill="currentColor"/><rect x="9.5" y="2.5" width="3.5" height="11" rx="1" fill="currentColor"/></svg>';
    };
    rb._paused = ribbonPaused;
    btn.addEventListener("click", function () {
      ribbonPaused = !rb._paused;
      try { localStorage.setItem("ribbonPaused", ribbonPaused ? "1" : "0"); } catch (e) {}
      ribbons.forEach(function (r) { r._paused = ribbonPaused; if (r._paint) r._paint(); });
    });
    rb.addEventListener("mouseenter", function () { rb._hover = true; });
    rb.addEventListener("mouseleave", function () { rb._hover = false; });
    rb._paint = paint; paint();
    rb.appendChild(btn);
  });

  /* ---------- horizontální kroky: změření výšky ---------- */
  function measure() {
    hsteps.forEach(function (hs) {
      var track = hs.querySelector(".hsteps__track");
      if (!track) return;
      /* pin jen tam, kde se karty vejdou na výšku; jinak obyčejná mřížka bez scroll-jacku */
      hs._pin = vw >= 900 && vh >= 720 && !RM;
      hs.classList.toggle("is-pin", hs._pin);
      hs._dist = Math.max(0, track.scrollWidth - vw);
      if (hs._pin) hs.style.setProperty("--hs-h", (vh + hs._dist + vh * 0.25) + "px");
      else { hs.style.removeProperty("--hs-h"); hs.style.removeProperty("--hx"); }
    });
  }
  measure();

  var lastY = window.scrollY, vel = 0, t0 = performance.now();

  function frame() {
    var y = window.scrollY;
    /* parallax obřích slov: posun doprava úměrný scrollu přes sekci */
    giants.forEach(function (g) {
      var r = g.parentElement.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      var p = (vh - r.top) / (vh + r.height);
      g.style.setProperty("--px", (p * vw * 0.22).toFixed(1));
    });
    /* horizontální kroky */
    hsteps.forEach(function (hs) {
      if (!hs._pin) { (hs._panels || (hs._panels = $$(".hpanel", hs))).forEach(function (pn) { pn.classList.add("is-active"); }); return; }
      var r = hs.getBoundingClientRect();
      var p = Math.min(1, Math.max(0, -r.top / Math.max(1, hs.offsetHeight - vh)));
      hs.style.setProperty("--hx", (-p * hs._dist).toFixed(1) + "px");
      hs.style.setProperty("--hp", p.toFixed(4));
      var panels = hs._panels || (hs._panels = $$(".hpanel", hs));
      var idx = Math.min(panels.length - 1, Math.floor(p * panels.length * 0.999 + 0.15));
      panels.forEach(function (pn, i) { pn.classList.toggle("is-active", i <= idx); });
    });
    /* otevírání rámečku */
    openings.forEach(function (op) {
      var r = op.getBoundingClientRect();
      var p = Math.min(1, Math.max(0, (vh - r.top) / (vh * 0.7)));
      op.style.setProperty("--open", RM ? 1 : (1 - Math.pow(1 - p, 3)).toFixed(3));
    });
  }

  /* páska: konstantní pohyb doprava + zrychlení podle rychlosti scrollu */
  function loop(now) {
    var dt = Math.min(50, now - t0); t0 = now;
    var y = window.scrollY;
    vel = vel * 0.9 + Math.abs(y - lastY) * 0.1; lastY = y;
    ribbons.forEach(function (rb) {
      if (!rb._track || RM || rb._paused || rb._hover) return;
      var r = rb.getBoundingClientRect();
      if (r.bottom < -50 || r.top > vh + 50) return;
      rb._x += dt * (0.05 + Math.min(1.2, vel * 0.06));
      if (rb._x >= 0) rb._x -= rb._w;
      rb._track.style.transform = "translate3d(" + rb._x.toFixed(1) + "px,0,0)";
    });
    requestAnimationFrame(loop);
  }

  var ticking = false;
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(function () { ticking = false; frame(); }); } }, { passive: true });
  frame();
  if (!RM && ribbons.length) requestAnimationFrame(loop);

  /* obří fakta: naplnění při vstupu */
  var facts = $$(".bigfact");
  if ("IntersectionObserver" in window && !RM) {
    var io = new IntersectionObserver(function (en) { en.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }); }, { threshold: 0.5 });
    facts.forEach(function (f, i) { f.style.transitionDelay = (i * 120) + "ms"; io.observe(f); });
  } else facts.forEach(function (f) { f.classList.add("is-in"); });
})();
