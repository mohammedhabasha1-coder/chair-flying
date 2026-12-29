"""
CHAIR FLYING - record one fix's Holding Practice clips in an ElevenLabs voice, to try it out there first.

The user tries a voice on FINGR before the other fixes get it (Bella first, then Robert).
Makes the FINGR clearance pieces (and the callsigns, altitudes and times every clearance uses) and the
FINGR walk-through lines, saves them in voices/holding/ next to the first voice's clips, and lists them
in index.json as "<voice>|<piece>" and "<voice>|teach|<line>". holding.js plays them for the fixes in its
VOICE list and keeps the first voice for the rest; the first voice's clips stay, so a fix can switch back.

The ElevenLabs key is read from a file outside the repo (it is never written anywhere):
  %USERPROFILE%\\Elevenlabs-key.txt
It costs about 1 credit a letter; a clip that is already made isn't asked for again.
Run it with the voices venv (see make_holding_voices.py):
  %USERPROFILE%\\.chair-flying-voices\\.venv\\Scripts\\python tools\\make_holding_voices_elevenlabs.py robert
The FINGR walk-through lines come from tools/holding-walk-lines-fingr.json (caption -> words to say).
"""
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

FIX = "FINGR"
# The voices tried so far. The user wants a steady tone from clip to clip, natural, calm and easy to listen to:
# a high stability, and any clip whose pitch is off from the rest is recorded again (see main).
VOICES = {
    "bella": {"id": "hpp4J3VqNfWAUOO0d1Us", "model": "eleven_v3", "stability": 0.5},
    "robert": {"id": "BtWabtumIemAotTjP5sk", "model": "eleven_multilingual_v2", "stability": 0.95, "pitch": 119},   # (a library voice: needs a paid plan)
}
NAME = sys.argv[1] if len(sys.argv) > 1 else "robert"
VOICE_ID, MODEL, STABILITY = VOICES[NAME]["id"], VOICES[NAME]["model"], VOICES[NAME]["stability"]
RATE = 24000
OFF = 2.0           # semitones from the voice's usual pitch before a clip is redone
TRIES = 3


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


def todo():
    out = {}
    for text, spoken in pieces().items():
        if text.startswith("cleared to ") and FIX not in text:
            continue                                # only this fix's clearances
        if text.startswith("Expect further clearance"):
            continue                                # the times are cut in three, below
        out[text] = spoken.replace("bonnum", "Bonham")    # (spelled for the first voice; ElevenLabs says it right)
    # "Expect further clearance" | "zero six" | "two zero.": 31 short clips instead of 144 long ones.
    out["Expect further clearance"] = "Expect further clearance,"
    for h in range(24):
        out["efc-hh|%02d" % h] = digits("%02d" % h)
    for m in range(0, 60, 10):
        out["efc-mm|%02d" % m] = digits("%02d" % m) + "."
    with open(os.path.join(ROOT, "tools", "holding-walk-lines-fingr.json"), encoding="utf-8") as f:
        for caption, said in json.load(f).items():
            # ElevenLabs reads letters and names well as written; only the numbers stay spelled out, and letters that look like a word.
            said = said.replace("A. T. C.", "ATC").replace("D M E", "DME").replace("bonnum", "Bonham")
            said = said.replace("VOR", "V-O-R").replace("OBS", "O-B-S")
            out["teach|" + caption] = said
    return out


def ask(key, text, speed):
    body = json.dumps({"text": text, "model_id": MODEL,
                       "voice_settings": {"stability": STABILITY, "similarity_boost": 0.75, "style": 0.0, "speed": speed}}).encode()
    req = urllib.request.Request(
        "https://api.elevenlabs.io/v1/text-to-speech/%s?output_format=pcm_%d" % (VOICE_ID, RATE), data=body,
        headers={"xi-api-key": key, "Content-Type": "application/json"})
    for tries in range(4):
        try:
            return np.frombuffer(urllib.request.urlopen(req, timeout=90).read(), dtype="<i2").astype(np.float32) / 32768
        except urllib.error.HTTPError as e:
            msg = e.read().decode()[:300]
            if e.code in (429, 500, 502, 503) and tries < 3:
                time.sleep(2 ** tries * 3)
                continue
            sys.exit("ElevenLabs said %d: %s" % (e.code, msg))


