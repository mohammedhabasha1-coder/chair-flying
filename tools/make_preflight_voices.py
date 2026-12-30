"""
CHAIR FLYING - record the preflight's voice guide in an ElevenLabs voice.

Reads every line of the steps' voice lists in data.js (say: "...") and cockpit-data.js (tell: [...]), records the ones that aren't recorded yet, and
lists them in voices/preflight/index.json (line -> file). The lines are read in one go, like one talk, and then cut
apart by ElevenLabs' own timings: that keeps the tone the same from line to line. A line that comes out more than OFF
semitones from the voice's usual pitch is read again, up to TAKES times in all, and the nearest one is kept.

The key is read from %USERPROFILE%\\Elevenlabs-key.txt (never written anywhere). Run it with the voices venv:
  %USERPROFILE%\\.chair-flying-voices\\.venv\\Scripts\\python tools\\make_preflight_voices.py <voice> [again] [max=<credits>] [dry]
again: record every line anew. max: ask for nothing more that would go over this many credits. dry: only say what it would cost. Each voice keeps its own list (<voice>.json) and clips, so running it with a voice that's
already recorded just switches the app to it. index.json is the list the app plays.
"""
import base64
import hashlib
import json
import os
import re
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import lameenc
import numpy as np

ARGS, sys.argv = sys.argv[1:], sys.argv[:1]              # (that script reads a voice name of its own from here)
from make_holding_voices_elevenlabs import pitch  # noqa: E402
from make_voices import ROOT, tighten  # noqa: E402

VOICES = {
    "alex": "xGlGKBuNUZYW7Vx2RHol", "andrew": "gUABw7pXQjhjt0kNFBTF", "brian": "ByWUwXA3MMLREYmxtB32", "katie": "bvMZMnarbkfhNIELj5QP",
    "marlowe": "bw7U2BkuPkNT7YOsif4t", "natasha": "h2sm0NbeIZXHBzJOMYcQ", "jonathan": "0F6wBri3KtnolnAMTeIU", "luke": "RNnkVeW25AwKYxZgnHBH",
    "quentin": "Aa6nEBJJMKJwJkCx8VU2", "max": "Gfpl8Yo74Is0W6cPUWWT", "eryn": "RaFzMbMIfqBcIurH6XF9", "hope": "WZlYpi1yf6zJhNWXih74",
    "robert": "BtWabtumIemAotTjP5sk", "brittney": "2EUn20N7uqcXUxqGrJEF", "joseff": "3TStB8f3X3To0Uj5R7RK", "richard": "fJE3lSefh7YI494JMYYz", "jon": "Cz0K1kOv9tD8l0b5Qu53",
    "ken": "kJKMPwrIKzwVkMKOfRtr", "justin": "uFIXVu9mmnDZ7dTKCBTX", "bryan": "bPMKpgEe88vKSwusXTMU", "josh": "ZoiZ8fuDWInAcwPXaVeq",
    "harper": "c1uwEpPUcC16tq1udqxk", "athena": "Qin2NRfiKVQMJLxnoZaY", "lauren": "DODLEQrClDo8wCz460ld", "abigail": "7jQ3jNk3Fcw65sWUmzun",
}
MODEL, SPEED, RATE = "eleven_multilingual_v2", 0.9, 24000
STABILITY = {"robert": 0.95}                             # (0.85 for the rest: Robert moves up and down more)
TAKES, OFF = 3, 1.5
COST, BATCH = 0.43, 2600                                # credits a letter (from ElevenLabs' own count), letters in one go
USUAL = {"robert": 120.5}                               # Hz: the pitch of the clips the user approved
OUT = os.path.join(ROOT, "voices", "preflight")


def spoken(line):
    # (ATIS is one word, AY-tiss: as "ATIS" he spells it out)
    line = line.replace("BPRS", "B-P-R-S").replace("ELT", "E-L-T").replace("RunUp", "Run Up").replace("ATIS", "Eightiss")
    return re.sub(r"\blead\b", "led", line)                 # (the metal: the voice could say it like "to lead". No line has the other word)


spent = []


