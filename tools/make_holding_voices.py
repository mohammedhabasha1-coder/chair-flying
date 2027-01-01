"""
CHAIR FLYING - make the voice clips for the Holding Practice clearances.

Says them with the same voice as Tower in the traffic pattern (see make_voices.py, which also has
the setup). There are far too many clearances to record each one whole, so each is cut where a
controller takes a breath anyway, at the commas, and the app plays the pieces one after another:
  callsign | cleared to ..., hold ... | legs | left turns | maintain ... | expect further clearance ...
Saves small MP3s in voices/holding/ and their list, index.json (the words of a piece -> its file).

Run it again after changing the fixes in holding.js or the chart data in holding-data.js:
  %USERPROFILE%\\.chair-flying-voices\\.venv\\Scripts\\python tools\\make_holding_voices.py
"""
import hashlib
import json
import os

import json5
import lameenc
import numpy as np
from kokoro_onnx import Kokoro

from make_voices import DIGIT, MODEL_DIR, ROOT, VOICES, digits, load_data, phrase, tighten

SPEED = 0.63                                        # slower than the pattern calls (the user asked): you copy this one down
# The walk-through ("Walk me through it"): a calm instructor, not on the radio, slowish (the user asked).
# Its lines come from tools/holding-walk-lines.json (made by tools/list_walk_lines.py).
TEACHER = {"voice": "af_heart", "speed": 0.82, "kbps": 64}   # a better MP3: every letter of "A. T. C." comes through
OUT = os.path.join(ROOT, "voices", "holding")
# Words the voice says wrong from their spelling, and the sounds to use instead (Kokoro's phonemes).
# "Cowboy" came out as "cow by" (the user heard it); with "boy" stressed it's clear.
SOUNDS = {"cowboy": ("kˈaʊbɔɪ", "kˈaʊ bˈoɪ"),
          # Letters run together, the first a bit stronger (the user picked it for DME, 31 Dec 2026, and wants every abbreviation like it)
          "v o r": ("vˈiː ˈoʊ ˈɑːɹ", "vˈiːoʊˌɑːɹ"), "a vor": ("vˌiːˌoʊˈɑːɹ", "vˈiːoʊˌɑːɹ"), "the vor": ("vˌiːˌoʊˈɑːɹ", "vˈiːoʊˌɑːɹ"),
          "obs": ("ˌoʊbˌiːˈɛs", "ˈoʊbiːˌɛs"), "a. t. c.": ("ˈeɪ. tˈiː. sˈiː.", "ˈeɪtiːsˌiː")}
WORDS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"]


def read(name):
    with open(os.path.join(ROOT, name), encoding="utf-8") as f:
        return f.read()


def literal(src, name, end):
    """A var in holding.js (a JavaScript value, which json5 understands)."""
    start = src.index("=", src.index("var " + name + " =")) + 1
    return json5.loads(src[start:src.index(end, start)])


def compass(d):
    return WORDS[int((d % 360) / 45 + 0.5) % 8]


