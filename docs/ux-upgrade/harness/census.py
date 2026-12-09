# Thống kê mức nhất quán giao diện: cỡ chữ, màu cứng, bo góc, thành phần dùng chung theo từng phân hệ.
import collections
import os
import re
import sys


def files(root, exts=(".tsx",)):
    for d, _, fs in os.walk(root):
        if "node_modules" in d:
            continue
        for f in fs:
            if f.endswith(exts):
                yield os.path.join(d, f).replace(os.sep, "/")


def module_of(p):
    if "/modules/" in p:
        return p.split("/modules/")[1].split("/")[0]
    if "/screens/en/" in p:
        return "en/" + p.split("/screens/en/")[1].split("/")[0]
    if "/screens/" in p:
        rest = p.split("/screens/")[1]
        return rest.split("/")[0] if "/" in rest else "top-level"
    return "shell+shared"


def census(label, roots):
    per = collections.defaultdict(collections.Counter)
    arb_text = collections.Counter()
    hexes = collections.Counter()
    radius = collections.Counter()
    text_sz = collections.Counter()
    weights = collections.Counter()
    for root in roots:
        for p in files(root):
            s = open(p, encoding="utf-8").read()
            mod = module_of(p)
            for m in re.findall(r"text-\[([0-9.]+(?:px|rem))\]", s):
                arb_text[m] += 1
                per[mod]["arbText"] += 1
            for m in re.findall(r"#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b", s):
                hexes[m.lower()] += 1
                per[mod]["hex"] += 1
            for m in re.findall(r"\brounded(?:-[trbl]{1,2})?-(none|sm|md|lg|xl|2xl|3xl|full|\[[^\]]+\])", s):
                radius[m] += 1
            for m in re.findall(r"\btext-(xs|sm|base|lg|xl|2xl|3xl|4xl|5xl)\b", s):
                text_sz[m] += 1
            for m in re.findall(r"\bfont-(normal|medium|semibold|bold|extrabold|black)\b", s):
                weights[m] += 1
            c = per[mod]
            c["rawButton"] += len(re.findall(r"<button\b", s))
            c["Button"] += len(re.findall(r"<Button\b", s))
            c["IconBtn"] += len(re.findall(r"<IconButton\b", s))
            c["Card"] += len(re.findall(r"<Card\b", s))
            c["rawCard"] += len(re.findall(r"rounded-(?:2xl|xl|3xl) border border-line(?:-strong)? bg-surface\b", s))
            c["PageHdr"] += len(re.findall(r"<PageHeader\b", s))
            c["Empty"] += len(re.findall(r"<(?:EmptyState|Empty)\b", s))
            c["Error"] += len(re.findall(r"<ErrorState\b", s))
            c["Loading"] += len(re.findall(r"<(?:LoadingBlock|Skeleton|Spinner)\b", s))
            c["Modal"] += len(re.findall(r"<(?:Modal|ConfirmDialog|Sheet)\b", s))
            c["style{{"] += len(re.findall(r"style=\{\{", s))
            c["arbitrary"] += len(re.findall(r"-\[[^\]]+\]", s))
            c["lines"] += s.count("\n")
            c["motion"] += len(re.findall(r"<motion\.", s))
            c["aria"] += len(re.findall(r"aria-[a-z]+=", s))
            c["files"] += 1
    print(f"\n===== {label} =====")
    print("arbitrary text sizes:", dict(arb_text.most_common(24)))
    print("tailwind text sizes:", dict(text_sz.most_common()))
    print("font weights:", dict(weights.most_common()))
    print("radius classes:", dict(radius.most_common(14)))
    print(
        "hex colours in TSX (top 20 of %d distinct, %d uses):" % (len(hexes), sum(hexes.values())),
        dict(hexes.most_common(20)),
    )
    cols = ["files", "lines", "Button", "rawButton", "IconBtn", "Card", "rawCard", "PageHdr", "Empty", "Error",
            "Loading", "Modal", "style{{", "arbitrary", "arbText", "hex", "motion", "aria"]
    print("module".ljust(18) + " ".join(k.rjust(9) for k in cols))
    tot = collections.Counter()
    for mod in sorted(per):
        print(mod.ljust(18) + " ".join(str(per[mod][k]).rjust(9) for k in cols))
        tot.update(per[mod])
    print("TOTAL".ljust(18) + " ".join(str(tot[k]).rjust(9) for k in cols))


base = sys.argv[1]
census("DESKTOP (src/renderer + src/modules)", [base + "/src/renderer/src", base + "/src/modules"])
census("PHONE (web/src)", [base + "/web/src"])
