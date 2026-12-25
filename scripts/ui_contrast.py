# Kiểm tương phản WCAG cho đúng danh sách cặp màu ở PLAN §4.1 (docs/ux-upgrade/PLAN.md).
# Token đọc thẳng từ src/renderer/src/styles.css (máy tính) và web/src/styles.css (điện thoại);
# màu nhấn từng chế độ đọc từ src/shared/modeAccents.ts, chưa có thì từ modeHome.look của module;
# ba theme trình đọc đọc từ READER_THEMES trong ReaderSettings.tsx.
# Dùng: python -I -X utf8 scripts/ui_contrast.py [--root <repo>] [--json] [--fails]
import argparse
import json
import os
import re
import sys

NEED_TEXT = 4.5
NEED_UI = 3.0
SURFACES = ("bg", "layer", "surface", "surface-2", "surface-3")
MODES = ("english", "istqb", "code")
BADGE_ALPHA = 0.15  # bg-success/15 … trong Badge
CEFR_ALPHA = 0.16  # .cefr-* trong styles.css
DESKTOP_USER_ACCENTS = ("ember", "jade", "royal", "sunset")


# ---------- màu ----------
def parse_color(v):
    """Trả (r, g, b, a) hoặc None. Nhận #rgb, #rrggbb, rgb(r g b / a), rgb(r, g, b)."""
    v = v.strip().strip("'\"")
    m = re.fullmatch(r"#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})", v)
    if m:
        h = m.group(1)
        if len(h) == 3:
            h = "".join(c * 2 for c in h)
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 1.0)
    m = re.fullmatch(r"rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[/,]\s*([\d.]+%?))?\s*\)", v)
    if m:
        a = m.group(4)
        if a is None:
            alpha = 1.0
        elif a.endswith("%"):
            alpha = float(a[:-1]) / 100
        else:
            alpha = float(a)
        return (float(m.group(1)), float(m.group(2)), float(m.group(3)), alpha)
    return None


def over(fg, bg):
    """Ghép màu fg (có alpha) lên nền bg đặc."""
    a = fg[3]
    return tuple(fg[i] * a + bg[i] * (1 - a) for i in range(3)) + (1.0,)


def mix(fg, bg, a):
    # Trộn sRGB như cách tính trong đợt rà soát (Tailwind 4 trộn oklab, chênh rất nhỏ)
    return tuple(fg[i] * a + bg[i] * (1 - a) for i in range(3)) + (1.0,)


def lin(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def lum(c):
    return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])


def ratio(a, b):
    la, lb = lum(a), lum(b)
    if la < lb:
        la, lb = lb, la
    return (la + 0.05) / (lb + 0.05)


def hexof(c):
    return "#%02x%02x%02x" % tuple(round(x) for x in c[:3])


# ---------- đọc token ----------
def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def css_blocks(css):
    """Trả list (selector, {biến: giá trị}) cho các khối có khai báo biến --x."""
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    out = []
    for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", css):
        # bỏ phần @import …; đứng trước selector
        sel = " ".join(m.group(1).split(";")[-1].split())
        decls = {}
        for d in re.finditer(r"(--[\w-]+)\s*:\s*([^;]+);", m.group(2)):
            decls[d.group(1)] = d.group(2).strip()
        if decls:
            out.append((sel, decls))
    return out


def theme_tokens(css):
    """Token màu cho dark/light, cùng màu nhấn theo data-accent và data-mode (nếu có)."""
    blocks = css_blocks(css)
    dark, light = {}, {}
    accents = {"dark": {}, "light": {}}
    modes = {"dark": {}, "light": {}}
    for sel, decls in blocks:
        for one in [s.strip() for s in sel.split(",")]:
            is_light = "data-theme='light'" in one or 'data-theme="light"' in one
            acc = re.search(r"data-accent=['\"](\w+)['\"]", one)
            mode = re.search(r"data-mode=['\"](\w+)['\"]", one)
            if one.startswith("@theme") or not one.startswith(":root"):
                continue
            if acc:
                if "--accent" in decls:
                    accents["light" if is_light else "dark"][acc.group(1)] = decls["--accent"]
                continue
            if mode:
                modes["light" if is_light else "dark"].setdefault(mode.group(1), {}).update(decls)
                continue
            if is_light:
                light.update(decls)
            elif one == ":root":
                dark.update(decls)
    # sáng thừa hưởng biến chưa ghi đè của :root
    full_light = dict(dark)
    full_light.update(light)
    return {"dark": dark, "light": full_light}, accents, modes


