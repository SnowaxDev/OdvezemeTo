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

    var errBox = form.querySelector(".form__error");
    var btn = form.querySelector('button[type="submit"]');
    var btnHtml = btn ? btn.innerHTML : "";
    function showError(msg) {
      if (!errBox) { alert(msg); return; }
      errBox.textContent = msg; errBox.hidden = false;
      errBox.setAttribute("tabindex", "-1"); errBox.focus();
    }
    function resetBtn() { if (btn) { btn.disabled = false; btn.innerHTML = btnHtml; } }

    /* fotky z mobilu zmenšíme na ~1600 px JPEG (rychlé odeslání, limit serveru 4,5 MB) */
    function shrink(f) {
      if (!/^image\//.test(f.type) || !window.createImageBitmap) return Promise.resolve(f);
      return createImageBitmap(f).then(function (bmp) {
        var max = 1600, k = Math.min(1, max / Math.max(bmp.width, bmp.height));
        var c = document.createElement("canvas");
        c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
        c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
        if (bmp.close) bmp.close();
        return new Promise(function (res) {
          c.toBlob(function (b) {
            if (!b || b.size >= f.size) return res(f);
            res(new File([b], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }));
          }, "image/jpeg", 0.82);
        });
      }).catch(function () { return f; }); /* např. HEIC mimo Safari: pošleme originál */
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (errBox) errBox.hidden = true;
      var firstBad = null;
      form.querySelectorAll("[required]").forEach(function (f) { if (!validate(f) && !firstBad) firstBad = f; });
      if (firstBad) { firstBad.focus(); return; }
      if (!window.fetch || !window.FormData) { form.submit(); return; }
      if (btn) { btn.disabled = true; btn.textContent = "Odesíláme…"; }
      var files = file ? Array.prototype.slice.call(file.files, 0, 12) : [];
      Promise.all(files.map(shrink)).then(function (small) {
        var fd = new FormData(form);
        fd.delete("fotky");
        small.forEach(function (f) { fd.append("fotky", f, f.name); });
        return fetch(form.getAttribute("action"), { method: "POST", body: fd, headers: { Accept: "application/json" } });
      }).then(function (r) {
        return r.json().catch(function () { return { ok: false, chyba: r.status === 413 ? "Fotky jsou dohromady moc velké. Pošlete jich méně, zbytek domluvíme." : "Poptávku se nepodařilo odeslat. Zkuste to prosím znovu." }; });
      }).then(function (res) {
        if (res.ok) {
          form.classList.add("is-sent");
          var ok = form.querySelector(".form__success");
          if (ok) { ok.setAttribute("tabindex", "-1"); ok.focus(); }
          return;
        }
        resetBtn();
        var focusEl = null, general = res.chyba || "";
        Object.keys(res.chyby || {}).forEach(function (k) {
          var el = form.querySelector('[name="' + k + '"]');
          var wrap = el && el.closest(".field");
          var msg = wrap && wrap.querySelector(".err");
          if (el && msg) {
            msg.textContent = res.chyby[k]; el.setAttribute("aria-invalid", "true"); wrap.classList.add("has-error");
            if (!focusEl) focusEl = el;
          } else if (!general) general = res.chyby[k];
        });
        if (general) showError(general);
        else if (focusEl) focusEl.focus();
        if (window.turnstile) try { window.turnstile.reset(); } catch (_) {}
      }).catch(function () {
        resetBtn();
        showError("Nepodařilo se spojit se serverem. Zkontrolujte připojení k internetu a zkuste to znovu – vyplněné údaje zůstaly.");
      });
    });
  });

  /* rok v patičce */
  var yr = document.querySelector("[data-year]");
  if (yr) yr.textContent = new Date().getFullYear();
})();
