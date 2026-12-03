/* OdvezemeTo.cz — formulář „Cena z fotek do 24 hodin“ (klient)
 *
 * - validace sdíleným schématem (src/lib/shared/quote-schema.ts) na blur/input a při odeslání
 * - fotky se po výběru hned zmenší v prohlížeči a nahrávají (Vercel Blob, v MOCK režimu přes /api/upload)
 * - odeslání JSONem na /api/poptavka; výpadek sítě / 5xx / 429 = hláška v role="alert", nic se neztratí
 * - bez JavaScriptu se formulář odešle klasicky (multipart) na /api/poptavka
 * Funguje pro každý form[data-quote] na stránce zvlášť.
 */
import {
  ALLOWED_PHOTO_TYPES, LIMITS, MESSAGES, PHOTO_EXT, draftPrefix, validateField,
} from "../lib/shared/quote-schema";

const VALIDATED = ["adresa", "patro", "jmeno", "kontakt", "poznamka", "souhlas"];
const ERROR_ORDER = ["typ", "fotky", "adresa", "patro", "jmeno", "kontakt", "poznamka", "souhlas", "turnstile"];
const CONCURRENCY = 3;

const TEXT = {
  network: "Odeslání se nepovedlo. Zkontrolujte připojení a zkuste to prosím znovu. Vyplněné údaje i fotky zůstaly.",
  rate: "Teď toho přišlo moc najednou. Zkuste to prosím za chvíli.",
  retry: "Zkusit znovu",
  sending: "Odesíláme…",
  tooMany: `Najednou můžete poslat nejvýš ${LIMITS.maxPhotos} fotek – další jsme vynechali.`,
  uploadFailed: "Nahrání se nepovedlo. Zkusíme to znovu při odeslání.",
};

class HttpError extends Error {
  constructor(status, message) { super(message || `HTTP ${status}`); this.status = status; }
}

function uuid() {
  if (window.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/* ---------- režim nahrávání (jednou za stránku) ---------- */

let uploadInfoPromise = null;
function getUploadInfo() {
  if (!uploadInfoPromise) {
    uploadInfoPromise = fetch("/api/upload", { headers: { accept: "application/json" } })
      .then((r) => { if (!r.ok) throw new HttpError(r.status); return r.json(); })
      .catch((e) => { uploadInfoPromise = null; throw e; });
  }
  return uploadInfoPromise;
}

/* ---------- zmenšení fotky v prohlížeči ---------- */

function photoType(file) {
  const t = (file.type || "").toLowerCase();
  if (ALLOWED_PHOTO_TYPES.includes(t)) return t;
  if (!t && /\.(heic|heif)$/i.test(file.name)) return /\.heif$/i.test(file.name) ? "image/heif" : "image/heic";
  if (t === "image/jpg") return "image/jpeg";
  return null;
}

async function prepareImage(file, type) {
  const original = { blob: file, type, width: undefined, height: undefined };
  if (typeof createImageBitmap !== "function") return original;
  let bmp;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return original; // např. HEIC, které prohlížeč neumí dekódovat → pošleme beze změny
  }
  const { width, height } = bmp;
  const scale = Math.min(1, LIMITS.maxImageSide / Math.max(width, height));
  if (scale === 1 && type === "image/jpeg" && file.size <= 1.5 * 1024 * 1024) {
    bmp.close?.();
    return { blob: file, type, width, height };
  }
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) { bmp.close?.(); return original; }
  ctx.fillStyle = "white"; // průhledné PNG → bílé pozadí místo černého
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", LIMITS.jpegQuality));
  if (!blob) return original;
  if (scale === 1 && blob.size >= file.size && type !== "image/heic" && type !== "image/heif") {
    return { blob: file, type, width, height };
  }
  return { blob, type: "image/jpeg", width: w, height: h };
}

/* ---------- přenos ---------- */

function xhrPut(url, blob, type, onProgress, signal) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", type);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    xhr.onload = () => {
      let body = null;
      try { body = JSON.parse(xhr.responseText); } catch { /* prázdné tělo */ }
      if (xhr.status >= 200 && xhr.status < 300 && body && body.ok) resolve(body);
      else reject(new HttpError(xhr.status, body && body.error));
    };
    xhr.onerror = () => reject(new HttpError(0));
    xhr.onabort = () => reject(new DOMException("aborted", "AbortError"));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(blob);
  });
}