def ask(name, key, said):
    """The lines read in one go: [(samples, pitch in Hz)], one for each line."""
    body = {"text": "\n\n".join(said), "model_id": MODEL,
            "voice_settings": {"stability": STABILITY.get(name, 0.85), "similarity_boost": 0.75, "style": 0.0, "speed": SPEED}}
    req = urllib.request.Request(
        "https://api.elevenlabs.io/v1/text-to-speech/%s/with-timestamps?output_format=pcm_%d" % (VOICES[name], RATE),
        data=json.dumps(body).encode(), headers={"xi-api-key": key, "Content-Type": "application/json"})
    try:
        r = urllib.request.urlopen(req, timeout=180)
    except urllib.error.HTTPError as e:
        sys.exit("ElevenLabs said %d: %s" % (e.code, e.read().decode()[:300]))
    spent.append(int(r.headers.get("character-cost") or cost(said)))
    print("credits:", spent[-1])
    j = json.loads(r.read())
    x = np.frombuffer(base64.b64decode(j["audio_base64"]), dtype="<i2").astype(np.float32) / 32768
    t0, t1 = j["alignment"]["character_start_times_seconds"], j["alignment"]["character_end_times_seconds"]
    at, out = 0, []
    for n, s in enumerate(said):
        first, last = at, at + len(s) - 1
        a = 0 if n == 0 else (t1[first - 3] + t0[first]) / 2                   # (cut in the middle of the pause between two lines)
        b = len(x) / RATE if n == len(said) - 1 else (t1[last] + t0[last + 3]) / 2
        at += len(s) + 2
        y = tighten(x[int(a * RATE):int(b * RATE)], RATE, keep=0.5, longest=0.6)
        loud = np.sqrt(np.mean(y[np.abs(y) > 0.02] ** 2))
        y = y * min(0.12 / loud, 0.97 / np.abs(y).max())
        out.append((y, pitch(y)[0]))
    return out


def cost(said):
    return int(COST * sum(len(s) + 2 for s in said))


def main():
    name = ARGS[0]
    most = int(next((a[4:] for a in ARGS if a.startswith("max=")), 10 ** 9))
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + ".json")
    index = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
    with open(os.path.join(ROOT, "data.js"), encoding="utf-8") as f:
        lines = re.findall(r'\bsay: "([^"]+)"', f.read())
    with open(os.path.join(ROOT, "cockpit-data.js"), encoding="utf-8") as f:
        lines += [s for t in re.findall(r"\btell: (\[.*?\])(?= \})", f.read()) for s in json.loads(t) if s]
    lines = list(dict.fromkeys(lines))
    take = os.urandom(3).hex() if "again" in ARGS else ""
    want = {s: name + "-" + hashlib.sha1((name + take + spoken(s)).encode()).hexdigest()[:10] + ".mp3" for s in lines}
    todo = [s for s in lines if take or not index.get(s, "").startswith(name + "-")]
    print("%d lines to record, about %d credits for one reading" % (len(todo), cost([spoken(s) for s in todo])))
    if "dry" in ARGS:
        return
    if todo:
        with open(os.path.join(os.path.expanduser("~"), "Elevenlabs-key.txt"), encoding="utf-8-sig") as f:
            key = f.read().strip()
        usual, best, left = USUAL.get(name), {}, todo
        for take in range(TAKES):
            groups = [[]]
            for s in left:
                if groups[-1] and sum(len(q) + 2 for q in groups[-1] + [s]) > BATCH:
                    groups.append([])
                groups[-1].append(s)
            if sum(spent) + cost([spoken(s) for s in left]) > most:
                print("stopping here: the next reading would go over", most, "credits")
                break
            with ThreadPoolExecutor(3) as pool:
                read = list(pool.map(lambda g: ask(name, key, [spoken(s) for s in g]), groups))
            got = [(s, c) for g, r in zip(groups, read) for s, c in zip(g, r)]
            usual = usual or float(np.median([c[1] for _, c in got if c[1]]))
            for s, (y, p) in got:
                off = 12 * float(np.log2(p / usual)) if p else 99
                if s not in best or abs(off) < abs(best[s][1]):
                    best[s] = (y, off)
            left = [s for s in todo if abs(best[s][1]) > OFF]
            print("reading %d: %d lines still more than %.1f semitones off" % (take + 1, len(left), OFF))
            if not left:
                break
        for s, (y, off) in best.items():
            enc = lameenc.Encoder()
            enc.set_bit_rate(64); enc.set_in_sample_rate(RATE); enc.set_channels(1); enc.set_quality(2)
            with open(os.path.join(OUT, want[s]), "wb") as f:
                f.write(enc.encode((np.clip(y, -1, 1) * 32767).astype(np.int16).tobytes()) + enc.flush())
            index[s] = want[s]
            print("%+.1f semitones  %4.1f s  %s" % (off, len(y) / RATE, s))
        print("credits in all:", sum(spent))
    index = {s: index[s] for s in lines if s in index}      # (a step with a line that is not in here stays silent)
    for p in (path, os.path.join(OUT, "index.json")):
        with open(p, "w", encoding="utf-8", newline="\n") as f:
            json.dump(index, f, indent=1, ensure_ascii=False)
    print(len(todo), "recorded,", len(lines), "lines in all")


if __name__ == "__main__":
    main()
