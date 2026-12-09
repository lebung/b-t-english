# Hậu xử lý ảnh chụp: cắt ảnh cao thành từng trang vừa mắt, lập mục lục index.md và tấm tổng hợp (contact sheet).
# Dùng: python postprocess.py <thư mục audit>/<desktop|phone> <tile_height_px>
import json
import os
import sys

from PIL import Image, ImageDraw, ImageFont

root = sys.argv[1]
tile_h = int(sys.argv[2])
overlap = 60 if tile_h <= 1100 else 120
man = json.load(open(os.path.join(root, "manifest.json"), encoding="utf-8"))
shots = man["shots"]

# 1) Cắt ảnh cao
for s in shots:
    f = s.get("file")
    if not f or "tall" not in s["size"]:
        continue
    p = os.path.join(root, f)
    if not os.path.exists(p):
        continue
    im = Image.open(p)
    w, h = im.size
    tiles = []
    y = 0
    i = 1
    while y < h:
        y2 = min(h, y + tile_h)
        name = f.replace(".png", f"_p{i}.png")
        im.crop((0, y, w, y2)).save(os.path.join(root, name))
        tiles.append(name)
        if y2 >= h:
            break
        y = y2 - overlap
        i += 1
    s["tiles"] = tiles
    s["fullHeightPx"] = h

json.dump(man, open(os.path.join(root, "manifest.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

# 2) Mục lục theo màn hình
by = {}
for s in shots:
    key = (s["mode"], s["name"])
    by.setdefault(key, {"route": s.get("route"), "items": []})["items"].append(s)

lines = ["# Mục lục ảnh chụp", "", "Tên file: `<chế độ>__<màn>__<giao diện>-<cỡ>.png`. Ảnh `-tall` là toàn trang, đã cắt thành các phần `_p1`, `_p2`… (xem các phần, đừng mở ảnh tall gốc vì chữ quá nhỏ).", ""]
cur = None
for (mode, name), v in by.items():
    if mode != cur:
        lines += ["", f"## {mode}", ""]
        cur = mode
    lines.append(f"### {mode} / {name}  — route `{v['route']}`")
    for s in v["items"]:
        if not s.get("file"):
            lines.append(f"- {s['theme']}-{s['size']}: KHÔNG CHỤP ĐƯỢC ({s.get('note', '')[:120]})")
            continue
        if s.get("tiles"):
            lines.append(f"- {s['theme']}-{s['size']} (cao {s['fullHeightPx']}px): " + ", ".join(f"`{t}`" for t in s["tiles"]))
        else:
            lines.append(f"- {s['theme']}-{s['size']}: `{s['file']}`")
        st = s.get("stats")
        if st:
            fs = sorted(st.get("fontSizes", {}).items(), key=lambda kv: -kv[1])[:8]
            extra = []
            if st.get("hash") and v["route"] and not st["hash"].endswith(v["route"]):
                extra.append(f"URL thực tế {st['hash']}")
            if st.get("overflowX", 0) > 1:
                extra.append(f"TRÀN NGANG {st['overflowX']}px")
            extra.append(f"cuộn {st.get('scrollH')}/{st.get('clientH')}px")
            extra.append("cỡ chữ/độ đậm: " + ", ".join(f"{k}×{n}" for k, n in fs))
            if st.get("smallControls"):
                extra.append("nút nhỏ <28px: " + "; ".join(st["smallControls"][:8]))
            if st.get("under44"):
                extra.append(f"vùng chạm <44px: {st['under44']} cái, vd " + "; ".join(st.get("under44Examples", [])[:8]))
            if st.get("headings"):
                extra.append("tiêu đề: " + " | ".join(st["headings"][:10]))
            lines.append("  - " + " · ".join(extra))
    lines.append("")
open(os.path.join(root, "index.md"), "w", encoding="utf-8").write("\n".join(lines))

# 3) Tấm tổng hợp: chỉ ảnh phần đầu trang, giao diện tối, cỡ chuẩn
main_size = "1280" if "desktop" in root.replace("\\", "/").split("/")[-1] else "390"
sel = [s for s in shots if s.get("file") and s["theme"] == "dark" and s["size"] == main_size]
if sel:
    first = Image.open(os.path.join(root, sel[0]["file"]))
    cols = 4 if main_size == "1280" else 7
    tw = 480 if main_size == "1280" else 270
    th = int(tw * first.size[1] / first.size[0])
    label_h = 22
    per_sheet = cols * (4 if main_size == "1280" else 2)
    try:
        font = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 14)
    except Exception:
        font = ImageFont.load_default()
    for n in range(0, len(sel), per_sheet):
        chunk = sel[n : n + per_sheet]
        rows = (len(chunk) + cols - 1) // cols
        sheet = Image.new("RGB", (cols * (tw + 8) + 8, rows * (th + label_h + 8) + 8), (16, 16, 16))
        d = ImageDraw.Draw(sheet)
        for i, s in enumerate(chunk):
            im = Image.open(os.path.join(root, s["file"])).convert("RGB")
            im = im.crop((0, 0, im.size[0], min(im.size[1], int(im.size[0] * first.size[1] / first.size[0])))).resize((tw, th), Image.LANCZOS)
            x = 8 + (i % cols) * (tw + 8)
            y = 8 + (i // cols) * (th + label_h + 8)
            d.text((x, y), f"{s['mode']}/{s['name']}", fill=(235, 235, 235), font=font)
            sheet.paste(im, (x, y + label_h))
        sheet.save(os.path.join(root, f"_sheet_{n // per_sheet + 1}.png"))
print("ok", len(shots), "shots,", sum(1 for s in shots if s.get("tiles")), "tall pages sliced,", sum(1 for s in shots if not s.get("file")), "failed")
