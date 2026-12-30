"""
Makes the Holding Practice chart: the FAA's low altitude en route chart of the McKinney area as
pictures (chart/), and the fixes, VORs and airports to tap on top of it (holding-data.js).

Everything comes from the FAA's public data. The pictures are drawn from the FAA's own print files
(PDF, so as sharp as you like): the Dallas/Fort Worth area chart (A-2), and chart L-17 around it.
The FAA reissues the charts every 56 days. Run this again to refresh it:
    pip install pillow numpy opencv-python-headless pymupdf pyproj
    python tools/make_holding_chart.py
"""
import datetime
import glob
import io
import json
import math
import os
import re
import time
import urllib.parse
import urllib.request
import zipfile

import cv2
import numpy as np
import pymupdf
from PIL import Image
from pyproj import Geod, Transformer

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
BASE = "https://services6.arcgis.com/ssFJjBXIUyZDrSYZ/arcgis/rest/services/%s/FeatureServer/0/query?"
BOX = (-97.35, 32.70, -95.75, 33.80)                # west, south, east, north
PAGE = "https://www.faa.gov/air_traffic/flight_info/aeronav/digital_products/ifr/"
VORS = ["BYP", "CVE", "TTT", "FUZ"]                 # the stations holds are built on
PLACES = "FINGR IKOYA KNACK KARLA WILBR SASIE NOBLY TRISS SOLDO KEYEG CAINE OKUCI TADDI GRABE ADDVL DECAP BYP CVE".split()   # where you can hold, as in holding.js
ULTRA = PLACES                                      # fixes with one more level, twice as sharp again
SPOKEN = {"VORTACW": "VORTAC", "VORW/DME": "VOR/DME"}


def fetch(url):
    """The FAA's servers sometimes drop a connection, so try a few times."""
    for n in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=300) as r:
                return r.read()
        except OSError:
            if n == 5:
                raise
            time.sleep(3 * (n + 1))


def get(layer, box=BOX, where="1=1"):
    q = {"where": where, "outFields": "*", "outSR": 4326, "f": "json"}
    if box:
        q.update(geometry=",".join(map(str, box)), geometryType="esriGeometryEnvelope", inSR=4326)
    d = json.loads(fetch(BASE % layer + urllib.parse.urlencode(q)))
    if "features" not in d or d.get("exceededTransferLimit"):
        raise SystemExit("Incomplete answer from the FAA for " + layer)
    return d["features"]


def pos(g):
    return [round(g["y"], 5), round(g["x"], 5)]


GEOD = Geod(ellps="WGS84")


def course(a, b):
    """True course and distance (NM) from a to b, flat-earth: plenty for 60 NM."""
    dx = (b[1] - a[1]) * 60 * math.cos(math.radians((a[0] + b[0]) / 2))
    dy = (b[0] - a[0]) * 60
    return math.degrees(math.atan2(dx, dy)) % 360, math.hypot(dx, dy)


points = get("DesignatedPoints")
navs = {f["attributes"]["GLOBAL_ID"]: f for f in get("NAVAIDSystem")}
comps = get("NavaidComponents", None, "IDENT IN (%s)" % ",".join("'%s'" % v for v in VORS))

vors = {}
for f in navs.values():
    a = f["attributes"]
    if a["IDENT"] in VORS:
        mine = [c["attributes"] for c in comps if c["attributes"]["NAVSYS_ID"] == a["GLOBAL_ID"]]
        vor = [c for c in mine if c["NAV_TYPE"] == 3][0]
        chan = [c["CHANNEL"] for c in mine if c.get("CHANNEL")]
        vors[a["IDENT"]] = {
            "name": a["NAME_TXT"].title(), "kind": SPOKEN[a["CLASS_TXT"].split("-", 1)[1]],
            "at": pos(f["geometry"]), "freq": "%.1f" % vor["FREQUENCY"], "chan": (chan or [""])[0].rstrip("X"),
            "var": vor["SLAVEVAR"],                 # degrees east the radials are turned from true north
        }

fixes = {}
byId = {}
for f in points:
    a = f["attributes"]
    if "ENROUTE LOW" in (a["STRUCTURE"] or "") and len(a["IDENT"]) == 5 and a["IDENT"] != "RRORY":   # RRORY sits on top of BYP
        fixes[a["IDENT"]] = {"at": pos(f["geometry"]), "rad": []}
        byId[a["GLOBAL_ID"]] = a["IDENT"]

