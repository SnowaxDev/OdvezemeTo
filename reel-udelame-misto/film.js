// Uděláme místo — OdvezemeTo: pure function of time. window.seek(t) paints frame t (lib/motion.js).
// Timing in beats (u) on the measured grid (112 bpm). Plan: docs/shotlist.md, look: docs/style_guide.md.
// One continuous space: the logo's open frame is the room. It starts full of grey clutter blocks and
// is emptied beat by beat, every object leaving RIGHT through the open side; at the end the empty
// room shrinks into the logo icon and the violet box slides out.
import * as M from './lib/motion.js';

const { W, H, FORMAT, E, prog, lerp, clamp, springU, SPRING, spring, wobble, bump, font, mix, rrect, GRID } = M;

// Brand tokens (assets/brand.json css vars). One accent: violet.
// Palette v2 "Noc & světlo" (brand-spec.md): chalk / night / lilac blocks; violet only for actions.
const C = {
  violet: '#7B3CF0', deep: '#5A22C8', ink: '#140D22', air: '#CDB8FF', airDim: '#BEB2DE', paper: '#FAF8F4',
  muted: '#5C536B', line: '#E6E0EC', white: '#FFFFFF', clutter: '#8B857D',
};
// Two themes. Light (chalk) for the full room and the photos; dark (night) from the b12 cut onward,
// with lilac blocks (stairs, the lit room). Never violet text on night: accents there are lilac.
const LIGHT = {
  bg: C.paper, frame: C.ink, text: C.ink, sub: C.muted, accent: C.violet, speed: C.violet,
  clutter: [C.clutter, mix(C.clutter, C.paper, 0.3), mix(C.clutter, C.paper, 0.55)],   // BEFORE state only
  cell: C.line, cellText: C.muted, ctaShadow: C.deep,
};
const DARK = {
  bg: C.ink, frame: C.paper, text: C.white, sub: C.airDim, accent: C.air, speed: C.air,
  clutter: [C.clutter, mix(C.clutter, C.paper, 0.3), mix(C.clutter, C.paper, 0.55)],   // same greys: the wipe changes only the night around them
  cell: C.air, cellText: C.ink, ctaShadow: C.air,
};
let T = LIGHT;
const D = 'Display', UI = 'UI';
const P = FORMAT.portrait;
const pick = FORMAT.pick;

// ---------------------------------------------------------------- hits (sfx.mjs voices them)
const HITS = [
  [0, 'hook: stack settles', 'thud', { gain: 0.35 }],
  [2, 'front block nudges', 'tick'],
  [4, 'Byt po rodičích? + blocks drop in', 'thud', { gain: 0.4 }],
  [4.3, 'last block lands', 'tok', { pitch: 'D4', gain: 0.18 }],
  [6, 'subline', 'tick'],
  [8, 'drop: block whips out, card in', 'whoosh+click', { len: 0.5 }],
  [9, 'tile 1 lands in dropzone', 'pop', { pitch: 'F5' }],
  [10, 'tile 2', 'pop', { pitch: 'A5' }],
  [11, 'tile 3', 'pop', { pitch: 'C6' }],
  [12, 'night wipe lands + odometer starts', 'whoosh+tick', { len: 0.4, from: 300, to: 2400, gain: 0.22 }],
  [12.25, 'odometer', 'tick'],
  [12.5, '"2" lands', 'tick'],
  [12.75, 'odometer', 'tick'],
  [13, '"4" lands: 24 hodin', 'bell', { pitch: 'C6', gain: 0.22 }],
  [14, 'block out', 'whoosh', { len: 0.35, from: 500, to: 3000 }],
  [15, 'block out', 'whoosh', { len: 0.35, from: 600, to: 3400 }],
  [16, 'stair 1 + block out', 'whoosh+tick', { len: 0.3, from: 600, to: 3200 }],
  [16.5, 'stair 2 + block out', 'whoosh+tick', { len: 0.3, from: 700, to: 3500 }],
  [17, 'stair 3 + block out', 'whoosh+tick', { len: 0.3, from: 800, to: 3800 }],
  [17.5, 'stair 4 + block out', 'whoosh+tick', { len: 0.3, from: 900, to: 4100 }],
  [18, 'stair 5 + block out', 'whoosh+tick', { len: 0.3, from: 1000, to: 4400 }],
  [18.5, 'stair 6 + block out', 'whoosh+tick', { len: 0.3, from: 1100, to: 4700 }],
  [19, 'stair 7 (violet) + volley', 'blip+click', { pitch: 'D6', gain: 0.2 }],
  [19.25, 'volley', 'click', { gain: 0.32 }],
  [19.5, 'volley', 'click', { gain: 0.2 }],
  [19.75, 'volley, last block out', 'click', { gain: 0.22 }],
  [20, 'lift: the empty room opens (score carries it)'],
  [21, '"místo." lands', 'bell', { pitch: 'A5', gain: 0.16 }],
  [22, 'tracking opens', 'blip', { pitch: 'D6', gain: 0.12 }],
  [23, 'tracking opens', 'blip', { pitch: 'E6', gain: 0.12 }],
  [24, 'end card: room lands as the icon', 'impact', { gain: 0.32 }],
  [24.5, 'box slides out', 'pop+whoosh', { len: 0.2, from: 900, to: 5000, pitch: 'A5', gain: 0.5 }],
  [24.75, 'wordmark: Odveze', 'click', { gain: 0.5 }],
  [25, 'wordmark: meTo.cz', 'tick'],
  [25.5, 'slogan + CTA', 'bell', { pitch: 'D6', gain: 0.25 }],
];

