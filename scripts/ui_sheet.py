# Hậu xử lý một lần chụp (PLAN việc 0.3): cắt ảnh -tall thành _p1.._pN, lập index.md có số đo layoutProbe
# và tấm tổng hợp _sheet_N.png. Chế độ --compare so hai lần chụp: màn đổi (bỏ vùng che), xếp theo chênh probe.
# Dùng: python -I -X utf8 scripts/ui_sheet.py <thư mục> [--tile-height N]
#       python -I -X utf8 scripts/ui_sheet.py --compare <trước> <sau> [--out <thư mục>] [--threshold 0.001]
import argparse
import glob
import json
import os
import re
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFont

Image.MAX_IMAGE_PIXELS = None  # ảnh cả trang có thể rất cao
TILE_RE = re.compile(r"_p\d+\.png$")


# ---------- manifest ----------
def load_manifest(d):
    p = os.path.join(d, "manifest.json")
    if not os.path.exists(p):
        sys.exit(f"Không thấy {p}")
    with open(p, encoding="utf-8") as f:
        man = json.load(f)
    plat = man.get("platform") or ("phone" if "phone" in os.path.basename(os.path.normpath(d)) else "desktop")
    man["platform"] = plat
    for s in man.get("shots", []):
        # chấp nhận manifest cũ của đợt rà soát (name, size '1280')
        s.setdefault("screen", s.get("name"))
        s.setdefault("state", None)
        f = s.get("file") or ""
        s["tall"] = bool(s.get("tall")) or "-tall" in f or "tall" in str(s.get("size", ""))
    return man


def size_wh(s):
    m = re.match(r"(\d+)x(\d+)", str(s.get("size", "")))
    return (int(m.group(1)), int(m.group(2))) if m else (None, None)


def font(n):
    for f in ("C:/Windows/Fonts/segoeui.ttf", "/System/Library/Fonts/SFNS.ttf", "DejaVuSans.ttf"):
        try:
            return ImageFont.truetype(f, n)
        except Exception:
            continue
    return ImageFont.load_default()


def dsf_of(man):
    for k in ("deviceScaleFactor", "dpr"):
        if man.get(k):
            return float(man[k])
    vp = man.get("viewport") or {}
    if isinstance(vp, dict) and vp.get("deviceScaleFactor"):
        return float(vp["deviceScaleFactor"])
    return 2.0 if man["platform"] == "phone" else 1.0


def default_tile(man):
    # máy tính 1000px; điện thoại một màn 844 CSS px × tỉ lệ điểm ảnh (mặc định 2 → 1688)
    return int(round((844 if man["platform"] == "phone" else 1000) * dsf_of(man)))


# ---------- cắt ảnh dài ----------
def slice_tall(d, man, tile_h):
    overlap = 60 if tile_h <= 1100 else 120
    tiles = {}
    for s in man.get("shots", []):
        f = s.get("file")
        if not f or not s["tall"] or TILE_RE.search(f):
            continue
        p = os.path.join(d, f)
        if not os.path.exists(p):
            continue
        for old in glob.glob(glob.escape(p[:-4]) + "_p*.png"):
            if TILE_RE.search(old):
                os.remove(old)
        with Image.open(p) as im:
            w, h = im.size
            out = []
            y, i = 0, 1
            while y < h:
                y2 = min(h, y + tile_h)
                name = f[:-4] + f"_p{i}.png"
                im.crop((0, y, w, y2)).save(os.path.join(d, name))
                out.append(name)
                if y2 >= h:
                    break
                y = y2 - overlap
                i += 1
        tiles[f] = (out, h)
    return tiles


# ---------- index.md ----------
def probe_line(pr):
    if not pr:
        return "chưa có probe"
    parts = []
    fp = pr.get("firstPrimary")
    parts.append(f"nút chính {pr.get('primaryButtons', '?')}" + (f" (đầu y={round(fp['y'])})" if fp else ""))
    fc = pr.get("firstCard")
    if fc:
        parts.append(f"thẻ đầu y={round(fc['y'])}")
    if pr.get("sidebarOverflow"):
        parts.append("THANH BÊN TRÀN")
    if pr.get("chromeRatio") is not None:
        parts.append(f"khung app {pr['chromeRatio']:.2f}")
    for k, label in (("nestedScrollers", "cuộn lồng"), ("wrappedButtons", "nút gãy dòng"), ("statTileHeightDelta", "lệch StatTile")):
        if pr.get(k):
            parts.append(f"{label} {pr[k]}")
    if pr.get("tabRows"):
        parts.append("hàng tab " + "/".join(str(x) for x in pr["tabRows"]))
    if pr.get("titleLeftOffset") not in (None, 0):
        parts.append(f"lệch tiêu đề {pr['titleLeftOffset']}px")
    st = (pr.get("smallText") or {}).get("count", 0)
    tg = (pr.get("smallTargets") or {}).get("count", 0)
    if st:
        parts.append(f"chữ <12px {st}")
    if tg:
        parts.append(f"vùng chạm <44px {tg}")
    if pr.get("hOverflow"):
        parts.append("TRÀN NGANG")
    fs = pr.get("fontSizes") or {}
    if fs:
        top = sorted(fs.items(), key=lambda kv: -kv[1])[:6]
        parts.append("cỡ chữ " + ", ".join(f"{k}×{v}" for k, v in top))
    return " · ".join(parts)


