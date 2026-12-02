# Style guide (from the brand, no external reference)

Source: `brand-spec.md` (web v1.0), skill `odvezemeto` §11, the live site as gathered in
`assets/shots/` and `assets/brand.json` (CSS vars confirmed: --violet #7A3BE0, --violet-deep #5B26B8,
--ink #1F1530, --air #C4ADFF, --paper #F7F5FB, --muted #645A75, --line #E4DEEE, --clutter #8B857D).
There is no reference video, so the motion language below is derived from the logo geometry and the
site's signature components. Brand idea driving every decision: **plný prostor → volný prostor**,
and everything leaves **to the right**, out through the open side of the logo frame.

## Rhythm
- 112 bpm, beat = 0.536 s, bar = 2.143 s, 28 beats. A new event every 2 beats (1.07 s) at most in
  the process section, a new shot every 4 beats (one per bar).
- Cuts are not hard cuts: the film is one continuous space (the room inside the frame). "Shot
  changes" are a block leaving right while the next element pushes in from the left, both on screen
  (a whip, never two half-moves with an empty frame between).
- Big changes on downbeats (b0, b8 drop, b20 lift, b24 end card); small exits on half beats.
- Holds: the lift (b20-24) is the one breath, 2.1 s of near-stillness, matched by drums dropping out.
  End card holds 2.1 s fully composed (b26-28), the logo itself 2.9 s (b24-28).

## Motion vocabulary
- **Direction law:** every exit travels +x (rightwards). Entrances come from the left or rise from
  below (stairs). Nothing ever exits left, up, or by fading in place.
- Exits: block slides right with `SPRING.snappy` anticipation (2-3 % pull-back to the left over
  0.25 beat), then accelerates out (ease-in, 6-9 frames to clear the frame's open side). Two violet
  **speed lines** (the logo icon's two rounded bars, 8 px-tall at 1080p scale, lengths 17:24) trail
  the leaving object and retract 4 frames after it clears.
- Entrances: type and cards slide in from the left on `SPRING.snappy` (resolve in ~8-10 frames at
  60 fps, ~6 % overshoot); big type uses `SPRING.gentle`. Stair cells rise from below one by one
  with 3-frame stagger.
- Clutter blocks settle with a short `wobble` (squash 4 %) when they land/restack; they never bounce
  joyfully (respect: the "before" state is heavy and still, not comic).
- Camera: locked off. The only camera moves are the log-space zoom into the empty room at the lift
  (`s = a * (b/a) ** p`, 1.0 → 1.35 over 2 beats) and the log zoom-out that shrinks the room into the
  logo icon at b24 (≈4.5 → 1.0).
- **Signature move:** the room *is* the logo. The thick ink open bracket (stroke = 12/120 of the
  icon height, round caps, open on the right) is the room the whole film happens in; it is emptied
  beat by beat, and at the end it shrinks into the icon while the violet box slides out of its open
  side with the two speed lines. The last image is the first image, emptied.

## Composition
- 16x9 (primary, 1920x1080): left-aligned editorial grid, 8 pt spacing (1 unit = 8 px at 1080p),
  outer margin 96 px. The room frame lives in the left ~52 % of the frame (x 96-1000), the message
  lane (type, phone card, stair strip) in the right ~45 %, so blocks leaving the room fly through
  the frame's open side **into** the message lane. Type is left-aligned, never centred, except the
  lift line, which sits optically left of centre inside the empty room.
- 9x16 (1080x1920): room frame on top (y 260-1000), message lane below (y 1060-1560). Social safe
  area: no type above y 250 or below y 1560 (UI overlays). Type sizes +30 % relative to frame width.
- Scale contrast: headline cap height ≈ 9-11 % of frame height (16x9) against small Manrope
  sublines at ≈ 3 %. One headline on screen at a time.
- Screenshots: only the real ones, cropped and set inside a **signature card** (radius 16/4/16/16,
  the sharper top-right "exit corner"), 2 px ink stroke, offset shadow 12 px 12 px violet-deep, no
  blur, no device mock-up, no glow. The card is the phone frame.
- Negative space increases monotonically through the film: ~85 % of the room filled at b0, 0 % at b20.

## Colour + texture (palette v2 "Noc & světlo", 12/2026: supersedes the v1 hexes below)
v2 tokens: ink/noc #140D22, chalk #FAF8F4, white #FFFFFF, violet #7B3CF0 (actions only), violet-deep #5A22C8,
lilac #CDB8FF, air-dim #BEB2DE, muted #5C536B, clutter #8B857D (before state only). Rhythm as on the site:
chalk (b0-12: full room, photos) -> night (b12-28, entered by a stepped wipe landing on b12) with lilac
blocks (stair cells, the flooded empty room) -> night end card (white/lilac wordmark, violet CTA with
lilac offset shadow). Never violet text on night.

### v1 notes (historical)
- Ground is `paper #F7F5FB` throughout; white `#FFFFFF` for cards. Large flat fields only, no
  gradients, no grain, no vignette, no bloom.
- **Before state = clutter.** Clutter blocks use `#8B857D` and two derived tints of it toward paper
  (≈ 70 % and 45 % mix, e.g. `#ABA7A3`, `#C6C3C2`) for depth; they have 4 px uniform radius (no
  exit corner: they are not brand objects). Clutter grey never appears after b20.
- **Single accent violet `#7A3BE0`.** Absent from bars 0-1 (the room is grey and ink only); it
  enters at the drop (b8) with the phone card's shadow and CTA, and grows: speed lines, the "24",
  the 7th stair cell, "místo.", the logo box. `violet-deep #5B26B8` only for offset shadows.
- `air #C4ADFF` is the light that floods the empty room at the lift (a soft flat field behind the
  frame interior, 0 → 100 % over 1 beat) and the only violet allowed on ink. No ink-background
  scenes are planned; if one appears, text on it is white or air, never violet.
- Shadows: offset, hard, no blur (12/12 px at 1080p for cards, 6/6 px for pills).

## Type in motion
- Display: **Montserrat 900** for headlines (tracking -0.025 em, like the site h1), **800** for the
  wordmark and card headings. UI: **Manrope 600/700** for sublines, labels, CTA. Files:
  `fonts/display.ttf` (900), `fonts/display-800.ttf`, `fonts/display-700.ttf`, `fonts/ui.ttf` (600),
  `fonts/ui-700.ttf`, `fonts/ui-400.ttf`; all from fonts.gstatic.com, full Czech coverage verified
  (all copy incl. ů ě ř č ž š ý á í é ú, en/em dash, → : ok in every file).
- Headlines arrive **per word**, each word sliding in from the left with 2-frame stagger; they leave
  as a block, rightwards, with the object they belong to.
- Questions (bars 0-1) in ink; answers (b8+) ink with the key figure in violet ("24", "7", "místo.").
- "Uděláme místo.": tracking animates from -0.025 em to +0.06 em on the three plucks (b21-23): the
  word literally makes room.
- Numbers: "24" rolls as an odometer (digit columns slide up, last digit lands on b13); "7" lands
  on the top stair.
- Diacritics 100 %. Banned words never appear (harampádí, krámy, bordel, smetí, nebožtík, likvidace).
  No prices.

## Do / don't
Do:
1. Move everything that leaves to the right, through the open side of the frame, with the two speed lines.
2. Keep the room frame on screen the whole film so the viewer watches one space empty out.
3. Use the real "cena z fotek" form screenshot (`assets/shots/phone_screen_form_kontakt.png`) inside a signature card with the hard violet-deep offset shadow.

Don't:
1. Don't invent rooms, photos, before/after imagery or UI; clutter is abstract grey blocks only.
2. Don't centre a title on a gradient, fade things in place, or add particles/glow/flash on every cut (one structural colour change at the lift is the budget).
3. Don't play the "before" as comedy or chaos (no shaking piles, no trash icons): the respectful
   register matters for "Byt po rodičích?"; heavy, still, quiet.
