"""
CHAIR FLYING - record fixes' Holding Practice clips in an ElevenLabs voice (Robert).

Makes the clearance pieces and the walk-through lines of the fixes you name, saves them in voices/holding/ next to
the first voice's clips, and lists them in index.json as "<voice>|<piece>" and "<voice>|teach|<line>". holding.js
plays them for the fixes in its VOICE list and keeps the first voice for the rest. A fix goes in VOICE only once it
has everything (tools/check_holding_voices.py says so); the first voice's clips stay, so a fix can switch back.
A line that's already recorded, for any fix, isn't asked for again.

The lines are read in batches, each like one talk, and cut apart by ElevenLabs' own timings: that keeps the tone the same.
A line more than OFF semitones from the voice's usual pitch is read again, and the nearest reading is kept.

The ElevenLabs key is read from a file outside the repo (it is never written anywhere):
  %USERPROFILE%\\Elevenlabs-key.txt
Robert costs about 0.43 credits a letter: about 150 for a fix with one radial. All 12 fixes left in v243 took
about 3,900 credits with retakes; the two VORs would take about 2,800 (each has 36 radials).
Add the fix to VOICE, run list_walk_lines.py (it writes tools/holding-walk-lines-<fix>.json), then with the voices venv:
  python tools\\make_holding_voices_elevenlabs.py robert KNACK KARLA [max=<credits>] [dry]
max: ask for nothing that would go over this many credits. dry: only say what's missing and what it would cost.
"""
import base64
import hashlib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

import lameenc
import numpy as np

from make_holding_voices import OUT, pieces
from make_voices import DIGIT, ROOT, digits, tighten

# The voices tried so far. The user wants a steady tone from clip to clip, natural, calm and easy to listen to:
# a high stability, and any clip whose pitch is off from the rest is recorded again (see main).
VOICES = {
    "bella": {"id": "hpp4J3VqNfWAUOO0d1Us", "model": "eleven_v3", "stability": 0.5},
    "robert": {"id": "BtWabtumIemAotTjP5sk", "model": "eleven_multilingual_v2", "stability": 0.95, "pitch": 119},   # (a library voice: needs a paid plan)
}
ARGS = sys.argv[2:]
NAME = sys.argv[1] if len(sys.argv) > 1 else "robert"
VOICE_ID, MODEL, STABILITY = VOICES[NAME]["id"], VOICES[NAME]["model"], VOICES[NAME]["stability"]
RATE = 24000
OFF = 2.0           # semitones from the voice's usual pitch before a clip is redone
TRIES = 3
BATCH = 1500         # letters in one reading
COST = 0.43          # credits a letter (from ElevenLabs' own count, for Robert)


def pitch(x):
    """The middle pitch of a clip (Hz) and how many voiced bits it had, by autocorrelation."""
    w, out = int(0.04 * RATE), []
    for i in range(0, len(x) - w, w // 2):
        s = x[i:i + w]
        if np.sqrt(np.mean(s ** 2)) < 0.03:
            continue
        s = s - s.mean()
        c = np.correlate(s, s, "full")[w - 1:]
        lo, hi = int(RATE / 400), int(RATE / 70)
        k = lo + np.argmax(c[lo:hi])
        if c[k] > 0.5 * c[0]:
            out.append(RATE / k)
    return (float(np.median(out)) if out else 0.0), len(out)


def todo(fixes):
    out = {}
    names = {"BYP": "Bonham VORTAC", "CVE": "Cowboy VOR/DME"}
    for text, spoken in pieces().items():
        if text.startswith("cleared to ") and not any(text.startswith("cleared to %s," % names.get(f, f)) for f in fixes):
            continue                                # only these fixes' clearances
        if text.startswith("Expect further clearance"):
            continue                                # the times are cut in three, below
        out[text] = spoken.replace("bonnum", "Bonham")    # (spelled for the first voice; ElevenLabs says it right)
    # "Expect further clearance" | "zero six" | "two zero.": 31 short clips instead of 144 long ones.
    out["Expect further clearance"] = "Expect further clearance,"
    for h in range(24):
        out["efc-hh|%02d" % h] = digits("%02d" % h)
    for m in range(0, 60, 10):
        out["efc-mm|%02d" % m] = digits("%02d" % m) + "."
    for fix in fixes:
        with open(os.path.join(ROOT, "tools", "holding-walk-lines-%s.json" % fix.lower()), encoding="utf-8") as f:
            for caption, said in json.load(f).items():
                # ElevenLabs reads letters and names well as written; only the numbers stay spelled out, and letters that look like a word.
                said = said.replace("A. T. C.", "ATC").replace("D M E", "DME").replace("bonnum", "Bonham")
                said = said.replace("VOR", "V-O-R").replace("OBS", "O-B-S")
                out["teach|" + caption] = said
    return out


def cost(said):
    return int(COST * sum(len(s) + 2 for s in said) + 1)


def parts(lines, said):
    """The lines in batches of up to BATCH letters: a very long reading can drift."""
    out, n = [[]], 0
    for t in lines:
        if out[-1] and n + len(said[t]) > BATCH:
            out.append([])
            n = 0
        out[-1].append(t)
        n += len(said[t]) + 2
    return out


spent = []


def ask(key, said, speed):
    """The lines read in one go: [(samples, pitch in Hz, voiced bits)], one for each line."""
    body = json.dumps({"text": "\n\n".join(said), "model_id": MODEL,
                       "voice_settings": {"stability": STABILITY, "similarity_boost": 0.75, "style": 0.0, "speed": speed}}).encode()
    req = urllib.request.Request(
        "https://api.elevenlabs.io/v1/text-to-speech/%s/with-timestamps?output_format=pcm_%d" % (VOICE_ID, RATE), data=body,
        headers={"xi-api-key": key, "Content-Type": "application/json"})
    for tries in range(4):
        try:
            r = urllib.request.urlopen(req, timeout=180)
            break
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:300]
            if e.code in (429, 500, 502, 503) and tries < 3:
                time.sleep(2 ** tries * 3)
                continue
            print("ElevenLabs said %d: %s" % (e.code, msg))
            return None
    spent.append(int(r.headers.get("character-cost") or cost(said)))
    print("credits:", spent[-1], flush=True)
    j = json.loads(r.read())
    x = np.frombuffer(base64.b64decode(j["audio_base64"]), dtype="<i2").astype(np.float32) / 32768
    t0, t1 = j["alignment"]["character_start_times_seconds"], j["alignment"]["character_end_times_seconds"]
    at, out = 0, []
    for n, s in enumerate(said):
        last = at + len(s) - 1
        a = 0 if n == 0 else (t1[at - 3] + t0[at]) / 2      # (cut in the middle of the pause between two lines)
        b = len(x) / RATE if n == len(said) - 1 else (t1[last] + t0[last + 3]) / 2
        at += len(s) + 2
        y = x[int(a * RATE):int(b * RATE)]
        out.append((y,) + pitch(y))
    return out


