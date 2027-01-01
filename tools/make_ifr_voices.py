"""
CHAIR FLYING - make the voice clips for Garmin and IFR practice (ifr.js).

What's said is in ifr-data.js. voices/ifr/index.json lists every clip with who says it and the words, spelled the way they're said.
To write that list again after changing ifr-data.js, open the app and run this in the browser's console, and save what it gives as voices/ifr/index.json:
  copy(JSON.stringify(CHAIR_FLYING_IFR.lines(), null, 1))
Then, with the same free voices as make_voices.py (Kokoro, on this computer):

  %USERPROFILE%\\.chair-flying-voices\\.venv\\Scripts\\python tools\\make_ifr_voices.py [only these clips, like c1.mp3]
"""
import json
import os
import re
import sys

import lameenc
import numpy as np
from kokoro_onnx import Kokoro

from make_voices import MODEL_DIR, ROOT, tighten

OUT = os.path.join(ROOT, "voices", "ifr")
VOICES = {"gnd": ("am_puck", 1.15), "app": ("af_bella", 1.12), "twr": ("af_heart", 1.18), "pilot": ("am_michael", 1.15), "teacher": ("am_michael", 0.97)}
# Abbreviations run together (the user, 31 Dec 2026): what the voice makes of them -> how they're said
SOUNDS = [("ILS", r"ˈɪlz|ˌaɪˌɛlˈɛs|ˈɪls", "ˌIˌɛlˈɛs"), ("DME", r"dˌiːˌɛmˈiː", "dˈiːɛmˌiː"), ("VOR", r"vˌiːˌoʊˈɑːɹ|vˈoːɹ|vˈɔːɹ", "vˌiːoʊˈɑːɹ"), ("LPV", r"ˌɛlpˌiːvˈiː", "ˌɛlpiːvˈiː"), ("GPS", r"dʒˌiːpˌiːˈɛs", "dʒˌiːpiːˈɛs")]


def speak(kokoro, text, voice, speed):
    ph = kokoro.tokenizer.phonemize(text, "en-us")
    for word, heard, right in SOUNDS:
        if re.search(r"\b%s\b" % word, text):
            if not re.search(heard, ph):
                print("   (%s sounds different here: %s)" % (word, ph))
            ph = re.sub(heard, right, ph)
    return kokoro.create(ph, voice=voice, speed=speed, lang="en-us", is_phonemes=True)


def main():
    with open(os.path.join(OUT, "index.json"), encoding="utf-8") as f:
        jobs = json.load(f)
    kokoro = Kokoro(os.path.join(MODEL_DIR, "kokoro-v1.0.int8.onnx"), os.path.join(MODEL_DIR, "voices-v1.0.bin"))
    for name, (who, text) in jobs.items():
        if sys.argv[1:] and name not in sys.argv[1:]:
            continue
        voice, speed = VOICES[who]
        x, rate = speak(kokoro, text, voice, speed)
        x = tighten(x, rate, *((0.3, 0.4) if who == "teacher" else (0.14, 0.2)))
        enc = lameenc.Encoder()
        enc.set_bit_rate(32); enc.set_in_sample_rate(rate); enc.set_channels(1); enc.set_quality(2)
        with open(os.path.join(OUT, name), "wb") as f:
            f.write(enc.encode((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes()) + enc.flush())
        print("%-20s %5.1f s  %s" % (name, len(x) / rate, text), flush=True)


if __name__ == "__main__":
    main()
