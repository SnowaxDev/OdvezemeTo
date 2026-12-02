/* OdvezemeTo.cz — interakce (bez knihoven) */
(function () {
  "use strict";
  var doc = document.documentElement;
  doc.classList.remove("no-js"); doc.classList.add("js");

  /* header stín po scrollu */
  var header = document.querySelector(".site-header");
  var mcta = document.querySelector(".mcta");
  var hero = document.querySelector(".hero, .page-hero");
  function onScroll() {
    var y = window.scrollY;
    if (header) header.classList.toggle("is-scrolled", y > 8);
    if (mcta) {
      var limit = hero ? hero.offsetTop + hero.offsetHeight - 120 : 400;
      var nearForm = document.querySelector("#cena-z-fotek");
      var hide = false;
      if (nearForm) {
        var r = nearForm.getBoundingClientRect();
        hide = r.top < window.innerHeight && r.bottom > 0;
      }
      mcta.classList.toggle("is-visible", y > limit && !hide);
    }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* mobilní menu: fokus dovnitř, past na Tab, Escape, zámek scrollu */
  var toggle = document.querySelector(".menu-toggle");
  var mnav = document.getElementById("mobile-nav");
  if (toggle && mnav) {
    var focusables = function () { return [toggle].concat(Array.prototype.slice.call(mnav.querySelectorAll("a[href], button"))); };
    var setMenu = function (open, restore) {
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Zavřít menu" : "Otevřít menu");
      mnav.classList.toggle("is-open", open);
      document.body.classList.toggle("menu-open", open);
      if (open) { var first = mnav.querySelector("a[href]"); if (first) setTimeout(function () { first.focus(); }, 60); }
      else if (restore) toggle.focus();
    };
    toggle.addEventListener("click", function () { setMenu(toggle.getAttribute("aria-expanded") !== "true", false); });
    mnav.addEventListener("click", function (e) { if (e.target.closest("a[href]")) setMenu(false, false); });
    document.addEventListener("keydown", function (e) {
      if (!mnav.classList.contains("is-open")) return;
      if (e.key === "Escape") { setMenu(false, true); return; }
      if (e.key === "Tab") {
        var f = focusables(), i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
        else if (i === -1) { e.preventDefault(); f[0].focus(); }
      }
    });
    window.addEventListener("resize", function () { if (window.innerWidth >= 1100 && mnav.classList.contains("is-open")) setMenu(false, false); });
  }

  /* dropdown Služby */
  document.querySelectorAll(".nav__item").forEach(function (item) {
    var btn = item.querySelector(".nav__trigger");
    if (!btn) return;
    btn.addEventListener("click", function (e) {
      e.stopPropagation();
      /* menu otevřené najetím myší: první klik ho nezavře (jinak hover otevře a klik hned zavře) */
      var hov = item.dataset.hov === "1"; item.dataset.hov = "0";
      var open = hov ? true : item.classList.toggle("is-open");
      if (hov) item.classList.add("is-open");
      btn.setAttribute("aria-expanded", String(open));
    });
    item.addEventListener("mouseenter", function () { if (matchMedia("(hover:hover)").matches) { if (!item.classList.contains("is-open")) item.dataset.hov = "1"; item.classList.add("is-open"); btn.setAttribute("aria-expanded", "true"); } });
    item.addEventListener("mouseleave", function () { item.dataset.hov = "0"; if (matchMedia("(hover:hover)").matches) { item.classList.remove("is-open"); btn.setAttribute("aria-expanded", "false"); } });
    item.addEventListener("keydown", function (e) { if (e.key === "Escape" && item.classList.contains("is-open")) { item.classList.remove("is-open"); btn.setAttribute("aria-expanded", "false"); btn.focus(); } });
    item.addEventListener("focusout", function (e) { if (!item.contains(e.relatedTarget)) { item.classList.remove("is-open"); btn.setAttribute("aria-expanded", "false"); } });
  });
  document.addEventListener("click", function () {
    document.querySelectorAll(".nav__item.is-open").forEach(function (i) {
      i.classList.remove("is-open");
      var b = i.querySelector(".nav__trigger"); if (b) b.setAttribute("aria-expanded", "false");
    });
  });

  /* před / po slider */
  document.querySelectorAll(".ba").forEach(function (ba) {
    var range = ba.querySelector('input[type="range"]');
    if (!range) return;
    function set() { ba.style.setProperty("--pos", range.value + "%"); range.setAttribute("aria-valuetext", range.value + " % strana před"); }
    range.addEventListener("input", set);
    set();
  });

  /* reveal — posun doprava */
  var reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && reveals.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("is-in"); });
  }

  /* formulář „cena z fotek" */
  document.querySelectorAll("form[data-quote]").forEach(function (form) {
    var drop = form.querySelector(".drop");
    var file = form.querySelector('input[type="file"]');
    var list = form.querySelector(".drop__list");
    function renderFiles(files) {
      if (!list) return;
      list.innerHTML = "";
      Array.prototype.slice.call(files, 0, 12).forEach(function (f) {
        var li = document.createElement("li"); li.textContent = f.name; list.appendChild(li);
      });
      if (files.length > 12) { var more = document.createElement("li"); more.textContent = "+ " + (files.length - 12) + " dalších"; list.appendChild(more); }
    }
    if (drop && file) {
      ["dragenter", "dragover"].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.add("is-over"); }); });
      ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove("is-over"); }); });
      file.addEventListener("change", function () { renderFiles(file.files); });
    }

    function validate(field) {
      var wrap = field.closest(".field");
      var ok = field.checkValidity();
      field.setAttribute("aria-invalid", ok ? "false" : "true");
      if (wrap) wrap.classList.toggle("has-error", !ok);
      return ok;
    }
    form.querySelectorAll("[required]").forEach(function (f) {
      f.addEventListener("blur", function () { if (f.value) validate(f); });
      f.addEventListener("input", function () { if (f.getAttribute("aria-invalid") === "true") validate(f); });
      f.addEventListener("change", function () { if (f.getAttribute("aria-invalid") === "true") validate(f); });
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var firstBad = null;
      form.querySelectorAll("[required]").forEach(function (f) { if (!validate(f) && !firstBad) firstBad = f; });
      if (firstBad) { firstBad.focus(); return; }
      var btn = form.querySelector('button[type="submit"]');
      if (btn) { btn.disabled = true; btn.textContent = "Odesíláme…"; }
      /* TODO: napojit na backend (Formspree / vlastní endpoint). Do té doby jen potvrzení. */
      setTimeout(function () {
        form.classList.add("is-sent");
        var ok = form.querySelector(".form__success");
        if (ok) { ok.setAttribute("tabindex", "-1"); ok.focus(); }
      }, 700);
    });
  });

  /* rok v patičce */
  var yr = document.querySelector("[data-year]");
  if (yr) yr.textContent = new Date().getFullYear();
})();
