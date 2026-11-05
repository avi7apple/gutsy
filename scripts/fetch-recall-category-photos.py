"""Fetch candidate "representative" photos for recall categories from Wikimedia Commons.

Used when a recall has no real product photo anywhere; the app labels them
"Representative photo" and credits the author. Only CC0 / public domain /
CC BY / CC BY-SA files are considered.

  python3 scripts/fetch-recall-category-photos.py candidates <dir> [category ...]
      -> <dir>/<category>/<n>.jpg + <dir>/<category>/meta.json   (review by eye)
  python3 scripts/fetch-recall-category-photos.py pick <dir> <out_dir> <category>=<n> ...
      -> <out_dir>/<category>.jpg + <out_dir>/credits.json
"""
import io, json, os, re, shutil, subprocess, sys, time, urllib.parse

CATEGORIES = {
    "cheese": "cheese wheel", "pizza": "pepperoni pizza", "cookies": "chocolate chip cookies",
    "sprouts": "alfalfa sprouts food", "gummies": "gummy candies", "candy": "hard candies", "popcorn": "popcorn",
    "dressing": "salad dressing", "milk": "strawberry milk", "supplement": "dietary supplement capsules",
    "powder": "protein powder", "ginseng": "ginseng roots", "sugar": "brown sugar", "ice-cream-bar": "ice cream bar",
    "ice-cream": "ice cream cone", "bread": "sliced bread loaf", "donuts": "doughnuts", "drink": "soft drink bottles",
    "seafood": "shrimp food", "fish": "tuna steak", "meat": "raw meat", "chicken": "chicken salad",
    "eggs": "chicken eggs", "nuts": "mixed nuts", "berries": "mixed berries", "mango": "mangoes",
    "vegetables": "fresh vegetables market", "peppers": "jalapeno peppers", "salsa": "salsa food", "spice": "spices",
    "pasta": "fettuccine alfredo", "oil": "olive oil bottle", "chocolate": "chocolate bar", "caviar": "caviar",
    "snack": "potato chips", "grocery": "groceries",
}
OK_LICENSES = ("cc0", "public domain", "pd", "cc by 2", "cc by 3", "cc by 4", "cc by-sa")
UA = {"User-Agent": "Gutsy-dev/1.0 (recall category photos; a.sherchankv19@gmail.com)"}
API = "https://commons.wikimedia.org/w/api.php"

def get(url):
    # curl, not urllib: some Python installs lack the CA bundle.
    for i in range(4):
        r = subprocess.run(["curl", "-sSfL", "-m", "40", "-A", UA["User-Agent"], url], capture_output=True)
        if r.returncode == 0 and r.stdout:
            return r.stdout
        time.sleep(5 * (i + 1))
    raise RuntimeError(url)

def strip(html):
    return re.sub(r"<[^>]+>", "", html or "").strip()

def candidates(out, keys):
    from PIL import Image
    for key in keys:
        q = CATEGORIES[key]
        params = {"action": "query", "format": "json", "generator": "search", "gsrnamespace": 6,
                  "gsrsearch": f"{q} filetype:bitmap", "gsrlimit": 25, "prop": "imageinfo",
                  "iiprop": "url|size|extmetadata", "iiurlwidth": 640}
        pages = json.loads(get(API + "?" + urllib.parse.urlencode(params))).get("query", {}).get("pages", {})
        ranked = sorted(pages.values(), key=lambda p: p.get("index", 99))
        d = os.path.join(out, key); os.makedirs(d, exist_ok=True); meta = []
        for p in ranked:
            ii = p["imageinfo"][0]; m = ii.get("extmetadata", {})
            lic = strip(m.get("LicenseShortName", {}).get("value", ""))
            w, h = ii.get("width", 0), ii.get("height", 0)
            if not lic.lower().startswith(OK_LICENSES) or w < 500 or h < 380 or not (0.6 < w / h < 1.9):
                continue
            try:
                img = Image.open(io.BytesIO(get(ii["thumburl"]))).convert("RGB")
            except Exception:
                continue
            img.thumbnail((640, 640))
            n = len(meta); img.save(os.path.join(d, f"{n}.jpg"), quality=80)
            meta.append({"title": p["title"], "license": lic, "artist": strip(m.get("Artist", {}).get("value", ""))[:80],
                         "source": ii.get("descriptionurl")})
            if len(meta) >= 5:
                break
        json.dump(meta, open(os.path.join(d, "meta.json"), "w"), indent=2)
        print(key, len(meta), flush=True)
        time.sleep(1)

def pick(src, out, picks):
    os.makedirs(out, exist_ok=True)
    cpath = os.path.join(out, "credits.json")
    credits = json.load(open(cpath)) if os.path.exists(cpath) else {}
    for spec in picks:
        key, n = spec.split("="); n = int(n)
        meta = json.load(open(os.path.join(src, key, "meta.json")))[n]
        shutil.copy(os.path.join(src, key, f"{n}.jpg"), os.path.join(out, f"{key}.jpg"))
        credits[key] = meta
    json.dump(dict(sorted(credits.items())), open(cpath, "w"), indent=2)

if __name__ == "__main__":
    mode = sys.argv[1]
    if mode == "candidates":
        candidates(sys.argv[2], sys.argv[3:] or list(CATEGORIES))
    else:
        pick(sys.argv[2], sys.argv[3], sys.argv[4:])
