"""Rebuild the "chars" array inside index.html's DATA block from characters.csv.

characters.csv is the record; the page carries a copy inlined so it loads with no fetch.
Editing one and not the other is how they drift, so edit the CSV and run:  python dev/chars.py

Idempotent: run it on an unchanged CSV and index.html does not move a byte.
"""
import csv, json, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
page, src = root / "index.html", root / "characters.csv"

COLS = [("key", "k", str), ("name", "n", str), ("alias", "a", str), ("height_in", "h", float),
        ("series", "sv", str), ("issue", "is", str), ("primary", "p", bool),
        ("confidence", "c", str), ("above_crown", "x", str), ("hair_offset_mm", "o", float),
        ("topper_mm", "tp", float), ("heel_mm", "hl", float), ("notes", "t", str)]
ORDER = ["k", "n", "a", "h", "sv", "is", "p", "c", "x", "o", "tp", "hl", "t"]

rows = list(csv.DictReader(src.open(encoding="utf-8")))
chars = []
for r in rows:
    o = {}
    for col, key, cast in COLS:
        v = (r[col] or "").strip()
        o[key] = (v == "1") if cast is bool else (float(v) if cast is float and v else (0.0 if cast is float else v))
    chars.append({k: o[k] for k in ORDER})

h = page.read_text(encoding="utf-8")
i = h.index("<script>const DATA=") + len("<script>const DATA=")
lead = len(h[i:]) - len(h[i:].lstrip())
data, end = json.JSONDecoder().raw_decode(h[i:].lstrip())
data["chars"] = chars
out = json.dumps(data, indent=0)
page.write_text(h[:i] + h[i:i + lead] + out + h[i + lead + end:], encoding="utf-8")
print(f"{len(chars)} characters -> index.html ({len(page.read_text(encoding='utf-8').encode())} bytes)")