def pieces():
    js, data = read("holding.js"), read("holding-data.js")
    places, vor_places = literal(js, "PLACES", ";"), literal(js, "VOR_PLACES", ";")
    airway, say = literal(js, "AIRWAY", ";"), literal(js, "SAY", ";")
    chart = json5.loads(data[data.index("=") + 1:data.rindex(";")])
    vors = chart["vors"]

    def name(vor):
        return say.get(vors[vor]["name"], vors[vor]["name"])

    out = {}                                        # the words on screen -> the words said
    for p in load_data()["airplanes"]:
        out[p["callsign"]] = phrase(p["callsign"]) + ","
    for fix, sound in places.items():
        to, go = "cleared to %s, " % fix, "cleared to %s intersection, " % sound
        for vor, radial, miles in chart["fixes"][fix]["rad"]:
            if miles > 50:
                continue
            for out_course in [radial] + ([radial + 180] if round(miles) >= 5 else []):
                d = compass(out_course)
                out[to + "hold %s on the %s %03d radial" % (d, vors[vor]["name"], radial)] = \
                    go + "hold %s on the %s %s radial," % (d, name(vor), digits("%03d" % radial))
                a = airway.get(fix)
                if a and a["vor"] == vor and a["radial"] == radial:
                    n = a["name"][1:]
                    out[to + "hold %s on Victor %s" % (d, n)] = go + "hold %s on victor %s," % (d, say[a["name"]])
    for v in vor_places:
        kind = "vor tack" if vors[v]["kind"] == "VORTAC" else "V O R"
        to, go = "cleared to %s %s, " % (vors[v]["name"], vors[v]["kind"]), "cleared to the %s %s, " % (name(v), kind)
        for radial in range(10, 361, 10):
            out[to + "hold %s on the %03d radial" % (compass(radial), radial)] = go + "hold %s on the %s radial," % (compass(radial), digits("%03d" % radial))
    for n in (3, 5):
        out["%d mile legs" % n] = DIGIT[n] + " mile legs,"
    out["left turns"] = "left turns."
    for n in (3, 4, 5, 6):
        out["Maintain %d,000" % n] = "Maintain %s thousand." % DIGIT[n]
    for m in range(0, 24 * 60, 10):
        t = "%02d%02d" % (m // 60, m % 60)
        out["Expect further clearance " + t] = "Expect further clearance %s." % digits(t)
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    kokoro, tower = None, dict(VOICES["tower"], speed=SPEED)
    index, made, length = {}, 0, []
    # Clips from other voices (like "bella|...", made by make_holding_voices_elevenlabs.py) are kept as they are.
    old = os.path.join(OUT, "index.json")
    if os.path.exists(old):
        with open(old, encoding="utf-8") as f:
            index.update({k: v for k, v in json.load(f).items() if "|" in k and not k.startswith("teach|")})
    todo = [(t, s, tower) for t, s in pieces().items()]
    walk = os.path.join(ROOT, "tools", "holding-walk-lines.json")
    if os.path.exists(walk):
        with open(walk, encoding="utf-8") as f:
            todo += [("teach|" + t, s, TEACHER) for t, s in json.load(f).items()]
    for text, spoken, cfg in sorted(todo, key=lambda x: x[0]):
        SPEED_ = cfg["speed"]
        fixes = [v for w, v in SOUNDS.items() if w in spoken.lower()]
        file = hashlib.sha1(("v1" + cfg["voice"] + str(SPEED_) + str(cfg.get("kbps", "")) + spoken + "".join(v[1] for v in fixes)).encode()).hexdigest()[:10] + ".mp3"
        index[text] = file
        path = os.path.join(OUT, file)
        if os.path.exists(path):
            continue
        kokoro = kokoro or Kokoro(os.path.join(MODEL_DIR, "kokoro-v1.0.int8.onnx"), os.path.join(MODEL_DIR, "voices-v1.0.bin"))
        if fixes:                                   # say it by its sounds, with the fixed words
            ph = kokoro.tokenizer.phonemize(spoken, "en-us")
            for wrong, right in fixes:
                ph = ph.replace(wrong, right)
            samples, rate = kokoro.create(ph, voice=cfg["voice"], speed=SPEED_, lang="en-us", is_phonemes=True)
        else:
            samples, rate = kokoro.create(spoken, voice=cfg["voice"], speed=SPEED_, lang="en-us")
        samples = tighten(samples, rate, keep=0.4, longest=0.5) if cfg is TEACHER else tighten(samples, rate)   # (the teacher keeps the pauses)
        loud = np.sqrt(np.mean(samples[np.abs(samples) > 0.02] ** 2))
        samples = samples * min(0.12 / loud, 0.97 / np.abs(samples).max())   # every piece equally loud
        length.append((round(len(samples) / rate, 2), spoken))
        enc = lameenc.Encoder()
        enc.set_bit_rate(cfg.get("kbps", 40)); enc.set_in_sample_rate(rate); enc.set_channels(1); enc.set_quality(2)
        with open(path, "wb") as f:
            f.write(enc.encode((np.clip(samples, -1, 1) * 32767).astype(np.int16).tobytes()) + enc.flush())
        made += 1
    for f in os.listdir(OUT):                       # remove clips for words that are gone
        if f.endswith(".mp3") and f not in index.values():
            os.remove(os.path.join(OUT, f))
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(index, f, indent=1, sort_keys=True)
    print("%d pieces, %d new clips" % (len(index), made))
    for row in sorted(length)[:4] + sorted(length)[-4:]:
        print(row)


if __name__ == "__main__":
    main()