def main():
    fixes = [a for a in ARGS if a.isupper()] or ["FINGR"]
    most = int(next((a[4:] for a in ARGS if a.startswith("max=")), 10 ** 9))
    path_ix = os.path.join(OUT, "index.json")
    with open(path_ix, encoding="utf-8") as f:
        index = json.load(f)
    want = {t: s for t, s in todo(fixes).items() if NAME + "|" + t not in index}
    groups = [{t: s for t, s in want.items() if t.startswith("teach|") == teach} for teach in (False, True)]
    print("%d lines to record, about %d credits for one reading" % (len(want), sum(cost(g.values()) for g in groups if g)))
    for t in want:
        print("  ", t)
    if "dry" in ARGS or not want:
        return
    with open(os.path.join(os.path.expanduser("~"), "Elevenlabs-key.txt"), encoding="utf-8-sig") as f:
        key = f.read().strip()
    usual, best = VOICES[NAME].get("pitch"), {}
    for teach, group in enumerate(groups):
        left = list(group)
        for take in range(TRIES):
            if not left:
                break
            if sum(spent) + cost([group[t] for t in left]) > most:
                print("stopping here: the next reading would go over", most, "credits")
                break
            got = []
            for part in parts(left, group):
                new = ask(key, [group[t] for t in part], 0.9 if teach else 0.85)   # calm and slowish (the user asked); the clearance a bit slower
                if not new:
                    break
                got += new
            if not got:
                break
            usual = usual or float(np.median([c[1] for c in got if c[1]]))
            for t, (y, p, n) in zip(left, got):
                off = 12 * float(np.log2(p / usual)) if p else 99
                if t not in best or abs(off) < abs(best[t][1]):
                    best[t] = (y, off)
            left = [t for t in group if abs(best[t][1]) > OFF]
    for t, (y, off) in best.items():
        teach = t.startswith("teach|")
        # Radio pieces are played back to back, so trim them tight; the teacher keeps the pauses (a long one is cut to half a second).
        y = tighten(y, RATE, keep=0.5 if teach else 0.12, longest=0.6 if teach else 0.3)
        loud = np.sqrt(np.mean(y[np.abs(y) > 0.02] ** 2))
        y = y * min(0.12 / loud, 0.97 / np.abs(y).max())     # as loud as the other clips
        file = hashlib.sha1(("el2" + NAME + MODEL + t + want[t]).encode()).hexdigest()[:10] + ".mp3"
        enc = lameenc.Encoder()
        enc.set_bit_rate(64); enc.set_in_sample_rate(RATE); enc.set_channels(1); enc.set_quality(2)
        with open(os.path.join(OUT, file), "wb") as f:
            f.write(enc.encode((np.clip(y, -1, 1) * 32767).astype(np.int16).tobytes()) + enc.flush())
        index[NAME + "|" + t] = file
        print("%+.1f semitones  %4.1f s  %s" % (off, len(y) / RATE, t))
    with open(path_ix, "w", encoding="utf-8", newline="\n") as f:
        json.dump(index, f, indent=1, sort_keys=True)
    print("%d new clips, %d credits" % (len(best), sum(spent)))


if __name__ == "__main__":
    main()
