"""Checks that every local file the pages, CSS and scripts use is listed in sw.js (so the tool works offline).
Run from this folder:  python check-sw.py"""
import re, pathlib, sys
root = pathlib.Path(__file__).parent
sw = (root / "sw.js").read_text(encoding="utf-8")
listed = set(re.findall(r'"([^"]+)"', sw.split("const FILES = [")[1].split("];")[0]))
used = set()
LOCAL = r"(?!https?:|//|#|%23|mailto:|data:|tel:|javascript:)"
for page in root.glob("*.html"):
    if page.name.endswith(".tmp.html"):
        continue
    html = page.read_text(encoding="utf-8")
    for m in re.findall(r'(?:src|href)="(' + LOCAL + r'[^"#?]*)', html):
        if m and m != "./":
            used.add(m)
for css in list(root.glob("*.css")) + list((root / "css").glob("*.css")) + list(root.glob("*.html")):
    base = css.parent.relative_to(root)
    for m in re.findall(r'url\("?(' + LOCAL + r'[^")]+)"?\)', css.read_text(encoding="utf-8")):
        used.add(str((base / m)).replace("\\", "/").replace("css/../", "") if str(base) != "." else m)
# images and data files named inside scripts
for js in list(root.glob("*.js")) + list((root / "js").glob("*.js")):
    if js.name == "sw.js" or "vendor" in js.parts:
        continue
    for m in re.findall(r'["\'](img/[A-Za-z0-9_./-]+\.(?:jpg|jpeg|png|webp|svg|gif))', js.read_text(encoding="utf-8", errors="ignore")):
        used.add(m)
used = {u for u in used if not u.endswith(".tmp.html") and not re.search(r"[' +]", u)}
missing = sorted(u for u in used if u not in listed)
gone = sorted(f for f in listed if f != "./" and not (root / f).exists())
print("files used by the pages:", len(used), "| listed in sw.js:", len(listed))
if missing: print("NOT in sw.js (won't work offline):", missing)
if gone: print("listed in sw.js but missing on disk:", gone)
sys.exit(1 if missing or gone else 0)