def write_index(d, man, tiles):
    app = man.get("app") or {}
    br = man.get("browser") or {}
    lines = [
        f"# Mục lục ảnh chụp – {man['platform']}",
        "",
        f"- App: {app.get('version', '?')} · sha `{app.get('sha', '?')}` · build {app.get('builtAt', '?')}",
        f"- Trình duyệt: {br.get('name', '?')} {br.get('version', '?')}",
        f"- Bộ cỡ: {', '.join(str(v) for v in man.get('viewportSet', [])) or '?'}",
        "",
        "Tên file `<chế độ>__<màn>[__<trạng thái>]__<giao diện>-<W>x<H>[-tall].png`. Ảnh `-tall` đã cắt thành"
        " `_p1`, `_p2`…: xem các phần, đừng mở ảnh tall gốc.",
    ]
    groups = {}
    for s in man.get("shots", []):
        groups.setdefault((s.get("mode"), s.get("screen"), s.get("state")), []).append(s)
    cur = None
    for (mode, screen, state), items in groups.items():
        if mode != cur:
            lines += ["", f"## {mode}", ""]
            cur = mode
        title = f"### {mode} / {screen}" + (f" __{state}" if state else "")
        if items[0].get("route"):
            title += f" — `{items[0]['route']}`"
        lines.append(title)
        for s in items:
            f = s.get("file")
            label = (f"{s['lang']}-" if s.get("lang") and s.get("lang") != "vi" else "") + f"{s.get('theme')}-{s.get('size')}" + ("-tall" if s["tall"] and "tall" not in str(s.get("size")) else "")
            if not f:
                lines.append(f"- {label}: KHÔNG CHỤP ĐƯỢC ({str(s.get('note', ''))[:120]})")
                continue
            if f in tiles:
                t, h = tiles[f]
                lines.append(f"- {label} (cao {h}px): " + ", ".join(f"`{x}`" for x in t))
            else:
                lines.append(f"- {label}: `{f}`")
            extra = probe_line(s.get("probe"))
            ce = s.get("consoleErrors") or []
            if ce:
                extra += f" · lỗi console {len(ce)}: {str(ce[0])[:100]}"
            lines.append("  - " + extra)
        lines.append("")
    sk = man.get("skipped") or []
    if sk:
        lines += ["## Bỏ qua", ""] + [f"- {x.get('screen')}: {x.get('reason')}" for x in sk] + [""]
    with open(os.path.join(d, "index.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines))


# ---------- tấm tổng hợp ----------
def contact_sheets(d, man):
    for old in glob.glob(os.path.join(glob.escape(d), "_sheet_*.png")):
        os.remove(old)
    phone = man["platform"] == "phone"
    main = (390, 844) if phone else (1280, 800)
    shots = [s for s in man.get("shots", []) if s.get("file") and not s["tall"] and os.path.exists(os.path.join(d, s["file"]))]
    sel = [s for s in shots if s.get("theme") == "dark" and size_wh(s) == main and s.get("lang", "vi") == "vi"]
    if not sel:
        sel = [s for s in shots if s.get("theme") == "dark"] or shots
    if not sel:
        return 0
    cols, rows_per, tw = (7, 2, 270) if phone else (4, 4, 480)
    th = int(tw * main[1] / main[0])
    label_h = 22
    per = cols * rows_per
    fnt = font(14)
    n_sheets = 0
    for n in range(0, len(sel), per):
        chunk = sel[n : n + per]
        rows = (len(chunk) + cols - 1) // cols
        sheet = Image.new("RGB", (min(cols, len(chunk)) * (tw + 8) + 8, rows * (th + label_h + 8) + 8), (16, 16, 16))
        dr = ImageDraw.Draw(sheet)
        for i, s in enumerate(chunk):
            with Image.open(os.path.join(d, s["file"])) as im0:
                im = im0.convert("RGB")
            ch = min(im.size[1], int(im.size[0] * main[1] / main[0]))
            im = im.crop((0, 0, im.size[0], ch)).resize((tw, int(tw * ch / im.size[0])), Image.LANCZOS)
            x = 8 + (i % cols) * (tw + 8)
            y = 8 + (i // cols) * (th + label_h + 8)
            lab = f"{s.get('mode')}/{s.get('screen')}" + (f" __{s['state']}" if s.get("state") else "")
            dr.text((x, y), lab, fill=(235, 235, 235), font=fnt)
            sheet.paste(im, (x, y + label_h))
        n_sheets += 1
        sheet.save(os.path.join(d, f"_sheet_{n_sheets}.png"))
    return n_sheets


def run_sheet(d, tile_h):
    man = load_manifest(d)
    tile_h = tile_h or default_tile(man)
    tiles = slice_tall(d, man, tile_h)
    write_index(d, man, tiles)
    n = contact_sheets(d, man)
    shots = man.get("shots", [])
    print(f"ok {len(shots)} ảnh, {len(tiles)} ảnh dài đã cắt (mỗi phần {tile_h}px), {n} tấm tổng hợp,"
          f" {len(man.get('skipped') or [])} màn bỏ qua")


# ---------- so sánh ----------
PROBE_KEYS = ("primaryButtons", "nestedScrollers", "wrappedButtons", "statTileHeightDelta", "titleLeftOffset")


def probe_delta(a, b):
    """Chênh layoutProbe giữa hai ảnh, trả (điểm, mô tả)."""
    if not a or not b:
        return 0.0, "thiếu probe"
    score, why = 0.0, []

    def num(v):
        return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else None

    for k in PROBE_KEYS:
        x, y = num(a.get(k)), num(b.get(k))
        if x is not None and y is not None and x != y:
            w = 50 if k == "primaryButtons" else 1
            score += abs(x - y) * w
            why.append(f"{k} {a.get(k)}→{b.get(k)}")
    for k in ("firstPrimary", "firstCard"):
        x, y = a.get(k), b.get(k)
        if bool(x) != bool(y):
            score += 200
            why.append(f"{k} {'có' if x else 'không'}→{'có' if y else 'không'}")
        elif x and y:
            dy = abs(x.get("y", 0) - y.get("y", 0)) + abs(x.get("x", 0) - y.get("x", 0))
            if dy >= 1:
                score += dy
                why.append(f"{k}.y {round(x.get('y', 0))}→{round(y.get('y', 0))}")
    for k in ("sidebarOverflow", "hOverflow"):
        if bool(a.get(k)) != bool(b.get(k)):
            score += 100
            why.append(f"{k} {a.get(k)}→{b.get(k)}")
    if (a.get("tabRows") or []) != (b.get("tabRows") or []):
        score += 50
        why.append(f"tabRows {a.get('tabRows')}→{b.get('tabRows')}")
    for k in ("smallText", "smallTargets"):
        x, y = (a.get(k) or {}).get("count"), (b.get(k) or {}).get("count")
        if x is not None and y is not None and x != y:
            score += abs(x - y)
            why.append(f"{k} {x}→{y}")
    x, y = num(a.get("chromeRatio")), num(b.get("chromeRatio"))
    if x is not None and y is not None and abs(x - y) > 0.01:
        score += abs(x - y) * 100
        why.append(f"chromeRatio {x:.2f}→{y:.2f}")
    return score, ", ".join(why)


def masked(im, masks, scale):
    if not masks:
        return im
    im = im.copy()
    dr = ImageDraw.Draw(im)
    for m in masks:
        x, y, w, h = (float(m.get(k, 0)) * scale for k in ("x", "y", "w", "h"))
        dr.rectangle((x, y, x + w, y + h), fill=(255, 0, 255))
    return im


def diff_ratio(pa, pb, sa, sb):
    """Tỉ lệ điểm ảnh khác (kênh lệch > 16), bỏ vùng che của cả hai lần chụp; trả (tỉ lệ, ảnh diff)."""
    with Image.open(pa) as a0, Image.open(pb) as b0:
        a, b = a0.convert("RGB"), b0.convert("RGB")
    w_css = size_wh(sb)[0] or b.size[0]
    scale = b.size[0] / w_css
    masks = list(sa.get("masks") or []) + list(sb.get("masks") or [])
    a, b = masked(a, masks, scale), masked(b, masks, scale)
    if a.size != b.size:
        W, H = max(a.size[0], b.size[0]), max(a.size[1], b.size[1])
        a2 = Image.new("RGB", (W, H), (0, 0, 0))
        b2 = Image.new("RGB", (W, H), (0, 0, 0))
        a2.paste(a, (0, 0))
        b2.paste(b, (0, 0))
        a, b = a2, b2
    d = ImageChops.difference(a, b).convert("L").point(lambda v: 255 if v > 16 else 0)
    hist = d.histogram()
    changed = hist[255]
    return changed / float(d.size[0] * d.size[1]), d, a, b


def side_by_side(a, b, d, out, label):
    col_w = 520
    cap_h = 6000

    def fit(im):
        r = col_w / im.size[0]
        im = im.resize((col_w, max(1, int(im.size[1] * r))), Image.LANCZOS)
        return im.crop((0, 0, col_w, min(im.size[1], cap_h)))

    red = Image.new("RGB", d.size, (255, 40, 40))
    hl = Image.composite(red, b, d)
    hl = Image.blend(b, hl, 0.6)
    ims = [fit(a), fit(b), fit(hl)]
    h = max(i.size[1] for i in ims)
    sheet = Image.new("RGB", (3 * col_w + 32, h + 34), (16, 16, 16))
    dr = ImageDraw.Draw(sheet)
    fnt = font(14)
    for i, (im, t) in enumerate(zip(ims, ("trước", "sau", "khác nhau (đỏ)"))):
        x = 8 + i * (col_w + 8)
        dr.text((x, 6), f"{t} · {label}" if i == 0 else t, fill=(235, 235, 235), font=fnt)
        sheet.paste(im, (x, 28))
    sheet.save(out)


def run_compare(before, after, out, threshold):
    ma, mb = load_manifest(before), load_manifest(after)
    va, vb = (ma.get("browser") or {}).get("version"), (mb.get("browser") or {}).get("version")
    if va != vb:
        sys.exit(f"Từ chối so: phiên bản trình duyệt khác nhau ({va} ≠ {vb}). Chụp lại hai bộ cùng phiên bản.")
    out = out or os.path.join(after, "_compare")
    os.makedirs(out, exist_ok=True)
    for old in glob.glob(os.path.join(glob.escape(out), "*.png")):
        os.remove(old)

    def index(man):
        return {s["file"]: s for s in man.get("shots", []) if s.get("file") and not TILE_RE.search(s["file"])}

    ia, ib = index(ma), index(mb)
    changed, same, missing = [], 0, []
    for f, sb in ib.items():
        sa = ia.get(f)
        pa, pb = os.path.join(before, f), os.path.join(after, f)
        if not sa or not os.path.exists(pa):
            missing.append(("mới", f))
            continue
        if not os.path.exists(pb):
            missing.append(("thiếu ảnh sau", f))
            continue
        r, d, a, b = diff_ratio(pa, pb, sa, sb)
        if r <= threshold:
            same += 1
            continue
        score, why = probe_delta(sa.get("probe"), sb.get("probe"))
        img = f[:-4] + "__compare.png"
        side_by_side(a, b, d, os.path.join(out, img), f)
        changed.append({"file": f, "ratio": r, "score": score, "why": why, "image": img})
    for f in ia:
        if f not in ib:
            missing.append(("đã bỏ", f))
    changed.sort(key=lambda c: (-c["score"], -c["ratio"]))
    app_a, app_b = ma.get("app") or {}, mb.get("app") or {}
    lines = [
        "# So sánh ảnh chụp",
        "",
        f"- Trước: `{before}` · sha `{app_a.get('sha', '?')}` · build {app_a.get('builtAt', '?')}",
        f"- Sau: `{after}` · sha `{app_b.get('sha', '?')}` · build {app_b.get('builtAt', '?')}",
        f"- Trình duyệt: {(mb.get('browser') or {}).get('name', '?')} {vb}",
        f"- Ngưỡng: {threshold * 100:.2f}% điểm ảnh (bỏ vùng che). Đổi {len(changed)}, giữ nguyên {same}, khác danh sách {len(missing)}.",
        "",
        "| # | Ảnh | Điểm ảnh khác | Chênh probe | Ảnh ghép |",
        "| --- | --- | --- | --- | --- |",
    ]
    for i, c in enumerate(changed, 1):
        lines.append(f"| {i} | `{c['file']}` | {c['ratio'] * 100:.2f}% | {c['why'] or '-'} | `{c['image']}` |")
    if missing:
        lines += ["", "## Khác danh sách", ""] + [f"- {k}: `{f}`" for k, f in missing]
    with open(os.path.join(out, "compare.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    print(f"So sánh xong: {len(changed)} ảnh đổi, {same} giữ nguyên, {len(missing)} khác danh sách → {os.path.join(out, 'compare.md')}")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("dir", nargs="?")
    ap.add_argument("--tile-height", type=int)
    ap.add_argument("--compare", nargs=2, metavar=("TRUOC", "SAU"))
    ap.add_argument("--out")
    ap.add_argument("--threshold", type=float, default=0.001, help="tỉ lệ điểm ảnh khác để coi là đổi (mặc định 0.001)")
    a = ap.parse_args()
    if a.compare:
        run_compare(a.compare[0], a.compare[1], a.out, a.threshold)
    elif a.dir:
        run_sheet(a.dir, a.tile_height)
    else:
        ap.error("cần <thư mục> hoặc --compare <trước> <sau>")


if __name__ == "__main__":
    main()
