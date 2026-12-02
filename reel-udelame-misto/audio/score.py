# /// script
# requires-python = ">=3.10"
# dependencies = ["librosa>=0.10", "numpy", "scipy", "soundfile"]
# ///
"""Uděláme místo (OdvezemeTo) — bespoke 15 s bed. Lofi-house, 112 BPM, 28 beats = 7 bars, D minor -> D major.

    MOTION_REEL_SKILL=<skill> uv run reel-udelame-misto/audio/score.py

The music does what the picture does: it starts FULL and MUFFLED (the cluttered room) and ends EMPTY
and BRIGHT (the cleared room).

bar 0  b0-4    Dm   "Plný sklep?"        lofi keys behind a 700 Hz low-pass (heard through a wall of stuff),
                                          soft kick every beat, hit on frame 0 (kick + keys stab)
bar 1  b4-8    Bb   "Byt po rodičích?"   + off-beat hat, low-pass opens 700 -> 1800 Hz, riser into b8
bar 2  b8-12   F    "Pošlete fotky"      DROP: four-on-the-floor, clap 2&4, bass, pluck. Filter fully open.
bar 3  b12-16  C    "Cena do 24 hodin"   same groove, pluck goes up an octave on b14
bar 4  b16-20  Bb|C "Hotovo do 7 dní"    harmonic rhythm doubles (bVI 2 beats, bVII 2 beats), snare-roll
                                          of claps on b19, reversed crash into b20
bar 5  b20-24  D    "Uděláme místo."     THE LIFT: D MAJOR (Picardy). Drums OUT — the room is empty, so is
                                          the mix: sub drop + crash on b20, wide bright pad, high pluck
                                          arpeggio rising on b21-23. Air.
bar 6  b24-28  G->D End card             light kick returns (b24-26, the logo box slides in), IV -> I
                                          (G b24, D b26), final D-major chord rings out; 0.35 s fade.

beats.json is measured on a click reference bus (a kick on every beat, never mixed), because the
breath in bar 5 deliberately has no drums.
"""
import json
import os
import sys
from pathlib import Path

import numpy as np
import soundfile as sf


def _skill_dir():
    if os.environ.get("MOTION_REEL_SKILL"):
        return Path(os.environ["MOTION_REEL_SKILL"])
    user = Path.home() / ".claude/skills/motion-reel"
    if (user / "scripts/dsp.py").exists():
        return user
    found = sorted((Path.home() / ".claude/plugins").glob("**/skills/motion-reel/scripts/dsp.py"))
    if found:
        return found[-1].parent.parent
    sys.exit("can't find the motion-reel skill: set MOTION_REEL_SKILL to the folder that holds its SKILL.md")


SKILL = _skill_dir()
sys.path.insert(0, str(SKILL / "scripts"))
import dsp  # noqa: E402
from dsp import SR, Bus, bass_note, clap, crash, filt, hat, keys, kick, measure_beats, pad_chord, pluck, \
    reverb, riser, sidechain, sub_drop, sweep_filter, whoosh  # noqa: E402

HERE = Path(__file__).resolve().parent
FILM = HERE.parent
BPM = 112
BEAT = 60 / BPM
DUR = 15.0
NB = 28
dsp.seed(20261202)

# chords: (voicing, bass note). D minor loop i bVI III bVII, then the lift bVI bVII I(major), IV I.
CH = {
    "Dm": (["D4", "F4", "A4", "C5"], "D2"),
    "Bb": (["Bb3", "D4", "F4", "A4"], "Bb1"),
    "F": (["F3", "A3", "C4", "E4"], "F2"),
    "C": (["C4", "E4", "G4", "D5"], "C2"),
    "D": (["D4", "F#4", "A4", "E5"], "D2"),       # D major add9: the lift
    "G": (["G3", "B3", "D4", "F#4"], "G1"),       # Gmaj7
    "Dend": (["D3", "A3", "D4", "F#4", "A4", "E5"], "D2"),
}
# beat -> chord, length in beats
HARM = [(0, "Dm", 4), (4, "Bb", 4), (8, "F", 4), (12, "C", 4), (16, "Bb", 2), (18, "C", 2),
        (20, "D", 4), (24, "G", 2), (26, "Dend", 2)]


def up(note, k=1):
    return note[:-1] + str(int(note[-1]) + k)


