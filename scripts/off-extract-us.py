"""
Stage A of the alternatives catalog build.

Streams the Open Food Facts CSV export (gzip, never fully decompressed) and
writes a compact JSONL of US products that have the data Gutsy needs to score:
name, brand, image, ingredients, and per-100g macros.

Usage: python3 scripts/off-extract-us.py <products.csv.gz> <out.jsonl>
"""
import csv, gzip, json, sys

csv.field_size_limit(10**9)
src, out_path = sys.argv[1], sys.argv[2]

def num(v):
    try:
        f = float(v)
        return f if f == f and f >= 0 else None  # drop NaN / negatives
    except (TypeError, ValueError):
        return None

kept = seen = 0
with gzip.open(src, "rt", encoding="utf-8", errors="replace", newline="") as fh, open(out_path, "w") as out:
    reader = csv.DictReader(fh, delimiter="\t")
    for row in reader:
        seen += 1
        if "United States" not in (row.get("countries_en") or ""):
            continue
        name = (row.get("product_name") or "").strip()
        # Column is "brands_en" in current exports ("brands" in older ones).
        brand = (row.get("brands_en") or row.get("brands") or row.get("brand_owner") or "").split(",")[0].strip()
        ingredients = (row.get("ingredients_text") or "").strip()
        image = (row.get("image_front_url") or row.get("image_url") or "").strip()
        code = (row.get("code") or "").strip()
        if not (name and brand and ingredients and image and code.isdigit()):
            continue
        n = {
            "calories": num(row.get("energy-kcal_100g")),
            "protein_g": num(row.get("proteins_100g")),
            "carbs_g": num(row.get("carbohydrates_100g")),
            "fat_g": num(row.get("fat_100g")),
            "fiber_g": num(row.get("fiber_100g")),
            "sugar_g": num(row.get("sugars_100g")),
            "saturated_fat_g": num(row.get("saturated-fat_100g")),
        }
        sodium = num(row.get("sodium_100g"))
        n["sodium_mg"] = round(sodium * 1000, 1) if sodium is not None else None
        if sum(1 for k in ("calories", "protein_g", "carbs_g", "fat_g") if n[k] is not None) < 3:
            continue
        if n["calories"] is not None and n["calories"] > 950:  # impossible per 100g → bad data
            continue
        out.write(json.dumps({
            "barcode": code, "name": name, "brand": brand, "imageUrl": image,
            "ingredients": ingredients, "categories": row.get("categories_en") or "",
            "nutrition": {k: v for k, v in n.items() if v is not None},
            "scans": int(num(row.get("unique_scans_n")) or 0),
        }) + "\n")
        kept += 1
        if seen % 500000 == 0:
            print(f"  scanned {seen:,} rows, kept {kept:,}", flush=True)
print(f"done: scanned {seen:,} rows, kept {kept:,} US products")