// ---------------------------------------------------------------- helpers
const SIG = (s) => [16 * s, 4 * s, 16 * s, 16 * s];          // signature card radius, sharp top-right
function sigRect(ctx, x, y, w, h, s = 1) { ctx.beginPath(); ctx.roundRect(x, y, w, h, SIG(s)); }

// exit to the right with a little anticipation (inBack), finished ~0.25 beat after uout
const outX = (u, uout, dist = W * 1.2) => dist * E.inBack(prog(u, uout - 0.42, uout + 0.02), 0.6);
// enter from the left on a snappy spring
const inX = (u, uin, dist) => -(1 - springU(u, uin, SPRING.snappy)) * dist;

function measure(ctx, str, f, track = 0) {
  ctx.font = f; ctx.letterSpacing = `${track}px`;
  const w = ctx.measureText(str).width - track;
  ctx.letterSpacing = '0px';
  return w;
}
function fit(ctx, str, weight, fam, maxW, max, trackEm = 0) {
  let s = max;
  while (s > 10 && measure(ctx, str, font(s, weight, fam), trackEm * s) > maxW) s -= 2;
  return s;
}
// A line of words, each sliding in from the left with a stagger; the line leaves right as a block.
function words(ctx, parts, x, y, size, weight, fam, { uin, uout = 99, stag = 0.12, dist = 600, trackEm = -0.025, track } = {}, u) {
  if (u < uin - 0.05 || u > uout + 0.35) return;
  const f = font(size, weight, fam), tr = track ?? trackEm * size;
  ctx.font = f; ctx.letterSpacing = `${tr}px`;
  const space = ctx.measureText(' ').width;
  let cx = x;
  const ox = outX(u, uout);
  parts.forEach(([w, col], i) => {
    ctx.font = f; ctx.letterSpacing = `${tr}px`;
    const ww = ctx.measureText(w).width;
    const dx = inX(u, uin + i * stag, dist);
    ctx.fillStyle = col; ctx.textAlign = 'left';
    ctx.fillText(w, cx + dx + ox, y);
    cx += ww + space;
  });
  ctx.letterSpacing = '0px';
}
function clipRect(ctx, x, y, w, h) { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); }

