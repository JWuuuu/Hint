"""Build Hint's twelve zodiac stick figures from real star positions.

Source: the constellation stick figures and star magnitudes in d3-celestial
(https://github.com/ofrohn/d3-celestial, BSD-3-Clause, (c) 2015 Olaf Frohn).
Get the data with `npm pack d3-celestial@0.7.35 && tar xzf d3-celestial-0.7.35.tgz`
and run `python3 build.py path/to/package/data`. Prints the two TypeScript tables
(ZODIAC_FIGURES and SIMPLE_FIGURES in src/modules/me/components/Constellation.tsx).

Each figure is projected around its own centre (gnomonic), north up and east
to the left, then turned to stand the way Jack's reference charts show it
(docs/zodiac-figures/reference-*.png, Dec 10, 2026): the turn per sign is the
one that best overlays reference-1, found by a chamfer fit. Turning keeps the
real shape; a figure is never mirrored. It is fitted into a 200 x 120 box with
14 units of margin. A star's radius stands in for its brightness.
"""
import json, math, sys

data = sys.argv[1] if len(sys.argv) > 1 else "package/data"
lines = json.load(open(f"{data}/constellations.lines.json"))
catalog = [(f["geometry"]["coordinates"], f["properties"]["mag"]) for f in json.load(open(f"{data}/stars.6.json"))["features"]]
ORDER = [("Ari", "aries"), ("Tau", "taurus"), ("Gem", "gemini"), ("Cnc", "cancer"), ("Leo", "leo"), ("Vir", "virgo"),
         ("Lib", "libra"), ("Sco", "scorpio"), ("Sgr", "sagittarius"), ("Cap", "capricorn"), ("Aqr", "aquarius"), ("Psc", "pisces")]
# Degrees, clockwise on screen, from north-up to the reference charts' stance.
TURN = {"aries": 354, "taurus": 0, "gemini": 336, "cancer": 4, "leo": 326, "virgo": 326, "libra": 316,
        "scorpio": 356, "sagittarius": 278, "capricorn": 346, "aquarius": 252, "pisces": 246}
W, H, PAD = 200, 120, 14

def magnitude(lon, lat):
    return min(catalog, key=lambda s: (s[0][0] - lon) ** 2 + (s[0][1] - lat) ** 2)[1]

# Simpler figures for signs too crowded to read when drawn small. Sagittarius: the Teapot, its eight brightest
# stars (Alnasl, Kaus Media, Kaus Australis, Kaus Borealis, Phi, Nunki, Tau, Ascella; lon = RA in degrees, -180..180).
SIMPLE = {
    "sagittarius": {
        "stars": [(-88.548, -30.4241), (-84.7515, -29.8281), (-83.957, -34.3846), (-83.0073, -25.4217),
                  (-78.5859, -26.9908), (-76.1836, -26.2967), (-73.265, -27.6704), (-74.347, -29.8801)],
        "lines": [(0, 1), (1, 2), (2, 0), (1, 3), (3, 4), (4, 1), (4, 5), (5, 6), (6, 7), (7, 4), (7, 2)],
    },
}

def figure(cid, name, simple=False):
    stars, segs, index = [], [], {}
    if simple:
        stars, segs = list(SIMPLE[name]["stars"]), list(SIMPLE[name]["lines"])
    for polyline in ([] if simple else next(f for f in lines["features"] if f["id"] == cid)["geometry"]["coordinates"]):
        previous = None
        for lon, lat in polyline:
            key = (round(lon, 3), round(lat, 3))
            if key not in index:
                index[key] = len(stars); stars.append((lon, lat))
            if previous is not None and (previous, index[key]) not in segs and (index[key], previous) not in segs:
                segs.append((previous, index[key]))
            previous = index[key]
    lons = [math.radians(s[0]) for s in stars]; lats = [math.radians(s[1]) for s in stars]
    a0 = math.atan2(sum(map(math.sin, lons)), sum(map(math.cos, lons))); d0 = sum(lats) / len(lats)
    def project(lon, lat):
        a, d = math.radians(lon), math.radians(lat)
        c = math.sin(d0) * math.sin(d) + math.cos(d0) * math.cos(d) * math.cos(a - a0)
        x = math.cos(d) * math.sin(a - a0) / c
        y = (math.cos(d0) * math.sin(d) - math.sin(d0) * math.cos(d) * math.cos(a - a0)) / c
        return -x, -y  # east to the left, north up (screen y grows downward)
    turn = math.radians(TURN[name])
    flat = [(x * math.cos(turn) - y * math.sin(turn), x * math.sin(turn) + y * math.cos(turn)) for x, y in (project(*s) for s in stars)]
    xs, ys = [p[0] for p in flat], [p[1] for p in flat]
    scale = min((W - 2 * PAD) / (max(xs) - min(xs)), (H - 2 * PAD) / (max(ys) - min(ys)))
    mx, my = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    out = []
    for (x, y), (lon, lat) in zip(flat, stars):
        r = max(1.2, min(3.4, 3.6 - .6 * magnitude(lon, lat)))
        out.append((round(W / 2 + (x - mx) * scale), round(H / 2 + (y - my) * scale), round(r, 1)))
    return out, segs

def table(simple):
    rows = []
    for cid, name in ORDER:
        if simple and name not in SIMPLE: continue
        stars, segs = figure(cid, name, simple)
        s = ", ".join(f"[{x}, {y}, {r}]" for x, y, r in stars)
        l = ", ".join(f"[{a}, {b}]" for a, b in segs)
        rows.append(f"  {name}: {{\n    stars: [{s}],\n    lines: [{l}],\n  }},")
    return "\n".join(rows)

print("// ZODIAC_FIGURES"); print(table(False))
print("// SIMPLE_FIGURES"); print(table(True))