def main():
    with open(os.path.join(os.path.expanduser("~"), "Elevenlabs-key.txt"), encoding="utf-8-sig") as f:
        key = f.read().strip()
    path_ix = os.path.join(OUT, "index.json")
    with open(path_ix, encoding="utf-8") as f:
        index = json.load(f)
    made = letters = 0
    new = {}                                        # file -> [samples, pitch, voiced, words, speed, teach]
    for text, said in sorted(todo().items()):
        teach = text.startswith("teach|")
        speed = 0.9 if teach else 0.85             # calm and slowish (the user asked); the clearance a bit slower
        file = hashlib.sha1(("el1" + NAME + MODEL + str(STABILITY) + str(speed) + said).encode()).hexdigest()[:10] + ".mp3"
        index[NAME + "|" + text] = file
        if os.path.exists(os.path.join(OUT, file)) or file in new:
            continue
        x = ask(key, said, speed)
        letters += len(said)
        new[file] = [x, *pitch(x), said, speed, teach]
        if len(new) % 10 == 0:
            print(len(new), "made,", letters, "letters so far", flush=True)
    # The same tone in every clip: redo the ones whose pitch is off from the voice's usual one.
    # (Only clips long enough to measure; "zero six" is too short to tell.)
    sure = [v[1] for v in new.values() if v[2] >= 12]
    usual = VOICES[NAME].get("pitch") or (float(np.median(sure)) if sure else 0)   # (Hz: the clips already in the app)
    redone = 0
    for file, v in new.items():
        for _ in range(TRIES - 1):
            if not usual or v[2] < 12 or abs(12 * np.log2(v[1] / usual)) <= OFF:
                break
            x = ask(key, v[3], v[4])
            letters += len(v[3]); redone += 1
            p, n = pitch(x)
            if n >= 12 and abs(np.log2(p / usual)) < abs(np.log2(v[1] / usual)):
                v[:3] = [x, p, n]
    off = [(round(12 * np.log2(v[1] / usual), 1), v[3]) for v in new.values() if v[2] >= 12 and abs(12 * np.log2(v[1] / usual)) > OFF]
    for file, v in new.items():
        # Radio pieces are played back to back, so trim them tight; the teacher keeps the pauses (a long one is cut to half a second).
        samples = tighten(v[0], RATE, keep=0.5 if v[5] else 0.12, longest=0.6 if v[5] else 0.3)
        loud = np.sqrt(np.mean(samples[np.abs(samples) > 0.02] ** 2))
        samples = samples * min(0.12 / loud, 0.97 / np.abs(samples).max())   # as loud as the other clips
        enc = lameenc.Encoder()
        enc.set_bit_rate(64); enc.set_in_sample_rate(RATE); enc.set_channels(1); enc.set_quality(2)
        with open(os.path.join(OUT, file), "wb") as f:
            f.write(enc.encode((np.clip(samples, -1, 1) * 32767).astype(np.int16).tobytes()) + enc.flush())
        made += 1
    spread = [12 * np.log2(v[1] / usual) for v in new.values() if v[2] >= 12]
    if spread:
        print("usual pitch %.0f Hz; clips within %.1f semitones of it (90%%: %.1f); %d redone" %
              (usual, max(map(abs, spread)), np.percentile(np.abs(spread), 90), redone))
    for row in off:
        print("still off:", row)
    with open(path_ix, "w", encoding="utf-8", newline="\n") as f:
        json.dump(index, f, indent=1, sort_keys=True)
    print("%d new clips, about %d credits" % (made, letters))


if __name__ == "__main__":
    main()