// speed lines: the icon's two violet bars trailing a moving object (lengths 17:24)
function speedLines(ctx, bx, by, bw, bh, v, alpha = 1) {
  const len = clamp(v * 0.11, 0, pick({ '16x9': 420, '9x16': 360 }));
  if (len < 10) return;
  const th = clamp(bh * 0.1, 7, 16), gap = th * 1.6;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = T.speed;
  const L1 = len * 17 / 24, L2 = len;
  rrect(ctx, bx - gap - L1, by + bh * 0.3 - th / 2, L1, th, th / 2); ctx.fill();
  rrect(ctx, bx - gap - L2, by + bh * 0.62 - th / 2, L2, th, th / 2); ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- the room (the logo's open frame)
// rect = [x, y, w, h, stroke, radius] of the stroke-centred path; the right side is open.
const ICON = pick({ '16x9': { s: 2.0, ix: 290, iy: 165 }, '9x16': { s: 2.4, ix: 62, iy: 360 } });
const iconBracket = (I) => [I.ix + 20 * I.s, I.iy + 22 * I.s, 58 * I.s, 84 * I.s, 12 * I.s, 14 * I.s];
const ROOM_KEYS = pick({
  '16x9': [
    [0, [110, 150, 700, 780, 26, 56]],
    [19.85, [190, 110, 1540, 860, 34, 84], SPRING.gentle],
    [23.85, iconBracket(ICON), { stiffness: 210, damping: 19 }],
  ],
  '9x16': [
    [0, [72, 250, 858, 640, 24, 52]],
    [7.85, [72, 250, 380, 340, 18, 36], SPRING.snappy],
    [11.85, [72, 250, 858, 560, 24, 52], SPRING.snappy],
    [19.85, [72, 250, 858, 1220, 30, 72], SPRING.gentle],
    [23.85, iconBracket(ICON), { stiffness: 210, damping: 19 }],
  ],
});
// positions linear, sizes in log space (a zoom reads as a constant-rate dolly)
function room(u) {
  const enc = (r) => [r[0], r[1], Math.log(r[2]), Math.log(r[3]), Math.log(r[4]), Math.log(r[5])];
  let v = enc(ROOM_KEYS[0][1]);
  for (let i = 1; i < ROOM_KEYS.length; i++) {
    const [uk, val, cfg] = ROOM_KEYS[i];
    const k = springU(u, uk, cfg);
    if (k === 0) break;
    const a = enc(ROOM_KEYS[i - 1][1]), b = enc(val);
    v = v.map((x, j) => x + (b[j] - a[j]) * k);
  }
  const [x, y, w, h, sw, r] = [v[0], v[1], Math.exp(v[2]), Math.exp(v[3]), Math.exp(v[4]), Math.exp(v[5])];
  const pad = sw * 0.75;
  return { x, y, w, h, sw, r, ix0: x + sw / 2 + pad, ix1: x + w - pad * 0.4, iy0: y + sw / 2 + pad, iy1: y + h - sw / 2 - pad };
}
function drawRoom(ctx, R) {
  const { x, y, w, h, sw, r } = R;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + w, y); ctx.lineTo(x + r, y); ctx.arcTo(x, y, x, y + r, r);
  ctx.lineTo(x, y + h - r); ctx.arcTo(x, y + h, x + r, y + h, r); ctx.lineTo(x + w, y + h);
  ctx.lineWidth = sw; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = T.frame; ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- clutter blocks
// columns in normalized interior coords (x 0 = inner left wall, 1 = open side; y 1 = floor).
// Stacks list floor-up. exit: the beat the block clears; mode: out | tile. Order is top-of-stack first.
const COLS = [
  { x: 0.03, w: 0.25, b: [['k1', 0.30, 0, 19.75], ['k2', 0.22, 1, 19.0], ['k3', 0.18, 2, 17.5], ['k14', 0.12, 0, 11, 'tile', 4.3, -1.5]] },
  { x: 0.30, w: 0.20, b: [['k4', 0.42, 1, 19.5], ['k5', 0.20, 0, 18.5], ['k6', 0.14, 2, 17.0], ['k16', 0.10, 1, 10, 'tile', 4.0, 1.2]] },
  { x: 0.52, w: 0.235, b: [['k7', 0.18, 0, 19.25], ['k8', 0.26, 2, 18.0], ['k9', 0.16, 1, 16.5], ['k10', 0.14, 0, 15.0]] },
  { x: 0.78, w: 0.19, b: [['k11', 0.24, 1, 16.0], ['k12', 0.20, 0, 14.0], ['k13', 0.16, 2, 9, 'tile'], ['k15', 0.14, 1, 8.0, 'out', 4.15, 1.5]] },
];
const GAP = 0.014;
const BLOCKS = [];
COLS.forEach((c, ci) => {
  let top = 1;
  c.b.forEach(([id, h, tint, exit, mode = 'out', dropIn = null, tilt = 0]) => {
    BLOCKS.push({ id, ci, x: c.x, w: c.w, y: top - h, h, tint, exit, mode, dropIn, tilt });
    top -= h + GAP;
  });
});
const TILE_ORDER = { k13: 0, k16: 1, k14: 2 };

// phone card: the real "cena z fotek" form (assets/shots/phone_form_kontakt.png, 1074 x 4500)
const FORM = { w: 1074, h: 4497, zone: [82, 1018, 992, 1816] };
const CARD = pick({
  '16x9': { x: 1444, y: 128, w: 380, h: 822, clipX: 900, clipY: 0, dist: 640 },
  '9x16': { x: 500, y: 255, w: 430, h: 930, clipX: 468, clipY: 0, dist: 520 },
});
function cardGeom(u) {
  const dx = inX(u, 7.82, CARD.dist) + outX(u, 12);
  const s = CARD.w / FORM.w;
  const sy = 260 * E.inOutCubic(prog(u, 10, 11.8));         // the real form scrolls toward the dropzone
  return { x: CARD.x + dx, y: CARD.y, w: CARD.w, h: CARD.h, s, sy };
}
function tileTarget(u, i) {
  const G = cardGeom(u);
  const [zx0, zy0, zx1] = FORM.zone;
  const zw = zx1 - zx0, ts = zw * 0.2, gapx = zw * 0.06;
  const sx = zx0 + (zw - 3 * ts - 2 * gapx) / 2 + i * (ts + gapx);
  const sy = zy0 + zw * 0.07;
  return { x: G.x + sx * G.s, y: G.y + (sy - G.sy) * G.s, w: ts * G.s, h: ts * G.s };
}

function blockRect(b, R, u) {
  const Wi = R.ix1 - R.ix0, Hi = R.iy1 - R.iy0;
  let x = R.ix0 + b.x * Wi, y = R.iy0 + b.y * Hi, w = b.w * Wi, h = b.h * Hi;
  // frame 0: the stack is settling its last few per cent
  y -= Hi * 0.05 * (1 - springU(u, -0.22, SPRING.bouncy));
  // b4: the three late blocks drop in from above
  if (b.dropIn != null) y -= (1 - springU(u, b.dropIn - 0.25, SPRING.bouncy)) * Hi * 0.9;
  // b4: column 4 shuffles a slot right as they land
  if (b.ci === 3) x += Wi * 0.015 * springU(u, 4, SPRING.bouncy) - Wi * 0.015;
  // b2: the front block nudges toward the open side
  if (b.id === 'k13') x += Wi * 0.035 * bump(u, 2.2, 0.35);
  return { x, y, w, h };
}

function drawBlock(ctx, x, y, w, h, col, tilt = 0, sq = 0) {
  ctx.save();
  ctx.translate(x + w / 2, y + h);
  ctx.rotate(tilt * Math.PI / 180);
  ctx.scale(1 + sq, 1 - sq);
  rrect(ctx, -w / 2, -h, w, h, Math.min(5, w / 6)); ctx.fillStyle = col; ctx.fill();
  ctx.restore();
}

function drawClutter(ctx, u, R) {
  if (u > 20.3) return;
  const lean = 0.045 * E.inOutSine(prog(u, 7, 7.8)) * (1 - springU(u, 8, SPRING.bouncy));
  const moving = [];
  for (const b of BLOCKS) {
    if (b.dropIn != null && u < b.dropIn - 0.25) continue;
    const r = blockRect(b, R, u);
    const live = u < b.exit - (b.mode === 'tile' ? 0.55 : 0.3);
    if (live) {
      const sk = lean * (R.iy1 - (r.y + r.h));     // lean: tops move toward the open side
      const sq = b.dropIn != null ? 0.06 * wobble(u - b.dropIn, 2.4, 6) : 0.03 * wobble(u + 0.05, 2.2, 6);
      ctx.save(); ctx.translate(sk, 0);
      ctx.transform(1, 0, -lean, 1, 0, 0); ctx.translate(lean * (r.y + r.h), 0);
      drawBlock(ctx, r.x, r.y, r.w, r.h, T.clutter[b.tint], b.tilt, sq);
      ctx.restore();
    } else moving.push([b, r]);
  }
  return moving;
}

// a leaving block: anticipation, then accelerate right through the open side, speed lines trailing
function exitDx(u, b, r) {
  const p = prog(u, b.exit - 0.42, b.exit + 0.45);
  const D = W + 300 - r.x;
  const pull = 0.04 * r.w * Math.sin(Math.PI * clamp(p / 0.3)) * (p < 0.3 ? 1 : 0);
  return D * p ** 3 - pull;
}
function drawMoving(ctx, u, R, moving) {
  for (const [b, r] of moving) {
    if (b.mode === 'out') {
      if (u > b.exit + 0.5) continue;
      const dx = exitDx(u, b, r), v = (exitDx(u + 0.02, b, r) - exitDx(u - 0.02, b, r)) / 0.04;
      const lift = -r.h * 0.06 * clamp(prog(u, b.exit - 0.42, b.exit - 0.2));
      speedLines(ctx, r.x + dx, r.y + lift, r.w, r.h, v);
      drawBlock(ctx, r.x + dx, r.y + lift, r.w, r.h, T.clutter[b.tint], b.tilt * (1 - prog(u, b.exit - 0.4, b.exit)));
    } else {
      drawTile(ctx, u, b, r);
    }
  }
}

// a block flies into the real form's photo dropzone and becomes a "photo" tile
function tileRect(u, b, r) {
  const i = TILE_ORDER[b.id], T = tileTarget(u, i);
  const p = E.inOutCubic(prog(u, b.exit - 0.55, b.exit));
  const sx = r.x + r.w / 2, sy = r.y + r.h / 2, tx = T.x + T.w / 2, ty = T.y + T.h / 2;
  const cx = lerp(sx, tx, p), cy = lerp(sy, ty, p) - Math.sin(Math.PI * p) * pick({ '16x9': 140, '9x16': 110 });
  const w = r.w * (T.w / r.w) ** p, h = r.h * (T.h / r.h) ** p;
  return { cx, cy, w, h, p };
}
function drawTile(ctx, u, b, r) {
  if (u > 12.6) return;
  const t = tileRect(u, b, r);
  if (t.p < 1) {
    const t2 = tileRect(u + 0.02, b, r), t1 = tileRect(u - 0.02, b, r);
    speedLines(ctx, t.cx - t.w / 2, t.cy - t.h / 2, t.w, t.h, (t2.cx - t1.cx) / 0.04);
  }
  const pop = t.p >= 1 ? 0.08 * wobble(u - b.exit, 2.6, 6) : 0;
  const w = t.w * (1 + pop), h = t.h * (1 + pop);
  const x = t.cx - w / 2, y = t.cy - h / 2;
  const s = clamp(w / 120, 0.3, 1);
  ctx.save();
  sigRect(ctx, x, y, w, h, s * t.p + 0.3 * (1 - t.p)); ctx.fillStyle = T.clutter[b.tint]; ctx.fill();
  if (t.p > 0.6) { ctx.lineWidth = 2.5 * clamp((t.p - 0.6) / 0.4); ctx.strokeStyle = C.violet; ctx.stroke(); }
  ctx.restore();
}

// ---------------------------------------------------------------- scenes in the message lane
function lane() {
  return pick({ '16x9': { x: 900, r: 1824 }, '9x16': { x: 72, r: 930 } });
}

function sceneQuestions(ctx, u) {
  if (u > 8.4) return;
  const L = lane();
  if (!P) clipRect(ctx, L.x - 4, 0, W, H); else clipRect(ctx, 0, 900, W, 700);
  // S1 "Plný sklep?"
  const s1 = pick({ '16x9': 168, '9x16': 205 });
  const y1 = pick({ '16x9': 470, '9x16': 1130 });
  words(ctx, [['Plný', T.text]], L.x, y1, s1, 900, D, { uin: -0.4, uout: 4, dist: 700 }, u);
  words(ctx, [['sklep?', T.text]], L.x, y1 + s1 * 0.98, s1, 900, D, { uin: -0.22, uout: 4.06, dist: 700 }, u);
  // S2 "Byt po rodičích?" + subline
  const s2 = fit(ctx, 'rodičích?', 900, D, L.r - L.x, pick({ '16x9': 150, '9x16': 180 }), -0.025);
  const y2 = pick({ '16x9': 430, '9x16': 1110 });
  words(ctx, [['Byt', T.text], ['po', T.text]], L.x, y2, s2, 900, D, { uin: 3.88, uout: 8, dist: 700 }, u);
  words(ctx, [['rodičích?', T.text]], L.x, y2 + s2 * 0.98, s2, 900, D, { uin: 4.0, uout: 8.05, dist: 700 }, u);
  const ss = pick({ '16x9': 50, '9x16': 48 });
  words(ctx, [['Sklep,', T.sub], ['půda,', T.sub], ['garáž,', T.sub], ['celý', T.sub], ['dům.', T.sub]],
    L.x + 4, y2 + s2 * 0.98 + ss * 2.2, ss, 600, UI, { uin: 6, uout: 8.1, stag: 0.06, dist: 500, trackEm: 0 }, u);
  ctx.restore();
}

function scenePhone(ctx, u, IMG) {
  if (u < 7.78 || u > 12.5) return;
  const G = cardGeom(u);
  clipRect(ctx, CARD.clipX, CARD.clipY, W, H);
  // hard offset shadow (no blur), lags the card by 2 frames
  const lag = cardGeom(u - 0.025);
  sigRect(ctx, lag.x + 12, lag.y + 12, G.w, G.h, 1.4); ctx.fillStyle = C.deep; ctx.fill();
  ctx.save();
  sigRect(ctx, G.x, G.y, G.w, G.h, 1.4); ctx.fillStyle = C.white; ctx.fill(); ctx.clip();
  if (IMG.form) ctx.drawImage(IMG.form, 0, G.sy, FORM.w, G.h / G.s, G.x, G.y, G.w, G.h);
  ctx.restore();
  sigRect(ctx, G.x, G.y, G.w, G.h, 1.4); ctx.lineWidth = 3; ctx.strokeStyle = C.ink; ctx.stroke();
  ctx.restore();
  // headline
  if (!P) clipRect(ctx, 896, 0, W, H); else clipRect(ctx, 0, 1200, W, 400);
  const hs = pick({ '16x9': fit(ctx, 'Pošlete', 900, D, 500, 128, -0.025), '9x16': fit(ctx, 'Pošlete', 900, D, 858, 132, -0.025) });
  const hx = pick({ '16x9': 900, '9x16': 72 }), hy = pick({ '16x9': 470, '9x16': 1335 });
  words(ctx, [['Pošlete', T.text]], hx, hy, hs, 900, D, { uin: 7.9, uout: 12, dist: 600 }, u);
  words(ctx, [['fotky.', T.text]], hx, hy + hs * 0.98, hs, 900, D, { uin: 8.02, uout: 12.05, dist: 600 }, u);
  ctx.restore();
}

function scene24(ctx, u) {
  if (u < 11.7 || u > 16.4 || T === LIGHT) return;   // night-only shot: revealed by the wipe
  const L = lane();
  if (!P) clipRect(ctx, L.x - 4, 0, W, H); else clipRect(ctx, 0, 860, W, 760);
  const ox = outX(u, 16);
  const big = pick({ '16x9': 340, '9x16': 330 });
  const by = pick({ '16x9': 650, '9x16': 1270 });
  // "Cena do"
  words(ctx, [['Cena', T.text], ['do', T.text]], L.x, by - big * 0.84, pick({ '16x9': 76, '9x16': 70 }), 800, D, { uin: 11.75, uout: 16, dist: 600 }, u);
  // "24" odometer
  ctx.save(); ctx.translate(ox + inX(u, 11.75, 500), 0);
  const f = font(big, 900, D);
  const w2 = measure(ctx, '2', f, -0.03 * big);
  const roll = (d, x, u0, u1) => {
    const v = d * E.outCubic(prog(u, u0, u1)), lh = big * 1.08;
    const settle = big * 0.04 * M.ring(u - u1, 2.4, 6);
    ctx.save(); ctx.beginPath(); ctx.rect(x - 20, by - big * 0.79, big, big * 0.82); ctx.clip();
    ctx.font = f; ctx.fillStyle = T.accent; ctx.textAlign = 'left';
    for (let n = 0; n <= d; n++) ctx.fillText(String(n), x, by - (v - n) * lh + settle);
    ctx.restore();
  };
  roll(2, L.x, 11.75, 12.5);
  roll(4, L.x + w2 - 0.03 * big, 12.1, 13);
  ctx.restore();
  // "hodin"
  const w24 = measure(ctx, '24', font(big, 900, D), -0.03 * big);
  const hx = L.x + w24 + pick({ '16x9': 26, '9x16': 18 }), hsz = pick({ '16x9': 150, '9x16': 118 });
  if (u < 15.5) clipRect(ctx, hx - 4, 0, W, H); else ctx.save();
  words(ctx, [['hodin', T.text]], hx, by, hsz, 900, D, { uin: 13, uout: 16.05, dist: 420 }, u);
  ctx.restore();
  // subline
  const sub = [['Písemně.', T.sub], ['Bez', T.sub], ['prohlídky,', T.sub], ['bez', T.sub], ['závazku.', T.sub]];
  words(ctx, sub, L.x + 4, by + pick({ '16x9': 110, '9x16': 100 }), pick({ '16x9': 50, '9x16': 46 }), 600, UI, { uin: 14, uout: 16.1, stag: 0.05, dist: 500, trackEm: 0 }, u);
  ctx.restore();
}

function sceneStairs(ctx, u) {
  if (u < 15.8 || u > 20.5 || T === LIGHT) return;
  const L = lane();
  if (!P) clipRect(ctx, L.x - 4, 0, W, H); else clipRect(ctx, 0, 860, W, 760);
  const hs = fit(ctx, 'Hotovo do', 900, D, L.r - L.x, pick({ '16x9': 128, '9x16': 124 }), -0.025);
  const hy = pick({ '16x9': 300, '9x16': 1000 });
  words(ctx, [['Hotovo', T.text], ['do', T.text]], L.x, hy, hs, 900, D, { uin: 15.88, uout: 20, dist: 700 }, u);
  words(ctx, [['7', T.accent], ['dní.', T.text]], L.x, hy + hs * 0.98, hs, 900, D, { uin: 16.0, uout: 20.05, dist: 700 }, u);
  // stair strip: 7 cells rising one per half beat
  const gap = pick({ '16x9': 14, '9x16': 12 });
  const cw = (L.r - L.x - 6 * gap) / 7;
  const bottom = pick({ '16x9': 935, '9x16': 1480 });
  const h0 = pick({ '16x9': 70, '9x16': 50 }), dh = pick({ '16x9': 38, '9x16': 34 });
  const ox = outX(u, 20.1);
  for (let i = 0; i < 7; i++) {
    const ui = 16 + i * 0.5;
    const k = springU(u, ui - 0.12, SPRING.snappy);
    if (k <= 0) continue;
    const ch = h0 + i * dh;
    const x = L.x + i * (cw + gap) + ox;
    const y = bottom - ch * k;
    const last = i === 6;
    ctx.save(); ctx.beginPath(); ctx.rect(x - 4, 0, cw + 30, bottom); ctx.clip();
    sigRect(ctx, x, y, cw, ch + 30, 0.8); ctx.fillStyle = last ? C.violet : T.cell; ctx.fill();
    ctx.restore();
    if (last) {
      const s7 = pick({ '16x9': 110, '9x16': 92 });
      ctx.font = font(s7, 900, D); ctx.fillStyle = C.white; ctx.textAlign = 'left';
      ctx.fillText('7', x + cw * 0.2, y + s7 * 0.86);
    } else {
      ctx.font = font(pick({ '16x9': 42, '9x16': 34 }), 700, UI); ctx.fillStyle = T.cellText; ctx.textAlign = 'left';
      ctx.fillText(String(i + 1), x + 16, y + pick({ '16x9': 48, '9x16': 40 }));
    }
  }
  ctx.restore();
}

function sceneLift(ctx, u, R) {
  if (u < 20.3 || u > 24.4) return;
  ctx.save(); ctx.beginPath(); ctx.rect(R.ix0 - 10, 0, W, H); ctx.clip();
  const trSteps = (springU(u, 20.9, SPRING.gentle) + springU(u, 21.9, SPRING.gentle) + springU(u, 22.9, SPRING.gentle)) / 3;
  const tEm = -0.025 + 0.085 * trSteps;
  const size = pick({ '16x9': fit(ctx, 'Uděláme', 900, D, 1050, 210, 0.06), '9x16': fit(ctx, 'Uděláme', 900, D, 780, 190, 0.06) });
  const x = pick({ '16x9': R.x + 170, '9x16': R.x + 72 });
  const cy = R.y + R.h / 2;
  const y1 = cy - size * 0.1, y2 = y1 + size * 0.98;
  words(ctx, [['Uděláme', C.ink]], x, y1, size, 900, D, { uin: 20.45, uout: 24.05, dist: 900, track: tEm * size }, u);
  words(ctx, [['místo.', C.deep]], x, y2, size, 900, D, { uin: 20.95, uout: 24.1, dist: 900, track: tEm * size }, u);
  ctx.restore();
}

function drawAir(ctx, u, R) {
  if (u < 19.95 || u > 24.4) return;
  // the empty room floods with saturated lilac (left -> right), and later drains out the open side
  const p = E.outCubic(prog(u, 20, 21.1));
  const q = E.inCubic(prog(u, 23.8, 24.3));
  if (p <= 0 || q >= 1) return;
  const x0 = R.x + R.sw / 2, y0 = R.y + R.sw / 2, x1 = R.x + R.w, y1 = R.y + R.h - R.sw / 2;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x0, y0, x1 - x0, y1 - y0, [Math.max(0, R.r - R.sw / 2), 0, 0, Math.max(0, R.r - R.sw / 2)]); ctx.clip();
  ctx.fillStyle = C.air;
  const a = x0 + (x1 - x0) * q;
  ctx.fillRect(a, y0, x0 + (x1 - x0) * p - a, y1 - y0);
  ctx.restore();
}

// ---------------------------------------------------------------- end card
function sceneEnd(ctx, u, R) {
  if (u < 23.9) return;
  const I = ICON, s = I.s;
  // the violet box: born inside the room, then slides out through the open side (24.5)
  const born = springU(u, 24.05, SPRING.bouncy);
  const slide = springU(u, 24.28, { stiffness: 340, damping: 24 });
  const drift = 1.2 * prog(u, 25.8, 28);
  if (born > 0) {
    const bs = 48 * s * clamp(born, 0, 1.2);
    const bx = lerp(I.ix + 28 * s, I.ix + 62 * s, slide) + drift;
    const by = I.iy + 66 * s - bs / 2;
    // speed lines: extend while the box moves, settle into the icon's two bars
    const v = Math.abs(springU(u + 0.02, 24.28, { stiffness: 340, damping: 24 }) - springU(u - 0.02, 24.28, { stiffness: 340, damping: 24 })) / 0.04;
    const ext = clamp(v * 0.5, 0, 1.6) * 30 * s;
    const sl = prog(u, 24.28, 24.42);
    if (sl > 0) {
      ctx.fillStyle = C.violet;
      const r1 = I.ix + 55 * s, w1 = (17 * s + ext * 0.7) * sl, w2 = (24 * s + ext) * sl;
      rrect(ctx, r1 - w1, I.iy + 53 * s, w1, 8 * s, 4 * s); ctx.fill();
      rrect(ctx, r1 - w2, I.iy + 70 * s, w2, 8 * s, 4 * s); ctx.fill();
    }
    rrect(ctx, bx + (48 * s - bs) / 2, by, bs, bs, 9 * s * clamp(born, 0, 1)); ctx.fillStyle = C.violet; ctx.fill();
    // the icon's notch
    if (born > 0.8) { rrect(ctx, bx + 20.5 * s, I.iy + 44 * s, 6 * s, 20 * s, 3 * s); ctx.fillStyle = T.bg; ctx.fill(); }
  }
  const tx = I.ix + 14 * s;
  if (!P) {
    // wordmark emerges from behind the box
    const wx = I.ix + 110 * s + 40, wy = I.iy + 66 * s + 42;
    clipRect(ctx, wx - 6, 0, W, H);
    const wf = 138;
    wordmark(ctx, u, wx, wy, wf);
    ctx.restore();
    clipRect(ctx, tx - 4, 0, W, H);
    const ss = fit(ctx, 'Prostor bez starostí – OdvezemeTo!', 800, D, 1824 - tx, 70, -0.01);
    words(ctx, [['Prostor', T.text], ['bez', T.text], ['starostí', T.text], ['–', T.text], ['OdvezemeTo!', T.text]], tx, 610, ss, 800, D, { uin: 25.3, stag: 0.04, dist: 700, trackEm: -0.01 }, u);
    cta(ctx, u, tx, 668, 46, 25.37);
    words(ctx, [['Dvůr', T.sub], ['Králové', T.sub], ['a', T.sub], ['okolí', T.sub]], tx + 2, 880, 46, 600, UI, { uin: 25.44, stag: 0.04, dist: 500, trackEm: 0 }, u);
    ctx.restore();
  } else {
    clipRect(ctx, tx - 4, 0, W, H);
    const wf = fit(ctx, 'OdvezemeTo.cz', 800, D, 930 - tx, 116, -0.02);
    const wy = I.iy + 128 * s + wf * 0.85;
    wordmark(ctx, u, tx, wy, wf);
    const ss = fit(ctx, 'Prostor bez starostí –', 800, D, 930 - tx, 74, -0.01);
    words(ctx, [['Prostor', T.text], ['bez', T.text], ['starostí', T.text], ['–', T.text]], tx, wy + 140, ss, 800, D, { uin: 25.3, stag: 0.04, dist: 700, trackEm: -0.01 }, u);
    words(ctx, [['OdvezemeTo!', T.text]], tx, wy + 140 + ss * 1.12, ss, 800, D, { uin: 25.36, dist: 700, trackEm: -0.01 }, u);
    cta(ctx, u, tx, wy + 140 + ss * 1.12 + 60, 36, 25.4, 930 - tx);
    words(ctx, [['Dvůr', T.sub], ['Králové', T.sub], ['a', T.sub], ['okolí', T.sub]], tx + 2, wy + 140 + ss * 1.12 + 60 + 190, 40, 600, UI, { uin: 25.46, stag: 0.04, dist: 500, trackEm: 0 }, u);
    ctx.restore();
  }
}
// the wordmark as one piece ("Odveze" ink + "meTo.cz" violet, no gap), emerging rightwards
function wordmark(ctx, u, x, y, wf) {
  if (u < 24.65) return;
  const f = font(wf, 800, D), tr = -0.02 * wf;
  ctx.font = f; ctx.letterSpacing = `${tr}px`; ctx.textAlign = 'left';
  const wOd = ctx.measureText('Odveze').width;
  const dx = inX(u, 24.7, wf * 7.5);
  ctx.fillStyle = T.accent; ctx.fillText('meTo.cz', x + wOd + dx, y);
  ctx.fillStyle = T.text; ctx.fillText('Odveze', x + dx, y);
  ctx.letterSpacing = '0px';
}
function cta(ctx, u, x, y, fs, uin, fullW = 0) {
  if (u < uin - 0.05) return;
  const label = 'Pošlete fotky – cenu máte do 24 hodin';
  const f = font(fs, 700, UI);
  const tw = measure(ctx, label, f);
  const padX = fs * 1.1, h = fs * 2.5;
  const w = fullW || tw + padX * 2;
  const dx = inX(u, uin, 700);
  const lag = inX(u - 0.07, uin, 700);
  sigRect(ctx, x + lag + 6, y + 6, w, h, 0.8); ctx.fillStyle = T.ctaShadow; ctx.fill();
  sigRect(ctx, x + dx, y, w, h, 0.8); ctx.fillStyle = C.violet; ctx.fill();
  ctx.font = f; ctx.fillStyle = C.white; ctx.textAlign = 'left';
  ctx.fillText(label, x + dx + (w - tw) / 2, y + h / 2 + fs * 0.36);
}

// ---------------------------------------------------------------- film
function paint(ctx, u, IMG) {
  ctx.fillStyle = T.bg; ctx.fillRect(0, 0, W, H);
  const R = room(u);
  // hook: a slow log-space pull-back over the full room, anchored on its floor-left corner
  if (u < 7.6) { const z = 1.045 ** (1 - E.outQuad(prog(u, -0.5, 7.6))); M.zoomAbout(ctx, z, R.x, R.y + R.h); }
  drawAir(ctx, u, R);
  const moving = drawClutter(ctx, u, R) || [];
  drawRoom(ctx, R);
  sceneQuestions(ctx, u);
  scene24(ctx, u);
  sceneStairs(ctx, u);
  sceneLift(ctx, u, R);
  scenePhone(ctx, u, IMG);
  sceneEnd(ctx, u, R);
  drawMoving(ctx, u, R, moving);
}
M.film({
  fonts: [font(100, 900, D), font(100, 800, D), font(40, 600, UI), font(40, 700, UI)],
  images: { form: 'assets/shots/phone_form_kontakt.png' },
  hits: HITS,
  samples: (t) => 16,
  draw(ctx, u, t, IMG) {
    // chalk -> night switch on the b12 cut: a stepped wipe (the site's stair divider) travelling right,
    // landing exactly on the beat. Each pass paints the whole frame in one theme.
    const W0 = 11.62, W1 = 12.0;
    if (u < W0) { T = LIGHT; paint(ctx, u, IMG); return; }
    if (u >= W1) { T = DARK; paint(ctx, u, IMG); return; }
    T = LIGHT; ctx.save(); paint(ctx, u, IMG); ctx.restore();
    const wp = E.inCubic(prog(u, W0, W1)), bands = 5, step = W * 0.07, bh = H / bands;
    ctx.save(); ctx.beginPath();
    for (let i = 0; i < bands; i++) {
      const ex = wp * (W + (bands - 1) * step + 8) - i * step;   // the top band leads: steps down to the right
      if (ex > 0) ctx.rect(0, i * bh - 1, ex, bh + 2);
    }
    ctx.clip();
    T = DARK; paint(ctx, u, IMG);
    ctx.restore();
  },
});