def mode_accents(root):
    """Màu nhấn {mode: {dark, light, inkDark?, inkLight?}} và nguồn đã đọc."""
    shared = os.path.join(root, "src", "shared", "modeAccents.ts")
    res = {}
    if os.path.exists(shared):
        s = read(shared)
        # Khối dạng  istqb: { dark: '#..', light: '#..', ... }
        for m in re.finditer(r"(\w+)\s*:\s*\{([^{}]*)\}", s):
            body = m.group(2)
            d = re.search(r"\bdark\s*:\s*['\"](#[0-9a-fA-F]{3,6})['\"]", body)
            l = re.search(r"\blight\s*:\s*['\"](#[0-9a-fA-F]{3,6})['\"]", body)
            if d and l:
                e = {"dark": d.group(1), "light": l.group(1)}
                for k, key in (("inkDark", r"inkDark"), ("inkLight", r"inkLight")):
                    mm = re.search(r"\b" + key + r"\s*:\s*['\"](#[0-9a-fA-F]{3,6})['\"]", body)
                    if mm:
                        e[k] = mm.group(1)
                res[m.group(1)] = e
        if res:
            return res, "src/shared/modeAccents.ts"
    for mod in sorted(os.listdir(os.path.join(root, "src", "modules"))):
        p = os.path.join(root, "src", "modules", mod, "renderer", "index.tsx")
        if not os.path.exists(p):
            continue
        s = read(p)
        mm = re.search(r"modeHome\s*:\s*\{\s*mode\s*:\s*['\"](\w+)['\"]", s)
        acc = re.search(r"accent\s*:\s*\{\s*dark\s*:\s*['\"](#[0-9a-fA-F]{3,6})['\"]\s*,\s*light\s*:\s*['\"](#[0-9a-fA-F]{3,6})['\"]", s)
        if mm and acc:
            res[mm.group(1)] = {"dark": acc.group(1), "light": acc.group(2)}
    return res, "modeHome.look (src/modules/*/renderer/index.tsx)"


def reader_themes(root):
    p = os.path.join(root, "src", "modules", "reading", "renderer", "components", "ReaderSettings.tsx")
    if not os.path.exists(p):
        return {}
    s = read(p)
    out = {}
    m = re.search(r"READER_THEMES[^=]*=\s*\{(.*?)\n\}", s, flags=re.S)
    if not m:
        return {}
    for t in re.finditer(r"(\w+)\s*:\s*\{([^{}]*)\}", m.group(1)):
        toks = dict(re.findall(r"\['(--[\w-]+)' as string\]\s*:\s*'([^']+)'", t.group(2)))
        if toks:
            out[t.group(1)] = toks
    return out


# ---------- kiểm ----------
def resolve(tok, name, default=None):
    v = tok.get(name)
    if v is None:
        return default
    c = parse_color(v)
    if c is None:
        ref = re.fullmatch(r"var\((--[\w-]+)\)", v.strip())
        if ref:
            return resolve(tok, ref.group(1), default)
    return c


