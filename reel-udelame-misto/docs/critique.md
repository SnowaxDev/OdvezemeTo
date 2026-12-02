# Critique log: Uděláme místo — OdvezemeTo

## Round 1
Looked at: contact_p1 + phone_p1 (16x9), contact_9x16_p1 + phone_9x16_p1, strips across b4/b8/b12/b16/b20/b24, sync.py (31/34 hits within 20 ms, median 2.2 ms), mix -14.0 LUFS / -1.4 dBTP.

| hook | read | motion | variety | brand | sync | min |
|  7   |  7   |   7    |    8    |   8   |  7   |  7  |

- hook 7: b0 frame is composed (full grey room + "Plný" + "sklep?" entering) but the picture is static until b2's small nudge; nothing evolves across the first 2 s.
- read 7: 9x16 sublines (38-40 px) and the end-card CTA (33 px) are at the limit on phone_9x16; 16x9 stair numerals (34 px) are illegible at phone size; 9x16 "Uděláme místo." sits small (~150 px) in a 1220 px tall room.
- motion 7: exits have anticipation + inCubic acceleration + speed lines, entries spring; but b24.3-25 is dead: the room collapses to a 240 px icon and nothing else is on screen for ~0.7 s until the wordmark arrives at b25.
- variety 8: room / form card / odometer / stair strip / lift / end card, new event every 1-2 beats.
- brand 8: palette exact, Montserrat + Manrope only, real form screenshot, brand copy, no domain on end card, no banned words.
- sync 7: b24.5 box whoosh reads -268 ms (its noise ramps up long before the peak, so the onset lands early); b19.25 click masked by the clap roll; b0 +20.5 ms.