def main():
    drums, bass, music, intro, fx, click = (Bus(DUR, BPM) for _ in range(6))

    for b in range(NB):
        click.add(kick(), b, 1.0)                       # measurement only, never mixed
        if b < 8:                                       # muffled intro
            drums.add(kick(soft=True), b, 0.38 if b % 2 == 0 else 0.26)
            if b >= 4:
                drums.add(hat(), b + 0.5, 0.10, pan=0.25)
        elif b < 20:                                    # groove
            drums.add(kick(), b, 1.0)
            if b % 2 == 1:
                drums.add(clap(), b, 0.32, pan=0.05)
            drums.add(hat(), b + 0.5, 0.2, pan=0.25)
            drums.add(hat(), b + 0.75, 0.06, pan=-0.3)
        elif 24 <= b < 26:                              # end card: kick returns, light
            drums.add(kick(), b, 0.8)
            drums.add(hat(), b + 0.5, 0.12, pan=0.25)
    # frame-0 hook
    drums.add(kick(), 0, 0.7)
    # clap roll into the lift
    for s in (19.0, 19.25, 19.5, 19.75):
        drums.add(clap(tight=True), s, 0.14 + 0.06 * (s - 19) * 4, pan=-0.05)

    for b0, name, L in HARM:
        notes, broot = CH[name]
        length = L * BEAT + 0.12
        if b0 < 8:
            intro.add(keys(notes, length), b0, 0.5)
            intro.add(keys(notes[1:], length * 0.5), b0 + 2.5, 0.28)
        elif b0 < 20:
            music.add(keys(notes, length), b0, 0.34)
            music.add(pad_chord(notes, length, 1800, attack=0.02), b0, 0.18)
            for bb in np.arange(b0, b0 + L, 0.5):
                bass.add(bass_note(broot if bb % 1 == 0 else up(broot), BEAT / 2 * 0.9, 900), bb, 0.58 if bb % 1 == 0 else 0.42)
            for bb in range(b0, b0 + L):
                if bb % 2 == 0:
                    music.add(pluck([up(n, 1 if bb < 14 else 2) for n in notes[1:]], 0.22, 2600), bb + 0.5, 0.16, pan=0.15)
        elif name == "D":                               # the lift: wide, bright, no drums
            music.add(pad_chord(notes + ["A5"], length + 0.6, (1400, 6000), attack=0.004, release=0.6), b0, 0.42)
            bass.add(bass_note("D2", length, 500), b0, 0.4)
            arp = ["A4", "D5", "F#5", "A5", "D6", "E6"]
            for k, nt in enumerate(arp):
                music.add(pluck([nt], 0.35, 4200), b0 + 1 + k * 0.5, 0.16, pan=0.3 if k % 2 else -0.2)
        else:                                           # end card: IV -> I
            music.add(pad_chord(notes, length + (1.2 if name == "Dend" else 0.1), (2400, 5200) if name == "Dend" else 3000,
                                attack=0.006, release=0.9), b0, 0.4)
            music.add(keys(notes[:4], length + 1.0), b0, 0.3)
            bass.add(bass_note(broot, L * BEAT * 0.95, 700), b0, 0.5)

    # transitions
    fx.add(riser(1.6), 0, 0.22, at=8 * BEAT - 1.6)                 # into the drop
    fx.add(crash(1.2), 8, 0.18)
    fx.add(whoosh(0.45, 400, 6000), 0, 0.14, at=12 * BEAT - 0.4)   # small push into b12, b16
    fx.add(whoosh(0.45, 400, 6000), 0, 0.12, at=16 * BEAT - 0.4)
    fx.add(crash(1.4)[::-1] * 0.8, 0, 0.22, at=20 * BEAT - 1.4)     # reversed crash into the lift
    fx.add(sub_drop(1.4, 80, 30), 20, 0.55)
    fx.add(crash(2.4), 20, 0.17)
    fx.add(crash(2.0), 26, 0.14)

    n_all = drums.x.shape[1]
    # intro low-pass opens 700 -> 1800 Hz across bars 0-1 and is fully open from b8
    t = np.arange(n_all) / SR
    fc = np.where(t < 8 * BEAT, 700 * (1800 / 700) ** np.clip(t / (8 * BEAT), 0, 1), 14000)
    intro_f = np.stack([sweep_filter(intro.x[c], fc, "lowpass", 0.9) for c in range(2)])

    duck = sidechain([i * BEAT for i in range(8, 20)] + [i * BEAT for i in (24, 25)], n_all, 0.45, 0.11)
    mix = drums.x + (bass.x + reverb(music.x + intro_f, 0.38, length=2.2, decay=0.6)) * duck + reverb(fx.x, 0.3)
    N = drums.n
    mix = mix[:, :N]
    fade = int(0.35 * SR)
    mix[:, -fade:] *= np.linspace(1, 0, fade) ** 2
    mix *= 10 ** (-3 / 20) / (np.abs(mix).max() + 1e-9)

    grid = measure_beats(click.x[:, :N].mean(axis=0).astype(np.float32), SR, BPM, n_beats=NB + 1)
    grid["beats"] = [b for b in grid["beats"] if b < DUR + 0.5]
    grid["downbeats"] = [b for b in grid["beats"] if round((b - grid["offset"]) / grid["period"]) % 4 == 0]
    grid["sections"] = [
        {"name": "intro", "beat": 0, "note": "muffled, D minor, the full room"},
        {"name": "main", "beat": 8, "note": "drop: groove + bass, process (fotky / 24 h / 7 dní)"},
        {"name": "lift", "beat": 20, "note": "D MAJOR, drums out: the empty bright room"},
        {"name": "end", "beat": 24, "note": "end card, IV -> I, rings out"},
    ]
    grid["harmony"] = [{"beat": b, "chord": c.replace("Dend", "D"), "beats": L} for b, c, L in HARM]
    mono = mix.mean(axis=0)
    bar_s = grid["period"] * 4
    o = max(0.0, grid["offset"])
    grid["bar_energy"] = [round(float(np.sqrt(np.mean(mono[int((o + i * bar_s) * SR):int((o + (i + 1) * bar_s) * SR)] ** 2) + 1e-12)), 4)
                          for i in range(int(round((DUR - o) / bar_s)))]
    grid["duration"] = DUR
    grid["source"] = "bespoke score.py: lofi-house D minor -> D major, 112 bpm; grid measured on a click reference bus"
    (FILM / "audio").mkdir(exist_ok=True)
    sf.write(FILM / "audio" / "music.wav", mix.T, SR, subtype="PCM_24")
    (FILM / "beats.json").write_text(json.dumps(grid, indent=1))
    print(grid["source"])
    print(f"grid: {grid['bpm']} bpm, offset {grid['offset'] * 1000:.1f} ms, {len(grid['beats'])} beats, "
          f"fit {grid['fit_inliers']} inliers, rms {grid['fit_residual_ms']} ms")
    print("bar energy:", grid["bar_energy"])
    print(f"-> {FILM}/audio/music.wav, {FILM}/beats.json")


if __name__ == "__main__":
    main()