def check(root):
    pairs = []

    def add(group, platform, theme, fg_name, bg_name, fg, bg, need, note=""):
        r = ratio(fg, bg)
        pairs.append({
            "group": group, "platform": platform, "theme": theme, "fg": fg_name, "bg": bg_name,
            "fgHex": hexof(fg), "bgHex": hexof(bg), "ratio": round(r, 2), "need": need, "pass": r >= need - 1e-9,
            "note": note,
        })

    accents_src, accent_from = mode_accents(root)
    plats = {
        "desktop": os.path.join(root, "src", "renderer", "src", "styles.css"),
        "phone": os.path.join(root, "web", "src", "styles.css"),
    }
    notes = [f"màu nhấn chế độ đọc từ {accent_from}"]
    for plat, path in plats.items():
        if not os.path.exists(path):
            notes.append(f"thiếu {path}")
            continue
        themes, user_acc, css_modes = theme_tokens(read(path))
        if plat == "phone" and not css_modes["dark"]:
            notes.append("điện thoại chưa có luật data-mode: kiểm theo màu nhấn đích của từng chế độ")
        for theme in ("dark", "light"):
            base_tok = themes[theme]
            for mode in MODES:
                css_m = css_modes[theme].get(mode, {})
                mtok = dict(base_tok)
                mtok.update(css_m)
                surf = {k: resolve(mtok, "--" + k) for k in SURFACES}
                theme_label = f"{theme}/{mode}"
                # 1) chữ text/muted/faint trên 5 nền của chế độ
                for fgn in ("text", "muted", "faint"):
                    fg = resolve(mtok, "--" + fgn)
                    for k, bg in surf.items():
                        add("text", plat, theme_label, fgn, k, over(fg, bg), bg, NEED_TEXT)
                # 2) huy hiệu nền nhạt (và CEFR, chỉ máy tính) trên surface, layer của chế độ
                badge = [(n, resolve(mtok, "--" + n), BADGE_ALPHA) for n in ("success", "warning", "danger")]
                badge += [(n[2:], resolve(mtok, n), CEFR_ALPHA) for n in sorted(mtok) if n.startswith("--cefr-")]
                for n, c, a in badge:
                    if c is None:
                        continue
                    for k in ("surface", "layer"):
                        tint = mix(c, surf[k], a)
                        add("badge", plat, theme_label, n, f"{n}/{round(a * 100)} trên {k}", c, tint, NEED_TEXT)
                # Màu nhấn của chế độ (+ màu học viên chọn chỉ ở máy tính, Tiếng Anh)
                e = accents_src.get(mode) or accents_src.get("journey" if mode == "english" else mode)
                if "--accent" in css_m:
                    a = parse_color(css_m["--accent"])
                elif e:
                    a = parse_color(e[theme])
                else:
                    a = resolve(mtok, "--accent")
                if "--accent-ink" in css_m:
                    ink = parse_color(css_m["--accent-ink"])
                elif e and e.get("inkDark" if theme == "dark" else "inkLight"):
                    ink = parse_color(e["inkDark" if theme == "dark" else "inkLight"])
                else:
                    ink = resolve(mtok, "--accent-ink")
                acc_list = [(mode, a, ink)]
                if plat == "desktop" and mode == "english":
                    base_ink = resolve(mtok, "--accent-ink")
                    for name, v in sorted(user_acc[theme].items()):
                        if name in DESKTOP_USER_ACCENTS:
                            acc_list.append((f"english:{name}", parse_color(v), base_ink))
                for acc_name, ac, ai in acc_list:
                    # 3) chữ accent trên accent/15, đặt trên surface và surface-2 của chế độ
                    for k in ("surface", "surface-2"):
                        add("accent-tint", plat, theme_label, f"accent[{acc_name}]", f"accent/15 trên {k}", ac, mix(ac, surf[k], 0.15), NEED_TEXT)
                    # 4) accent-ink trên accent
                    add("accent-ink", plat, theme_label, f"accent-ink[{acc_name}]", f"accent[{acc_name}]", ai, ac, NEED_TEXT)
                # 5b) màu dữ liệu biểu đồ (--chart-1…): hình đồ họa, cần ≥ 3:1 trên nền thẻ của chế độ
                for n in sorted((n for n in mtok if n.startswith("--chart-")), key=lambda n: int(n.split("-")[-1])):
                    c = resolve(mtok, n)
                    for k in ("layer", "surface", "surface-2"):
                        add("chart", plat, theme_label, n[2:], k, over(c, surf[k]), surf[k], NEED_UI)
                # 5) viền control: --line-control trên nền của chế độ; chưa có thì dùng --line
                lc_name = "--line-control" if "--line-control" in mtok else "--line"
                lc = resolve(mtok, lc_name)
                for k in ("layer", "surface", "surface-2"):
                    add("control-border", plat, theme_label, lc_name[2:], k, over(lc, surf[k]), surf[k], NEED_UI,
                        "" if lc_name == "--line-control" else "chưa có --line-control")
                # 5c) nhóm stage (--stage, --stage-2, --stage-ink, --stage-muted)
                stage_bg = resolve(mtok, "--stage")
                stage_bg2 = resolve(mtok, "--stage-2")
                stage_ink = resolve(mtok, "--stage-ink")
                stage_muted = resolve(mtok, "--stage-muted")
                stage_warm = resolve(mtok, "--stage-warm")
                stage_warm_ink = resolve(mtok, "--stage-warm-ink")
                if stage_bg and stage_bg2:
                    for bg_name, bg in (("stage", stage_bg), ("stage-2", stage_bg2)):
                        if stage_ink:
                            add("stage", plat, theme_label, "stage-ink", bg_name, over(stage_ink, bg), bg, NEED_TEXT)
                        if stage_muted:
                            add("stage", plat, theme_label, "stage-muted", bg_name, over(stage_muted, bg), bg, NEED_TEXT)
                        if stage_warm:
                            add("stage", plat, theme_label, "stage-warm", bg_name, over(stage_warm, bg), bg, NEED_TEXT)
                if stage_warm and stage_warm_ink:
                    add("stage", plat, theme_label, "stage-warm-ink", "stage-warm", over(stage_warm_ink, stage_warm), stage_warm, NEED_TEXT)
                # 5d) nhóm warm (--warm, --warm-ink)
                warm = resolve(mtok, "--warm")
                warm_ink = resolve(mtok, "--warm-ink")
                if warm:
                    if warm_ink:
                        add("warm", plat, theme_label, "warm-ink", "warm", over(warm_ink, warm), warm, NEED_TEXT)
                    for k in ("surface", "surface-2"):
                        add("warm", plat, theme_label, "warm", f"warm/15 trên {k}", warm, mix(warm, surf[k], BADGE_ALPHA), NEED_TEXT)
    # 6) ba theme trình đọc (máy tính), mỗi theme trên nền của chính nó
    for name, toks in reader_themes(root).items():
        theme = "reader-" + name
        for fgn in ("text", "muted", "faint"):
            fg = resolve(toks, "--" + fgn)
            if fg is None:
                continue
            for k in ("surface", "surface-2", "surface-3"):
                bg = resolve(toks, "--" + k)
                if bg is not None:
                    add("reader", "desktop", theme, fgn, k, over(fg, bg), bg, NEED_TEXT)
    return pairs, notes


