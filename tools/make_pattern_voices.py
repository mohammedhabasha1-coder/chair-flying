"""
CHAIR FLYING - record the traffic pattern's radio calls in the ElevenLabs voices picked by the user (Bella = Tower, Nik = pilot).

Finds the calls the same way as make_voices.py (all_calls), records the ones that aren't recorded yet and lists them in
voices/index.json. Clips go to voices/ as el-<who>-<hash>.mp3. A call more than OFF semitones from the voice's usual pitch is
read once more, and the nearer one is kept. The key is read as in make_preflight_voices.py. Run it with the voices venv:
  %USERPROFILE%\\.chair-flying-voices\\.venv\\Scripts\\python tools\\make_pattern_voices.py [dry] [pilot|tower] [max=<credits>] [out=<folder>]
out: put the clips (and their list) in another folder, to check them first; a later run without out takes them from voices/ only.
"""
import hashlib
import json
import os
import sys

import lameenc
import numpy as np

ARGS, sys.argv = sys.argv[1:], sys.argv[:1]
import make_preflight_voices as el  # noqa: E402
from make_voices import ROOT, all_calls, load_data, phrase, tighten  # noqa: E402

BELLA, NIK = "hpp4J3VqNfWAUOO0d1Us", "BK54EYgZPb4sYkI91RFj"
WHO = {"tower": ("bella", BELLA), "pilot": ("nik", NIK), "callout": ("nik", NIK)}
SPEED, STABILITY, OFF, BATCH = 1.12, 0.9, 2.5, 1500


def main():
    opt = dict(a.split("=", 1) for a in ARGS if "=" in a)
    out, most = opt.get("out", os.path.join(ROOT, "voices")), int(opt.get("max", 10 ** 9))
    os.makedirs(out, exist_ok=True)
    path = os.path.join(out, "index.json")
    index = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
    calls = all_calls(load_data())
    el.SPEED = SPEED
    for voice, vid in dict(WHO.values()).items():
        el.VOICES[voice], el.STABILITY[voice] = vid, STABILITY
    want = {k: "el-%s-%s.mp3" % (who, hashlib.sha1((WHO[who][1] + phrase(said)).encode()).hexdigest()[:10]) for k, (who, said) in calls.items()}
    for voice in ("nik", "bella"):
        todo = [k for k, (who, _) in calls.items() if WHO[who][0] == voice and not (index.get(k) == want[k] and os.path.exists(os.path.join(out, want[k])))]
        if "pilot" in ARGS and voice != "nik" or "tower" in ARGS and voice != "bella":
            continue
        text = {k: phrase(calls[k][1]).rstrip(".!") + "." for k in todo}
        print(voice, len(todo), "calls, about", el.cost(list(text.values())), "credits")
        if "dry" in ARGS or not todo:
            continue
        with open(os.path.join(os.path.expanduser("~"), "Elevenlabs-key.txt"), encoding="utf-8-sig") as f:
            key = f.read().strip()
        best, left, usual = {}, todo, None
        for take in range(2):
            groups = [[]]
            for k in left:
                if groups[-1] and sum(len(text[q]) + 2 for q in groups[-1] + [k]) > BATCH:
                    groups.append([])
                groups[-1].append(k)
            got = []
            for g in groups:
                if sum(el.spent) + el.cost([text[k] for k in g]) > most:
                    print("stopping here: over", most, "credits")
                    break
                got += zip(g, el.ask(voice, key, [text[k] for k in g]))
            usual = usual or float(np.median([p for _, (_, p) in got if p]))
            for k, (x, p) in got:
                off = 12 * float(np.log2(p / usual)) if p else 99
                if k not in best or abs(off) < abs(best[k][1]):
                    best[k] = (x, off)
            left = [k for k in best if abs(best[k][1]) > OFF]
            print("usual pitch %.0f Hz, reading %d: %d calls more than %.1f semitones off" % (usual, take + 1, len(left), OFF))
            if not left:
                break
        for k, (x, off) in best.items():
            x = tighten(x, el.RATE)
            enc = lameenc.Encoder()
            enc.set_bit_rate(56); enc.set_in_sample_rate(el.RATE); enc.set_channels(1); enc.set_quality(2)
            with open(os.path.join(out, want[k]), "wb") as f:
                f.write(enc.encode((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes()) + enc.flush())
            index[k] = want[k]
            print("%+.1f  %4.1f s  %s" % (off, len(x) / el.RATE, k))
        print("credits:", sum(el.spent))
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            json.dump(index, f, indent=1, ensure_ascii=False, sort_keys=True)


if __name__ == "__main__":
    main()
