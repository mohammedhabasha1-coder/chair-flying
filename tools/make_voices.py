"""
CHAIR FLYING - make the radio voice clips.

Reads every radio call in data.js (for each airplane, runway and random pick), says it with a
natural-sounding voice (Kokoro, free and runs on this computer) and saves small MP3 clips in
voices/, plus voices/index.json so the app can find them. Calls with no clip are read by the
device's built-in voice instead, so run this again after you add or change a radio call.

Setup (once): the voice program and model live outside the project, in
  %USERPROFILE%\\.chair-flying-voices\\
    .venv\\                      Python with kokoro-onnx, soundfile, lameenc, json5
    kokoro-v1.0.int8.onnx       the voice model
    voices-v1.0.bin             the voices

Run:
  %USERPROFILE%\\.chair-flying-voices\\.venv\\Scripts\\python tools\\make_voices.py
"""
import hashlib
import itertools
import json
import os
import re
import sys

import json5
import lameenc
import numpy as np
from kokoro_onnx import Kokoro

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "voices")
MODEL_DIR = os.path.join(os.path.expanduser("~"), ".chair-flying-voices")

# Who sounds like what. Other voices: af_bella, af_nicole, af_sarah, am_adam, am_fenrir,
# am_puck, am_eric, am_liam, bm_george, bf_emma ... (a = American, b = British, f/m = voice).
VOICES = {
    "pilot":   {"voice": "am_michael", "speed": 1.18},
    "callout": {"voice": "am_michael", "speed": 1.0},
    "tower":   {"voice": "af_heart",   "speed": 1.22},
}

# ---- read data.js (it's a JavaScript object, which json5 understands) ----
def load_data():
    with open(os.path.join(ROOT, "data.js"), encoding="utf-8") as f:
        src = f.read()
    start = src.index("=", src.index("CHAIR_FLYING_DATA")) + 1
    end = src.rindex("}") + 1
    return json5.loads(src[start:end])

def expand(text, v):
    return re.sub(r"\{(\w+)\}", lambda m: v.get(m.group(1), m.group(0)), str(text or ""))

# ---- the same rules as sound.js: which words get said, and by whom ----
def lines(text, only_tower=False):
    out = []
    if not only_tower:
        m = re.match(r'^(?:Radio|Read back):\s*"(.+)"\s*$', text)
        if m:
            out.append(("pilot", m.group(1)))
        else:
            m = re.match(r'^Say\s*"(.+)"\s*$', text)
            if m:
                out.append(("callout", m.group(1)))
    for m in re.finditer(r'(?:Tower|Ground):\s*"([^"]+)"', text):
        out.append(("tower", m.group(1)))
    return out

# Say it like a pilot: "227AT" -> "two two seven alpha tango", "runway 36" -> "runway three six".
ALPHA = dict(zip("ABCDEFGHIJKLMNOPQRSTUVWXYZ", "alpha bravo charlie delta echo foxtrot golf hotel india juliet "
                 "kilo lima mike november oscar papa quebec romeo sierra tango uniform victor whiskey x-ray yankee zulu".split()))
DIGIT = "zero one two three four five six seven eight niner".split()
def digits(s): return " ".join(DIGIT[int(c)] for c in s)
def letters(s): return " ".join(ALPHA[c] for c in s)
def phrase(text):
    t = re.sub(r"\bN(\d+[A-Z]{0,2})\b", r"November \1", text)
    t = re.sub(r"\b(\d+)([A-Z]{1,2})\b", lambda m: digits(m.group(1)) + " " + letters(m.group(2)), t)
    t = re.sub(r"\b(runway|number|Bravo|Alpha) (\d+)\b", lambda m: m.group(1) + " " + digits(m.group(2)), t, flags=re.I)
    t = re.sub(r"(\d),(\d{3})", r"\1\2", t)
    return t