def summarize(pairs):
    s = {}
    for p in pairs:
        g = s.setdefault(p["group"], {"pairs": 0, "fails": 0})
        g["pairs"] += 1
        g["fails"] += 0 if p["pass"] else 1
    text_groups = ("text", "badge", "accent-tint", "accent-ink", "stage", "warm", "reader")
    s["textFails"] = sum(s[g]["fails"] for g in text_groups if g in s)
    s["textPairs"] = sum(s[g]["pairs"] for g in text_groups if g in s)
    s["controlBorderFails"] = s.get("control-border", {}).get("fails", 0)
    s["controlBorderPairs"] = s.get("control-border", {}).get("pairs", 0)
    cb = [p["ratio"] for p in pairs if p["group"] == "control-border"]
    s["controlBorderRange"] = [min(cb), max(cb)] if cb else None
    s["chartFails"] = s.get("chart", {}).get("fails", 0)
    s["chartPairs"] = s.get("chart", {}).get("pairs", 0)
    return s


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--fails", action="store_true", help="chỉ in cặp chưa đạt")
    a = ap.parse_args()
    pairs, notes = check(a.root)
    summ = summarize(pairs)
    if a.json:
        json.dump({"summary": summ, "notes": notes, "pairs": pairs}, sys.stdout, ensure_ascii=False, indent=1)
        return
    cur = None
    for p in pairs:
        if a.fails and p["pass"]:
            continue
        key = (p["platform"], p["theme"], p["group"])
        if key != cur:
            print(f"\n== {p['platform']} / {p['theme']} / {p['group']}")
            cur = key
        flag = "OK  " if p["pass"] else "FAIL"
        extra = f"  ({p['note']})" if p["note"] else ""
        print(f"  {flag} {p['ratio']:5.2f} ≥{p['need']}  {p['fg']} {p['fgHex']} trên {p['bg']} {p['bgHex']}{extra}")
    print("\n" + "; ".join(notes))
    print(f"Tổng: chữ {summ['textFails']}/{summ['textPairs']} cặp chưa đạt 4,5; "
          f"viền control {summ['controlBorderFails']}/{summ['controlBorderPairs']} cặp chưa đạt 3 "
          f"(khoảng {summ['controlBorderRange']}); màu biểu đồ {summ['chartFails']}/{summ['chartPairs']} cặp chưa đạt 3")


if __name__ == "__main__":
    main()