async function fetchClientToken(pathname, draftId, signal) {
  const r = await fetch("/api/upload", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      type: "blob.generate-client-token",
      payload: { pathname, clientPayload: JSON.stringify({ draftId }), multipart: false },
    }),
    signal,
  });
  const body = await r.json().catch(() => null);
  if (!r.ok || !body || !body.clientToken) throw new HttpError(r.status, body && body.error);
  return body.clientToken;
}

/* ---------- jeden formulář ---------- */

function initForm(form) {
  const startedAt = performance.now();
  const draftId = uuid();
  const fileInput = form.querySelector('input[type="file"]');
  const drop = form.querySelector(".drop");
  const list = form.querySelector(".drop__list");
  const btn = form.querySelector('button[type="submit"]');
  const btnHtml = btn ? btn.innerHTML : "";
  const alertBox = form.querySelector(".form__alert");
  const honeypot = form.querySelector('input[name="website"]');
  /** @type {any[]} */
  const photos = [];
  let sending = false;
  let notice = null;

  const byName = (n) => form.querySelector(`[name="${n}"]`);
  const fieldValue = (el) => (el.type === "checkbox" ? el.checked : el.value);

  /* ----- chyby u polí ----- */

  function errorElFor(el) {
    const wrap = el.closest(".field");
    if (!wrap) return { wrap: null, err: null };
    let err = wrap.querySelector(".err");
    if (!err) {
      err = document.createElement("span");
      err.className = "err";
      err.id = `${form.id || "q"}-${el.name}-e-${Math.random().toString(36).slice(2, 7)}`;
      wrap.appendChild(err);
      el.setAttribute("aria-describedby", [el.getAttribute("aria-describedby"), err.id].filter(Boolean).join(" "));
    }
    return { wrap, err };
  }

  function setError(el, msg) {
    if (!el) return;
    const { wrap, err } = errorElFor(el);
    if (err) {
      if (err.dataset.default === undefined) err.dataset.default = err.textContent || "";
      err.textContent = msg || err.dataset.default;
    }
    if (el.type !== "radio") el.setAttribute("aria-invalid", msg ? "true" : "false");
    if (wrap) wrap.classList.toggle("has-error", Boolean(msg));
  }

  function validateEl(el) {
    const msg = validateField(el.name, fieldValue(el));
    setError(el, msg);
    return !msg;
  }

  VALIDATED.forEach((name) => {
    const el = byName(name);
    if (!el) return;
    el.addEventListener("blur", () => { if (el.type !== "checkbox" && (el.value || !el.required)) validateEl(el); });
    el.addEventListener("input", () => { if (el.getAttribute("aria-invalid") === "true") validateEl(el); });
    el.addEventListener("change", () => { if (el.getAttribute("aria-invalid") === "true") validateEl(el); });
  });

  /* ----- alert (síť / limit) ----- */

  function clearAlert() { if (alertBox) alertBox.replaceChildren(); }
  function showAlert(text, withRetry) {
    if (!alertBox) return;
    const p = document.createElement("p");
    p.textContent = text;
    alertBox.replaceChildren(p);
    if (withRetry) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn--ghost btn--sm form__retry";
      b.textContent = TEXT.retry;
      b.addEventListener("click", () => submit());
      alertBox.appendChild(b);
    }
  }

  function setBusy(busy) {
    sending = busy;
    if (!btn) return;
    btn.disabled = busy;
    if (busy) btn.textContent = TEXT.sending;
    else btn.innerHTML = btnHtml;
  }

  /* ----- fotky ----- */

  function render(item) {
    let li = item.li;
    if (!li) {
      li = document.createElement("li");
      li.className = "drop__item";
      const name = document.createElement("span");
      name.className = "drop__name";
      name.textContent = item.name;
      const status = document.createElement("span");
      status.className = "drop__status";
      const pct = document.createElement("span");
      pct.className = "drop__pct";
      pct.setAttribute("aria-hidden", "true");
      const bar = document.createElement("span");
      bar.className = "drop__bar";
      bar.setAttribute("aria-hidden", "true");
      bar.appendChild(document.createElement("span"));
      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "drop__remove";
      rm.textContent = "Odebrat";
      rm.setAttribute("aria-label", `Odebrat fotku ${item.name}`);
      rm.addEventListener("click", () => removePhoto(item));
      li.append(name, status, pct, bar, rm);
      item.li = li;
      list.appendChild(li);
    }
    li.dataset.state = item.status;
    const statusText = {
      pending: "Čeká na nahrání",
      preparing: "Připravujeme",
      uploading: "Nahráváme",
      done: "Nahráno",
      error: item.error || TEXT.uploadFailed,
    }[item.status];
    const statusEl = li.querySelector(".drop__status");
    if (statusEl.textContent !== statusText) statusEl.textContent = statusText;
    const pct = item.status === "uploading" ? Math.round(item.progress * 100) : item.status === "done" ? 100 : 0;
    li.querySelector(".drop__pct").textContent = item.status === "uploading" ? `${pct} %` : "";
    li.querySelector(".drop__bar > span").style.width = `${pct}%`;
  }

  function activeCount() { return photos.length; }

  function setNotice(text) {
    if (notice) { notice.remove(); notice = null; }
    if (!text || !list) return;
    notice = document.createElement("li");
    notice.className = "drop__note";
    notice.textContent = text;
    list.appendChild(notice);
  }

  function newDeferred(item) {
    item.done = new Promise((res) => { item.resolve = res; });
  }

  function addFiles(files) {
    if (!list) return;
    setNotice(null);
    let skipped = 0;
    Array.from(files).forEach((file) => {
      if (activeCount() >= LIMITS.maxPhotos) { skipped++; return; }
      const item = { id: uuid(), file, name: file.name || "fotka", status: "pending", progress: 0, error: "", retryable: false, li: null, ctrl: null };
      newDeferred(item);
      photos.push(item);
      const type = photoType(file);
      if (!type) fail(item, MESSAGES.fotkaBadType, false);
      else { item.type = type; render(item); }
    });
    if (skipped) setNotice(TEXT.tooMany);
    const fotkyErr = fileInput && fileInput.closest(".field");
    if (fotkyErr && fotkyErr.classList.contains("has-error")) setError(fileInput, null);
    pump();
  }

  function fail(item, msg, retryable) {
    item.status = "error";
    item.error = msg;
    item.retryable = retryable;
    render(item);
    item.resolve();
  }

  function pump() {
    const running = photos.filter((p) => p.status === "preparing" || p.status === "uploading").length;
    let slots = CONCURRENCY - running;
    for (const item of photos) {
      if (slots <= 0) break;
      if (item.status === "pending") { slots--; processItem(item); }
    }
  }

  async function processItem(item) {
    item.ctrl = new AbortController();
    const { signal } = item.ctrl;
    item.status = "preparing";
    item.progress = 0;
    render(item);
    try {
      const prepared = await prepareImage(item.file, item.type);
      if (signal.aborted) return;
      if (prepared.blob.size > LIMITS.maxPhotoBytes) { fail(item, MESSAGES.fotkaTooBig, false); return; }
      const pathname = `${draftPrefix(draftId)}${uuid()}.${PHOTO_EXT[prepared.type]}`;
      const info = await getUploadInfo();
      if (signal.aborted) return;
      item.status = "uploading";
      render(item);
      const onProgress = (f) => { item.progress = Math.min(1, f); render(item); };
      if (info.mode === "direct") {
        const qs = new URLSearchParams({ draftId, pathname });
        await xhrPut(`/api/upload?${qs}`, prepared.blob, prepared.type, onProgress, signal);
      } else {
        const token = await fetchClientToken(pathname, draftId, signal);
        const { put } = await import("@vercel/blob/client");
        await put(pathname, prepared.blob, {
          access: "private", token, contentType: prepared.type, abortSignal: signal,
          onUploadProgress: (e) => onProgress(e.percentage / 100),
        });
      }
      if (signal.aborted) return;
      Object.assign(item, { status: "done", progress: 1, pathname, size: prepared.blob.size, width: prepared.width, height: prepared.height });
      render(item);
      item.resolve();
    } catch (err) {
      if (signal.aborted || (err && err.name === "AbortError")) return;
      const status = err && err.status;
      if (status === 429) fail(item, TEXT.rate, true);
      else if (status === 413) fail(item, MESSAGES.fotkaTooBig, false);
      else if (status === 415) fail(item, MESSAGES.fotkaBadType, false);
      else if (status === 400) fail(item, (err && err.message) || MESSAGES.fotkyInvalid, false);
      else fail(item, TEXT.uploadFailed, true);
    } finally {
      pump();
    }
  }

  function removePhoto(item) {
    const idx = photos.indexOf(item);
    if (idx === -1) return;
    if (item.ctrl) item.ctrl.abort();
    photos.splice(idx, 1);
    item.resolve();
    const next = photos[idx] || photos[idx - 1];
    if (item.li) item.li.remove();
    setNotice(null);
    if (next && next.li) next.li.querySelector(".drop__remove").focus();
    else if (fileInput) fileInput.focus();
    pump();
  }

  function retryFailed() {
    photos.forEach((p) => {
      if (p.status === "error" && p.retryable) {
        p.status = "pending"; p.error = ""; p.retryable = false;
        newDeferred(p);
        render(p);
      }
    });
    pump();
  }

  if (fileInput) {
    fileInput.addEventListener("change", () => {
      if (fileInput.files && fileInput.files.length) addFiles(fileInput.files);
      fileInput.value = ""; // stejnou fotku jde vybrat znovu; data drží seznam
    });
  }
  if (drop) {
    ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => {
      drop.classList.add("is-over");
      if (e.target !== fileInput) e.preventDefault();
    }));
    ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove("is-over")));
    drop.addEventListener("drop", (e) => {
      if (e.target === fileInput) return; // vstup si soubory převezme sám (change)
      e.preventDefault();
      if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
    });
  }

  /* ----- odeslání ----- */

  function showServerErrors(errors) {
    let first = null;
    let alertText = "";
    for (const key of ERROR_ORDER.concat(Object.keys(errors))) {
      const msg = errors[key];
      if (!msg) continue;
      let el = null;
      if (key === "fotky") el = fileInput;
      else if (key === "turnstile") el = form.querySelector(".form__turnstile .cf-turnstile, .form__turnstile");
      else el = byName(key);
      if (key === "turnstile" && el) {
        const wrap = el.closest(".field");
        if (wrap) { const err = wrap.querySelector(".err"); if (err) err.textContent = msg; wrap.classList.add("has-error"); }
        if (window.turnstile) try { window.turnstile.reset(); } catch { /* widget není */ }
        alertText = alertText || msg;
        continue;
      }
      if (el && el.closest(".field")) {
        setError(el, msg);
        if (!first) first = el;
      } else {
        alertText = alertText || msg;
      }
      delete errors[key];
    }
    if (alertText) showAlert(alertText, false);
    if (first) first.focus();
    else if (alertBox) alertBox.focus?.();
  }

  async function submit() {
    if (sending) return;
    clearAlert();
    let firstBad = null;
    VALIDATED.forEach((name) => {
      const el = byName(name);
      if (el && !validateEl(el) && !firstBad) firstBad = el;
    });
    if (firstBad) { firstBad.focus(); return; }

    setBusy(true);
    retryFailed();
    await Promise.all(photos.map((p) => p.done));

    const stuck = photos.filter((p) => p.status === "error" && p.retryable);
    if (stuck.length) {
      const rate = stuck.some((p) => p.error === TEXT.rate);
      setBusy(false);
      showAlert(rate ? TEXT.rate : TEXT.network, !rate);
      return;
    }

    const typ = form.querySelector('input[name="typ"]:checked');
    const tsInput = form.querySelector('[name="cf-turnstile-response"]');
    const payload = {
      typ: typ ? typ.value : undefined,
      adresa: byName("adresa").value,
      patro: byName("patro") ? byName("patro").value : undefined,
      jmeno: byName("jmeno").value,
      kontakt: byName("kontakt").value,
      poznamka: byName("poznamka") ? byName("poznamka").value : undefined,
      souhlas: byName("souhlas").checked,
      draftId,
      photos: photos.filter((p) => p.status === "done").map((p) => ({
        pathname: p.pathname, size: p.size,
        ...(p.width ? { width: p.width, height: p.height } : {}),
      })),
      sourcePage: location.pathname,
      website: honeypot ? honeypot.value : "",
      elapsedMs: Math.round(performance.now() - startedAt),
      turnstileToken: tsInput ? tsInput.value : undefined,
    };

    let res;
    try {
      res = await fetch(form.getAttribute("action") || "/api/poptavka", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(payload),
      });
    } catch {
      setBusy(false);
      showAlert(TEXT.network, true);
      return;
    }
    const body = await res.json().catch(() => null);
    if (res.ok && body && body.ok) {
      const okTitle = form.querySelector(".form__success-t");
      if (okTitle && !payload.photos.length) okTitle.textContent = "Poptávku máme. Děkujeme.";
      form.classList.add("is-sent");
      const ok = form.querySelector(".form__success");
      if (ok) { ok.setAttribute("tabindex", "-1"); ok.focus(); }
      return;
    }
    setBusy(false);
    if (res.status === 429) showAlert(TEXT.rate, false);
    else if ((res.status === 400 || res.status === 413) && body && body.errors) showServerErrors({ ...body.errors });
    else showAlert(TEXT.network, true);
  }

  form.addEventListener("submit", (e) => { e.preventDefault(); submit(); });
}

document.querySelectorAll("form[data-quote]").forEach(initForm);