# Radio talk is quick: trim the quiet at each end, and shorten long pauses (at commas) to 0.12 s.
def tighten(samples, rate, keep=0.12, longest=0.16):
    win = int(0.01 * rate)
    n = len(samples) // win
    if n == 0:
        return samples
    loud = np.abs(samples[: n * win]).reshape(n, win).max(axis=1) > 0.012
    idx = np.where(loud)[0]
    if not len(idx):
        return samples
    first, last = max(0, idx[0] - 3), min(n, idx[-1] + 8)
    out, i = [], first
    while i < last:
        j = i
        while j < last and not loud[j]:
            j += 1
        if j > i:                                   # a quiet stretch from window i to j
            gap = (j - i) * win
            out.append(samples[i * win: i * win + min(gap, int((keep if gap > longest * rate else 1) * rate))])
            i = j
        else:
            out.append(samples[i * win: (i + 1) * win])
            i += 1
    return np.concatenate(out)

# ---- every call in every flight ----
def all_calls(data):
    calls = {}
    for sc in data["scenarios"]:
        planes = [p for p in data["airplanes"] if p.get("type") == sc.get("airplaneType")]
        groups = [opts for opts in (sc.get("randomPicks") or {}).values() if opts]
        for plane, rwy, picks in itertools.product(planes, sc.get("runways") or [{}], itertools.product(*groups)):
            v = {"callsign": plane.get("callsign") or plane.get("tail"), "tail": plane.get("tail"),
                 "runway": rwy.get("id", ""), "dir": rwy.get("dir", ""), "Dir": rwy.get("dir", "").capitalize(),
                 "hdg": rwy.get("hdg", ""), "hold": rwy.get("hold", ""), "exit": rwy.get("exit", ""), "taxiRoute": rwy.get("taxiRoute", ""),
                 "tpa": sc.get("tpa", "")}
            for pick in picks:
                for k, val in pick.items():
                    v[k] = expand(val, v)
            for seg in (sc.get("phases") or []) + (sc.get("problems") or []):
                for who, said in lines(expand(seg.get("situation"), v), True):
                    calls[who + "|" + said] = (who, said)
                for step in seg.get("steps") or []:
                    for who, said in lines(expand(step.get("text"), v)) + lines(expand(step.get("situation"), v), True):
                        calls[who + "|" + said] = (who, said)
    return calls

def main():
    sys.exit("The pattern's calls are recorded by make_pattern_voices.py now (Bella and Nik). This one would take them out.")
    data = load_data()
    calls = all_calls(data)
    os.makedirs(OUT, exist_ok=True)
    kokoro = Kokoro(os.path.join(MODEL_DIR, "kokoro-v1.0.int8.onnx"), os.path.join(MODEL_DIR, "voices-v1.0.bin"))
    index, keep, made = {}, set(), 0
    for key, (who, said) in sorted(calls.items()):
        cfg = VOICES[who]
        spoken = phrase(said)
        name = "%s-%s.mp3" % (who, hashlib.sha1(("v2" + cfg["voice"] + str(cfg["speed"]) + spoken).encode()).hexdigest()[:10])
        index[key] = name
        keep.add(name)
        path = os.path.join(OUT, name)
        if os.path.exists(path):
            continue
        samples, rate = kokoro.create(spoken, voice=cfg["voice"], speed=cfg["speed"], lang="en-us")
        samples = tighten(samples, rate)
        enc = lameenc.Encoder()
        enc.set_bit_rate(48); enc.set_in_sample_rate(rate); enc.set_channels(1); enc.set_quality(2)
        pcm = (np.clip(samples, -1, 1) * 32767).astype(np.int16).tobytes()
        with open(path, "wb") as f:
            f.write(enc.encode(pcm) + enc.flush())
        made += 1
        print("made", name, "-", spoken)
    # Remove clips for calls that are gone.
    for f in os.listdir(OUT):
        if f.endswith(".mp3") and f not in keep:
            os.remove(os.path.join(OUT, f))
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as f:
        json.dump(index, f, indent=1, ensure_ascii=False, sort_keys=True)
    print("%d calls, %d new clips, in %s" % (len(index), made, OUT))

if __name__ == "__main__":
    sys.exit(main())