Worst three (most damaging first):
1. [b24-25, both] Dead beat on the end card: only a small icon on paper while the wordmark waits for b25 -> the payoff stalls exactly where the logo should land -> bring the wordmark forward ("Odveze" at b24.75, "meTo.cz" b25), start the box slide at b24.3 so it clears by b24.5, and voice the box with a short click+whoosh (len 0.2) so the sound's onset is the slide.
2. [b4-8, b12-16, b26-28, 9x16] Small type on the social cut -> unreadable at arm's length -> sublines 38-40 px -> 46 px, CTA 33 -> 36 px, muted line 36 -> 40 px, lift headline fit width 700 -> 780 px (max 190); 16x9 stair numerals 34 -> 42 px.
3. [b0-4, both] Static hook -> no reason to keep watching after frame 0 -> add a slow log-space pull-back on the whole picture (scale 1.04 at b0 -> 1.0 at b7.6, anchored on the room's floor-left), so frame 0 is already in motion and the room "reveals" more stuff; keep the b2 nudge.

Checks failed: none hard (longest gap: b24.4-25, 0.6 beat with no new element, fixed above).
Verdict: ANOTHER ROUND

## Round 2
Looked at: contact/phone pages both formats, strips b24 (both), end (12.95-14.2 s), hook (0-1.2 s); sync.py 33/35 within 20 ms (median 2.2 ms; b19.25 click sits inside the score's clap roll, b0 +20.5 ms at file start), mix -14.0 LUFS / -2.0 dBTP.

| hook | read | motion | variety | brand | sync | min |
|  8   |  7   |   7    |    8    |   9   |  8   |  7  |

- hook 8: b0 now moves (pull-back 1.045 -> 1 + stack settle + "sklep?" landing), full room on frame 0.
- read 7: 9x16 fixed (sublines 46-48 px, CTA 36 px read on phone_9x16); 16x9 sublines (42 px), end-card muted line (38 px) and CTA (42 px) are still faint on phone_p1.
- motion 7: end-card gap closed, but downbeat frames b12 and b16 show an empty message lane (the outgoing line is gone, the incoming one hasn't started until the beat); the exit curve (inBack over 0.57 beat) still holds the outgoing text in place for its first half. Wordmark: "meTo.cz" trails "Odveze" and pokes out ahead of it mid-slide (strip_end frame 3).
- variety 8, brand 9 (wordmark no longer has a gap between "Odveze" and "meTo.cz"), sync 8.

Worst three:
1. [b12, b16 (and b4, b8), both] Hit frames open on an empty lane -> the cut lands on nothing -> outX window [uout-0.42, uout+0.02] (leaves faster), incoming lines start 0.12 beat early (S2 3.88, phone headline 7.9 / card 7.82, "Cena do"/"24" 11.88, "Hotovo" 15.88) so the downbeat frame already shows the new image.
2. [b24.7-25, both] "meTo.cz" lagging behind "Odveze" leaks ahead of it -> wordmark reads scrambled for 3 frames -> slide the wordmark as one piece (single dx).
3. [all, 16x9] Secondary type too small for a phone -> sublines 42 -> 50 px, end-card CTA 42 -> 46 px, muted line 38 -> 46 px.

Checks failed: none.
Verdict: ANOTHER ROUND

## Round 3
Looked at: contact/phone pages both formats, strips b4, b12 (both formats), b16, end (12.95-13.6 s); sync.py 33/35 within 20 ms, median 2.2 ms (the two outliers: b19.25 click inside the score's clap roll, audible; b0 +20.5 ms at the file's first sample); mix -14.0 LUFS / -2.0 dBTP.

| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   8    |    8    |   9   |  8   |  8  |

- hook 8: frame 0 = full grey room in the logo frame + "Plný sklep?" landing, slow pull-back and stack settle; violet held back until the drop.
- read 8: every headline, subline (50 px 16x9 / 46-48 px 9x16), CTA and "Dvůr Králové a okolí" legible on phone_p1 and phone_9x16_p1; all type inside the 9x16 safe area.
- motion 8: hit frames b4/b8/b12/b16 now show the incoming element (strip s3_b12: "Pošlete fotky." gone by b12, "Cena do" + the odometer rolling 0→2, 0→4 on the beat); exits anticipate + accelerate with speed lines; the end-card wordmark slides as one piece from behind the box.
- variety 8: new element every 0.5-2 beats, six distinct set-ups, one colour change (air) at the lift.
- brand 9: exact palette, Montserrat 900/800 + Manrope 600/700 only, real form screenshot, brand copy, no domain/phone/prices/banned words, signature radius + hard shadows.
- sync 8: every accent voiced from HITS; the lift at b20 is carried by the score (silent hit, deliberate).

Remaining (not blocking): 1. [b8, both] the card's offset shadow smears into a violet slab for 2-3 frames of the whip under motion blur; 2. [b12, both] the hit frame shows only the left edge of the "24" group sliding in; 3. [b24.4-24.7] the icon is alone on screen for ~0.3 beat before the wordmark emerges.

Fix applied in this round: slogan + CTA + "Dvůr Králové a okolí" moved from b26 to b25.3-25.5 (bell on the b25.5 half beat) so the full end card is still from ~b25.8 (13.83 s) to 15.0 s = 1.17 s, the logo from ~b25.1 = 1.55 s.
Checks: all pass (longest gap without a new event: b6-b7, 1 beat; end card name readable still >= 1.5 s).
Verdict: READY

---
# Palette v2 "Noc & světlo" re-render
Changes: tokens -> ink #140D22, chalk #FAF8F4, violet #7B3CF0 (actions only: CTA, box, 7th stair, speed lines on chalk), violet-deep #5A22C8, lilac #CDB8FF, air-dim #BEB2DE, muted #5C536B, clutter #8B857D (before state only). Form re-captured from the rebuilt site (phone_form_kontakt.png, 1074x4497; old v1 captures kept as *_v1.png). Light/dark themes: chalk for the full room + photos (b0-12), night from the b12 cut via a stepped wipe (the site's stair divider) travelling right and landing on the beat; "24" lilac on night, stair cells lilac (ink numerals) with the 7th violet + white "7", the empty room floods with saturated lilac (ink "Uděláme" 15.7:1, violet-deep "místo." 4.8:1 on #CDB8FF) and drains out through the open side at b24 (no fades), end card on night: chalk frame + violet box, "Odveze" white + "meTo.cz" lilac, white slogan, violet CTA with white text and lilac offset shadow, "Dvůr Králové a okolí" in air-dim. Button text now "Pošlete fotky – cenu máte do 24 hodin" (spaced en dash). No violet text on night anywhere. One SFX added: a whoosh on the b12 wipe.

## Palette v2, round 1
Looked at: contact/phone both formats, strips across the wipe (both formats), the lift, the end card, still at 14.6 s; sync 33/35 within 20 ms (median 1.9 ms), mix -14.0 LUFS / -2.0 dBTP.

| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   8    |    9    |   8   |  8   |  8  |

- hook 8: chalk full room + "Plný sklep?" on frame 0, pull-back + settle.
- read 8: every line passes contrast (white/lilac/air-dim on night, ink/muted on chalk, ink + violet-deep on lilac); phone sheets legible.
- motion 8: the stepped night wipe lands on b12 and travels right like everything else; lilac flood and drain are directional, not fades.
- variety 9: chalk -> night -> lilac blocks -> lilac room -> night end card, the site's rhythm.
- brand 8: palette exact, violet only on actions; but see 1 and 3.
- sync 8.

Worst three:
1. [b11.75-13, both] The odometer window is shorter than the digit pitch, so a stub of the next digit shows under "2"/"4" while rolling (reads as a rendering glitch) -> digit pitch 0.9 -> 1.08 x size, window 0.79/0.03 of size above/below the baseline.
2. [b11.62-12, both] The clutter tints differ between themes, so blocks change shade as the wipe edge passes them (a flicker inside the room) -> same greys in both themes; the wipe changes only the night around them and the frame colour.
3. [b12, 16x9] Hit frame: "Cena do"/"24" only half in -> accepted (the wipe reveals them on the beat; full by b12.4); no change.

Checks: all pass (no violet text on night; en dash in slogan and button; no domain/prices).
Verdict: ANOTHER ROUND (fixes 1-2 applied)

## Palette v2, round 2
Looked at: contact/phone both formats again, strips 6.15-7.1 s across the wipe + odometer (both formats). Sync unchanged from round 1 (HITS untouched): 33/35 within 20 ms, median 1.9 ms.

| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   8    |    9    |   9   |  8   |  8  |

- Odometer now reads as a roll: one digit leaves the window as the next enters, no stub resting under the settled "24".
- The wipe passes over the room cleanly: only the night and the frame colour (ink -> chalk) change; the greys stay put.
- Remaining (non-blocking): 1. [b8] card shadow smears into a violet slab for 2-3 whip frames; 2. [b12] hit frame shows "Cena do"/"24" half revealed by the wipe; 3. [b24.4-24.7] the icon is alone for ~0.3 beat before the wordmark.

Checks: all pass (contrast: white 18.6:1 / lilac 10.7:1 / air-dim 9.6:1 on night; ink 17.8:1 and muted 6.8:1 on chalk; ink 15.7:1 and violet-deep 4.8:1 on lilac (headline size); white on violet CTA 5.6:1). No violet text on night. Slogan and button use spaced en dashes. No domain, phone or prices.
Verdict: READY
