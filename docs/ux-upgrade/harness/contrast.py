# Tính tỉ lệ tương phản WCAG cho các cặp màu trong bộ token (máy tính và điện thoại dùng chung giá trị).
def lin(c):
    c /= 255
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def lum(rgb):
    r, g, b = rgb
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)


def hexrgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def mix(fg, bg, a):
    return tuple(round(fg[i] * a + bg[i] * (1 - a)) for i in range(3))


def ratio(a, b):
    la, lb = lum(a), lum(b)
    if la < lb:
        la, lb = lb, la
    return (la + 0.05) / (lb + 0.05)


THEMES = {
    "dark": dict(bg="#202020", layer="#272727", surface="#2d2d2d", surface2="#323232", surface3="#3a3a3a",
                 text="#ffffff", muted="#c8c8c8", faint="#9a9a9a", success="#6ccb5f", warning="#f2c94c",
                 danger="#ff99a4", info="#60cdff", accent="#60cdff", accent_ink="#000000",
                 line=("#ffffff", 0.07), line_strong=("#ffffff", 0.14),
                 accents=dict(default="#60cdff", ember="#f7a072", jade="#6ccb5f", royal="#c3a7f0", sunset="#f3a6e8",
                              code="#5BD6A0", istqb="#A9A3FF"),
                 cefr=dict(A1="#6ccb5f", A2="#4fd6c8", B1="#60cdff", B2="#a9a3ff", C1="#d6a8f0", C2="#ff99a4")),
    "light": dict(bg="#f3f3f3", layer="#f9f9f9", surface="#ffffff", surface2="#f9f9f9", surface3="#ececec",
                  text="#1b1b1b", muted="#5d5d5d", faint="#8a8a8a", success="#0f7b0f", warning="#9d5d00",
                  danger="#c42b1c", info="#005fb8", accent="#005fb8", accent_ink="#ffffff",
                  line=("#000000", 0.08), line_strong=("#000000", 0.16),
                  accents=dict(default="#005fb8", ember="#b6470a", jade="#0e700e", royal="#744da9", sunset="#9a2f8f",
                               code="#0B7A4B", istqb="#4B40B8"),
                  cefr=dict(A1="#0f7b0f", A2="#00727a", B1="#005fb8", B2="#4b40b8", C1="#7a2e9c", C2="#b3262f")),
}


def flag(r, need):
    return "OK " if r >= need else "FAIL"


for name, t in THEMES.items():
    print(f"\n===== {name} =====")
    surfaces = {k: hexrgb(t[k]) for k in ("bg", "layer", "surface", "surface2", "surface3")}
    print("Text on surfaces (need 4.5 for normal text):")
    for fg in ("text", "muted", "faint"):
        row = []
        for sk, sv in surfaces.items():
            r = ratio(hexrgb(t[fg]), sv)
            row.append(f"{sk} {r:.2f} {flag(r, 4.5)}")
        print(f"  {fg:6s}: " + " | ".join(row))
    print("Semantic colours as text on surface / layer (need 4.5):")
    for fg in ("success", "warning", "danger", "info"):
        r1 = ratio(hexrgb(t[fg]), surfaces["surface"])
        r2 = ratio(hexrgb(t[fg]), surfaces["layer"])
        tint = mix(hexrgb(t[fg]), surfaces["surface"], 0.15)
        r3 = ratio(hexrgb(t[fg]), tint)
        print(f"  {fg:8s}: surface {r1:.2f} {flag(r1, 4.5)} | layer {r2:.2f} {flag(r2, 4.5)} | on own 15% tint badge {r3:.2f} {flag(r3, 4.5)}")
    print("Accents: as text on surface (4.5), ink on accent fill (4.5), accent on its 15% tint (4.5), fill vs surface (3.0 for UI):")
    for an, av in t["accents"].items():
        a = hexrgb(av)
        r_text = ratio(a, surfaces["surface"])
        r_layer = ratio(a, surfaces["layer"])
        r_ink = ratio(hexrgb(t["accent_ink"]), a)
        tint = mix(a, surfaces["surface"], 0.15)
        r_tint = ratio(a, tint)
        print(f"  {an:8s} {av}: text/surface {r_text:.2f} {flag(r_text, 4.5)} | text/layer {r_layer:.2f} {flag(r_layer, 4.5)} | ink-on-accent {r_ink:.2f} {flag(r_ink, 4.5)} | on-tint {r_tint:.2f} {flag(r_tint, 4.5)}")
    print("CEFR badge text on 16% tint over surface (4.5):")
    for lv, cv in t["cefr"].items():
        c = hexrgb(cv)
        tint = mix(c, surfaces["surface"], 0.16)
        r = ratio(c, tint)
        print(f"  {lv}: {r:.2f} {flag(r, 4.5)}")
    print("Borders vs adjacent surface (3.0 needed only where the border is the sole boundary of a control):")
    for ln in ("line", "line_strong"):
        col, alpha = t[ln]
        for sk in ("layer", "surface", "surface2"):
            eff = mix(hexrgb(col), surfaces[sk], alpha)
            r = ratio(eff, surfaces[sk])
            print(f"  {ln:11s} on {sk:8s}: {r:.2f} {flag(r, 3.0)}")
    print("Surface steps (how distinguishable cards are from the page):")
    order = ["bg", "layer", "surface", "surface2", "surface3"]
    for a, b in zip(order, order[1:]):
        print(f"  {a} -> {b}: {ratio(surfaces[a], surfaces[b]):.3f}")
    print("Disabled button: faint text on surface3:", f"{ratio(hexrgb(t['faint']), surfaces['surface3']):.2f}")
    print("Focus ring: text colour on layer/surface:", f"{ratio(hexrgb(t['text']), surfaces['layer']):.2f} / {ratio(hexrgb(t['text']), surfaces['surface']):.2f}")
