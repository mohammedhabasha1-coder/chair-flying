"""
CHAIR FLYING - make the voice clips for Cockpit and Radios.

Reads the calls (CALLS), the days (DAYS) and the taxi routes (ROUTES) in cockpit-data.js and the airplanes in data.js, says
each call with the same free voices as make_voices.py (Kokoro, on this computer), and saves them in
voices/cockpit/ with a list of them in voices/cockpit/index.json. Run it again after changing a call:

  %USERPROFILE%\\.chair-flying-voices\\.venv\\Scripts\\python tools\\make_cockpit_voices.py [only these clips, like atis-36b.mp3]
"""
import json
import os
import re
import sys

import lameenc
import numpy as np
from kokoro_onnx import Kokoro

from make_voices import MODEL_DIR, ROOT, digits, load_data, phrase, tighten

OUT = os.path.join(ROOT, "voices", "cockpit")
VOICES = {"pilot": ("am_michael", 1.18), "ground": ("am_puck", 1.2), "tower": ("af_heart", 1.22)}
# The ATIS: a different controller each day, at the pace of a real McKinney recording (about 2.4 words a second, 0.2 to 0.6 s between items)
ATIS = {"36a": ("am_eric", 0.86), "18a": ("am_echo", 0.9), "36b": ("af_sarah", 1.0), "18b": ("am_fenrir", 1.05)}


def said(text):
    """Spelled the way it's said."""
    return phrase(text.replace("NOTAMs", "No tams"))


# Words said by their sounds: what the voice makes of them (a pattern) -> how the user wants them (DME runs together, the D a bit stronger: take C, 31 Dec 2026)
SOUNDS = {"ILS DME": (r"(ˈɪlz|ˌaɪˌɛlˈɛs) dˌiːˌɛmˈiː", "ˌIˌɛlˈɛs dˈiːɛmˌiː")}


def speak(kokoro, text, voice, speed):
    ph = kokoro.tokenizer.phonemize(text, "en-us")
    for word, (heard, right) in SOUNDS.items():
        if word in text:
            if not re.search(heard, ph):
                raise SystemExit("%s sounds different here, change SOUNDS: %s" % (word, ph))
            ph = re.sub(heard, right, ph)
    return kokoro.create(ph, voice=voice, speed=speed, lang="en-us", is_phonemes=True)


def block(src, name):
    return json.loads(re.search(r"/\*%s\*/(.*?)/\*END\*/" % name, src, re.S).group(1))


def main():
    with open(os.path.join(ROOT, "cockpit-data.js"), encoding="utf-8") as f:
        src = f.read()
    calls, days, routes, planes = block(src, "CALLS"), block(src, "DAYS"), block(src, "ROUTES"), load_data()["airplanes"]
    os.makedirs(OUT, exist_ok=True)
    kokoro = Kokoro(os.path.join(MODEL_DIR, "kokoro-v1.0.int8.onnx"), os.path.join(MODEL_DIR, "voices-v1.0.bin"))
    jobs = {"prop.mp3": ("pilot", calls["prop"]["text"])}
    for day in days.values():
        for key, call in calls.items():
            if key == "prop":
                continue
            for plane in planes if key != "atis" else [None]:
                words = dict(day, route=routes[day["rwy"]]["route"], callsign=plane["callsign"] if plane else "")
                name = key + "-" + (day["id"] if re.search(r"\{(Info|wind)\}", call["text"]) else day["rwy"]) + ("-" + plane["tail"].lstrip("N").lower() if plane else "") + ".mp3"
                jobs[name] = (call["who"], re.sub(r"\{(\w+)\}", lambda m: str(words[m.group(1)]), call["text"]))
    for name, (who, text) in sorted(jobs.items()):
        if sys.argv[1:] and name not in sys.argv[1:]:
            continue
        voice, speed = ATIS[name[5:-4]] if who == "atis" else VOICES[who]
        # (the ATIS in two parts, with a pause after the wind: "knots" ran into "visibility")
        parts = re.split(r"(?<=knots\.) ", text, maxsplit=1) if who == "atis" else [text]
        made = []
        for part in parts:
            x, rate = speak(kokoro, said(part), voice, speed)
            made += [tighten(x, rate, *((0.45, 0.5) if who == "atis" else (0.12, 0.16))), np.zeros(int(0.3 * rate), dtype=x.dtype)]
        samples = np.concatenate(made[:-1])
        enc = lameenc.Encoder()
        enc.set_bit_rate(48); enc.set_in_sample_rate(rate); enc.set_channels(1); enc.set_quality(2)
        with open(os.path.join(OUT, name), "wb") as f:
            f.write(enc.encode((np.clip(samples, -1, 1) * 32767).astype(np.int16).tobytes()) + enc.flush())
        print("%-26s %5.1f s  %s" % (name, len(samples) / rate, said(text)))
    for old in set(os.listdir(OUT)) - set(jobs) - {"index.json"}:
        os.remove(os.path.join(OUT, old))
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as f:
        json.dump(sorted(jobs), f, indent=1)


if __name__ == "__main__":
    main()