# The published radials that make each fix, checked against its position.
for f in get("RadialBearing"):
    a = f["attributes"]
    fix, nav = byId.get(a["REFPT_ID"]), navs.get(a["SYS_ID"])
    if not fix or not nav or nav["attributes"]["IDENT"] not in vors:
        continue
    vor = nav["attributes"]["IDENT"]
    true, dist = course(vors[vor]["at"], fixes[fix]["at"])
    radial = round(a["COURSE"]) % 360 or 360
    off = (true - vors[vor]["var"] - radial + 180) % 360 - 180
    if abs(off) > 1.5:
        print("Left out %s from %s: published %s, position says %.1f" % (fix, vor, radial, true - vors[vor]["var"]))
        continue
    a, b = vors[vor]["at"], fixes[fix]["at"]
    row = [vor, radial, round(GEOD.inv(a[1], a[0], b[1], b[0])[2] / 1852, 2)]   # exact, so it rounds to the miles the chart prints
    if row not in fixes[fix]["rad"]:
        fixes[fix]["rad"].append(row)
for f in fixes.values():
    f["rad"].sort(key=lambda r: r[2])



# ---------------- the chart pictures ----------------

# The newest edition that's in effect today.
days = {datetime.date(int(y), int(m), int(d)) for m, d, y in re.findall(r"enroute/(\d\d)-(\d\d)-(\d{4})/", fetch(PAGE).decode("utf-8", "replace"))}
edition = max(d for d in days if d <= datetime.date.today())


def unzip(name, ending):
    z = zipfile.ZipFile(io.BytesIO(fetch("https://aeronav.faa.gov/enroute/%s/%s.zip" % (edition.strftime("%m-%d-%Y"), name))))
    return z.read([n for n in z.namelist() if n.endswith(ending)][0])


LAMBERT = Transformer.from_crs("EPSG:4269", "+proj=lcc +lat_1=45 +lat_2=33 +lat_0=39 +lon_0=-95 +datum=NAD83", always_xy=True)


class Sheet:
    """One FAA chart: its PDF, and where any latitude and longitude is on it (from the picture version's world file)."""
    def __init__(self, pdf, tif, left):
        a, b, c, d, e, f = map(float, tif.split())
        self.back = np.linalg.inv(np.array([[a, c, e], [b, d, f], [0, 0, 1]]))
        self.left = left                             # where the picture starts across the PDF page, in points
        self.doc = pymupdf.open(stream=pdf, filetype="pdf")
        self.page = self.doc[0].get_displaylist()

    def at(self, lat, lon):                          # points on the PDF page
        x, y = LAMBERT.transform(lon, lat)
        m = self.back                                # (the pictures are 400 dots an inch)
        return ((m[0, 0] * x + m[0, 1] * y + m[0, 2] + 0.5) * 72 / 400 + self.left).astype(np.float32), ((m[1, 0] * x + m[1, 1] * y + m[1, 2] + 0.5) * 72 / 400).astype(np.float32)

    def draw(self, lat, lon, per):                   # per = dots per point
        x, y = self.at(lat, lon)
        clip = pymupdf.Rect(float(x.min()) - 2, float(y.min()) - 2, float(x.max()) + 2, float(y.max()) + 2) & pymupdf.Rect(0, 0, 4320, 1440)
        if clip.is_empty:
            return np.full(x.shape + (3,), 255, np.uint8)
        pm = self.page.get_pixmap(matrix=pymupdf.Matrix(per, per), clip=clip, alpha=False)
        im = np.frombuffer(pm.samples, np.uint8).reshape(pm.height, pm.width, 3)
        return cv2.remap(im, x * per - pm.x - 0.5, y * per - pm.y - 0.5, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 255, 255))


AREA = Sheet(unzip("darea", "ENR_A02.pdf"), unzip("enr_a02", "ENR_A02_DFW.tfwx"), 2880)
AREA_FRAME = (2880 + 5873 * 72 / 400, 204 * 72 / 400)     # the right and top edge of the area chart's map
AROUND = Sheet(unzip("delus17", "ENR_L17.pdf"), unzip("enr_l17", "ENR_L17.tfwx"), 0)


def chart(zoom, piece, name, near=None, who=PLACES):
    """The chart at one web map zoom level, in pieces of piece x piece map tiles (None = one picture).
    near: only the pieces within this many miles of a fix you can hold at (who: only these fixes)."""
    n = 2 ** zoom

    def tile(lat, lon):
        return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)

    def lats(y):
        return np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * y / n))))

    def corner(x, y):                                # the north-west corner of a map tile
        return [round(float(lats(y)), 6), round(x / n * 360 - 180, 6)]

    (x0, y0), (x1, y1) = tile(BOX[3], BOX[0]), tile(BOX[1], BOX[2])
    rows = []
    stepx, stepy = piece or x1 - x0 + 1, piece or y1 - y0 + 1
    for y in range(y0, y1 + 1, stepy):
        for x in range(x0, x1 + 1, stepx):
            w, h = min(stepx, x1 + 1 - x), min(stepy, y1 + 1 - y)
            nw, se = corner(x, y), corner(x + w, y + h)

            def gap(p):                              # miles from a fix to this piece
                dy = max(0, p[0] - nw[0], se[0] - p[0]) * 60
                return math.hypot(dy, max(0, nw[1] - p[1], p[1] - se[1]) * 60 * math.cos(math.radians(p[0])))
            if near and min(gap((fixes.get(p) or vors.get(p))["at"]) for p in who) > near:
                continue
            # Drawn at twice the size, then shrunk, so lines come out smooth.
            lon, lat = np.meshgrid((x + (np.arange(w * 512) + 0.5) / 512) / n * 360 - 180, lats(y + (np.arange(h * 512) + 0.5) / 512))
            per = 512 / (40075016.7 / n * math.cos(math.radians(33.2)) / 32.4 * 72 / 400)
            ax, ay = AREA.at(lat, lon)
            inside = (ax < AREA_FRAME[0]) & (ay > AREA_FRAME[1])
            im = AREA.draw(lat, lon, per) if inside.any() else None
            if not inside.all():
                around = AROUND.draw(lat, lon, per * 46.3 / 32.4)
                im = around if im is None else np.where(inside[..., None], im, around)
            im = cv2.resize(im, (w * 256, h * 256), interpolation=cv2.INTER_AREA)
            file = "chart/%s%s.webp" % (name, "" if not piece else "-%d-%d" % ((y - y0) // stepy, (x - x0) // stepx))
            Image.fromarray(im).save(os.path.join(ROOT, file), quality=80, method=6)
            rows.append({"file": file, "nw": nw, "se": se})
    return rows


os.makedirs(os.path.join(ROOT, "chart"), exist_ok=True)
for old in glob.glob(os.path.join(ROOT, "chart", "*.webp")):
    os.remove(old)
picture = {"edition": "%d %s" % (edition.day, edition.strftime("%b %Y")), "whole": chart(11, None, "whole")[0],
           "close": chart(12, 5, "close"), "sharp": chart(14, 5, "sharp", 4), "ultra": chart(15, 5, "ultra", 3, ULTRA)}

airports = {}
for f in get("US_Airport"):
    a = f["attributes"]
    if a["IAPEXISTS"] and not a["PRIVATEUSE"] and a["OPERSTATUS"] == "OPERATIONAL":
        airports[a["IDENT"]] = {"name": a["NAME"], "at": pos(f["geometry"]), "elev": round(a["ELEVATION"])}

data = {"vors": vors, "fixes": dict(sorted(fixes.items())), "airports": airports, "chart": picture}
out = os.path.join(ROOT, "holding-data.js")
with open(out, "w", encoding="utf-8", newline="\n") as fh:
    fh.write("/* Made by tools/make_holding_chart.py from the FAA's public data. Don't edit by hand.\n"
             "   For practice only, not for navigation. */\nwindow.HOLDING_CHART = {\n")
    for n, key in enumerate(data):
        v = data[key]
        fh.write('"%s": %s\n' % (key, "[" if isinstance(v, list) else "{"))
        rows = [json.dumps(r) for r in v] if isinstance(v, list) else ['"%s": %s' % (k, json.dumps(r)) for k, r in v.items()]
        fh.write("  " + ",\n  ".join(rows) + "\n" + ("]" if isinstance(v, list) else "}") + (",\n" if n < len(data) - 1 else "\n"))
    fh.write("};\n")
print(len(vors), "VORs,", len(fixes), "fixes,", len(airports), "airports,", 1 + sum(len(picture[k]) for k in ("close", "sharp", "ultra")), "chart pictures")
