# Đếm các mẫu giao diện tự dựng trong mã (PLAN §1 và việc 0.4, docs/ux-upgrade/PLAN.md).
# In số thô và số ngoài danh sách cho phép (scripts/ui_allowlist.json) cho máy tính và điện thoại.
# Dùng: python -I -X utf8 scripts/ui_census.py [--root <repo>] [--json] [--files <bộ đếm>] [--top N]
import argparse
import collections
import fnmatch
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))

# Tên bộ đếm, mô tả ngắn (thứ tự in)
COUNTERS = {
    "arbText": "cỡ chữ tùy ý text-[…]",
    "arbTextUnder12": "cỡ chữ tùy ý dưới 12px",
    "twText": "cỡ Tailwind mặc định chưa có vai trò (text-xs…text-9xl)",
    "oldRadius": "tên bo góc cũ (rounded, rounded-sm…3xl, rounded-[…])",
    "cardOverride": "<Card> mang class p-/py-/bg-/border-",
    "bottomBar": "thanh đáy tự dựng (sticky…bottom-, fixed…bottom-0)",
    "backdropBlur": "kính mờ backdrop-blur",
    "scrollTo": "window.scrollTo",
    "hex": "mã màu hex",
    "textWhite": "text-white",
    "textWhiteOnAccent": "text-white trên nền màu nhấn (bg-accent, var(--accent)) – dùng text-accent-ink",
    "bgWhite": "bg-white",
    "rawButton": "<button> thô",
    "rawCard": "thẻ tự dựng (theo tập class)",
    "errorScreen": "lỗi tự dựng: nhánh JSX theo biến lỗi không dùng ErrorState/Notice",
    "errorState": "số chỗ dùng <ErrorState> (chỉ để tham khảo)",
}

# Thư mục component dùng chung: không tính thẻ tự dựng, nút thô, màn lỗi
SHARED_KIT = (
    "src/renderer/src/components/ui/",
    "src/renderer/src/components/learning/",
    "web/src/components/ui.tsx",
    "web/src/components/ui/",
)
KIT_EXEMPT = {"rawCard", "rawButton", "errorScreen", "cardOverride"}

RE_ARB = re.compile(r"(?<![\w-])(?:[\w\[\]&-]+:)*text-\[(\d*\.?\d+)(px|rem)\]")
RE_TW = re.compile(r"(?<![\w-])(?:[\w\[\]&-]+:)*text-(xs|sm|base|lg|xl|[2-9]xl)(?![\w-])")
RE_RADIUS = re.compile(
    r"(?<![\w-])(?:[\w\[\]&-]+:)*!?rounded(?:-(?:t|r|b|l|s|e|tl|tr|bl|br|ss|se|es|ee))?"
    r"(?:-(?:sm|md|lg|xl|2xl|3xl|\[[^\]\s]+\]))?(?![\w\[-])"
)
RE_HEX = re.compile(r"#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b")
RE_TEXT_WHITE = re.compile(r"(?<![\w-])(?:[\w\[\]&-]+:)*text-white(?![\w-])")
# Nền màu nhấn trong cùng thẻ JSX (hoặc cùng dòng khi không nằm trong thẻ): bg-accent, bg-accent/15, var(--accent)
RE_ACCENT_BG = re.compile(r"(?<![\w-])(?:[\w\[\]&-]+:)*!?bg-accent(?:/\d+)?(?![\w-])|var\(--(?:color-)?accent\)")
RE_BG_WHITE = re.compile(r"(?<![\w-])(?:[\w\[\]&-]+:)*bg-white(?![\w-])")
RE_BUTTON = re.compile(r"<button\b")
RE_BLUR = re.compile(r"backdrop-blur")
RE_SCROLLTO = re.compile(r"\bwindow\.scrollTo\b")
RE_LIT = re.compile(r"'([^'\n]*)'|\"([^\"\n]*)\"|`([^`]*)`")
# Màn lỗi tự dựng: nhánh JSX theo biến lỗi mà phần tử đầu không phải ErrorState
RE_ERR_COND = re.compile(r"\b(\w*(?:[eE]rror|[eE]rr|[fF]ailed|[fF]ailure))\s*(?:\?|&&)\s*\(?\s*<([A-Za-z][\w.]*)")
RE_ERR_IF = re.compile(r"if\s*\(\s*!?\s*[\w.]*(?:[eE]rror|[eE]rr|[fF]ailed)\w*\s*\)\s*return\s*\(?\s*<([A-Za-z][\w.]*)")
RE_ERRSTATE = re.compile(r"<ErrorState\b")


def platform_roots(root):
    """Thư mục quét của mỗi nền tảng: chỉ phần giao diện."""
    desk = [os.path.join(root, "src", "renderer", "src")]
    mods = os.path.join(root, "src", "modules")
    if os.path.isdir(mods):
        for m in sorted(os.listdir(mods)):
            r = os.path.join(mods, m, "renderer")
            if os.path.isdir(r):
                desk.append(r)
    return {"desktop": desk, "phone": [os.path.join(root, "web", "src")]}


def is_test(rel):
    return bool(re.search(r"(\.test\.|\.spec\.|/__tests__/|/tests?/)", rel)) or rel.endswith(".d.ts")


def iter_files(root, dirs):
    for base in dirs:
        for d, subdirs, fs in os.walk(base):
            subdirs[:] = [s for s in subdirs if s not in ("node_modules", "dist")]
            for f in fs:
                if not f.endswith((".ts", ".tsx")):
                    continue
                p = os.path.join(d, f)
                rel = os.path.relpath(p, root).replace(os.sep, "/")
                if is_test(rel):
                    continue
                yield p, rel


def strip_comments(s):
    """Xóa chú thích nhưng giữ số dòng (đủ dùng cho đếm, không phải parser thật)."""
    s = re.sub(r"/\*.*?\*/", lambda m: "\n" * m.group(0).count("\n"), s, flags=re.S)
    out = []
    for line in s.split("\n"):
        st = line.lstrip()
        if st.startswith("//"):
            out.append("")
            continue
        # chú thích cuối dòng, tránh nhầm https://
        m = re.search(r"(?<![:'\"`\w])\s//\s", line)
        out.append(line[: m.start()] if m else line)
    return "\n".join(out)


def line_of(s, pos):
    return s.count("\n", 0, pos) + 1


def base_tokens(text):
    """Các class không kèm biến thể (hover:, md: …), bỏ dấu ! ở đầu."""
    out = []
    for t in text.split():
        if ":" in t:
            continue
        out.append(t.lstrip("!"))
    return out


def card_like(tokens):
    ts = set(tokens)
    rounded = any(t.startswith("rounded") for t in ts)
    border = "border" in ts
    line = any(t.startswith("border-line") for t in ts)
    bg = any(re.fullmatch(r"bg-(?:surface(?:-\d)?|layer)(?:/\d+)?", t) for t in ts)
    return rounded and border and line and bg


def bottom_bar(tokens):
    ts = set(tokens)
    if "sticky" in ts and any(t.startswith("bottom-") for t in ts):
        return True
    if "fixed" in ts and "bottom-0" in ts:
        return True
    return False


def jsx_tag(s, start):
    """Trả đoạn thẻ JSX từ `<Card` tới dấu > đóng (bỏ qua > trong {} và chuỗi)."""
    depth = 0
    q = None
    i = start
    while i < len(s):
        c = s[i]
        if q:
            if c == q:
                q = None
        elif c in "'\"`":
            q = c
        elif c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
        elif c == ">" and depth == 0:
            return s[start : i + 1]
        i += 1
    return s[start:]


def enclosing_tag(s, pos):
    """Thẻ JSX mở chứa vị trí `pos` (gồm cả className={cx(…)} nhiều dòng); không có thì trả dòng chứa nó."""
    i = pos
    for _ in range(40):
        i = s.rfind("<", 0, i)
        if i < 0:
            break
        if i + 1 < len(s) and s[i + 1].isalpha():
            tag = jsx_tag(s, i)
            if i + len(tag) > pos:
                return tag
            break
    ls = s.rfind("\n", 0, pos) + 1
    le = s.find("\n", pos)
    return s[ls : le if le >= 0 else len(s)]


# Component dùng chung hợp lệ cho nhánh lỗi: ErrorState (màn), Notice (dòng báo trong form), Button
ERR_OK = ("ErrorState", "Notice", "NotFoundState", "Button")
# Phần tử bọc (vd <div className="mt-3"> quanh <Notice>) cũng hợp lệ nếu bên trong có một trong các component này
ERR_INNER = ("<ErrorState", "<Notice", "<NotFoundState")


def uses_error_state(s, start, tag):
    """Phần tử JSX bắt đầu ở `start` (<tag …>) có chứa <ErrorState> không (vd div bọc ErrorState)."""
    head = jsx_tag(s, start)
    if head.endswith("/>"):
        return False
    depth, i = 1, start + len(head)
    rx = re.compile(r"<(/?)" + re.escape(tag) + r"(?![\w.])")
    while depth and i < len(s):
        m = rx.search(s, i)
        if not m:
            break
        if m.group(1):
            depth -= 1
            i = m.end()
            if depth == 0:
                return any(t in s[start : m.start()] for t in ERR_INNER)
        else:
            t = jsx_tag(s, m.start())
            depth += 0 if t.endswith("/>") else 1
            i = m.start() + len(t)
    return any(t in s[start : start + 2000] for t in ERR_INNER)


RE_CARD_OVERRIDE_TOKEN = re.compile(r"(?:p|px|py|pt|pb|pl|pr|ps|pe)-|bg-|border(?:-|$)")


def scan_file(s, rel, plat):
    """Trả list (bộ đếm, dòng, mẫu) cho một file."""
    hits = []
    s = strip_comments(s)

    def add(counter, pos, sample):
        hits.append((counter, line_of(s, pos), sample))

    for m in RE_ARB.finditer(s):
        # mẫu là cả dòng để danh sách cho phép nhận đúng chỗ (vd nhãn thanh tab)
        ls = s.rfind("\n", 0, m.start()) + 1
        le = s.find("\n", m.end())
        ctx = s[ls : le if le >= 0 else len(s)].strip()[:160]
        add("arbText", m.start(), ctx)
        px = float(m.group(1)) * (16 if m.group(2) == "rem" else 1)
        if px < 12:
            add("arbTextUnder12", m.start(), ctx)
    for m in RE_TW.finditer(s):
        add("twText", m.start(), m.group(0))
    for m in RE_RADIUS.finditer(s):
        # chữ "rounded" trong câu văn thường đứng giữa chữ; chỉ tính khi nằm trong chuỗi class
        ctx = s[max(0, m.start() - 1) : m.end() + 1]
        if m.group(0) == "rounded" and not re.match(r"[\s'\"`{(]rounded[\s'\"`)}]", ctx):
            continue
        add("oldRadius", m.start(), m.group(0))
    for m in RE_HEX.finditer(s):
        # bỏ #id trong đường dẫn (vd '/x#abc') và ký tự HTML &#123;
        if m.start() > 0 and s[m.start() - 1] in "&/":
            continue
        add("hex", m.start(), m.group(0))
    for m in RE_TEXT_WHITE.finditer(s):
        add("textWhite", m.start(), m.group(0))
        scope = enclosing_tag(s, m.start())
        if RE_ACCENT_BG.search(scope):
            add("textWhiteOnAccent", m.start(), " ".join(scope.split())[:120])
    for m in RE_BG_WHITE.finditer(s):
        add("bgWhite", m.start(), m.group(0))
    for m in RE_BUTTON.finditer(s):
        add("rawButton", m.start(), "<button")
    for m in RE_BLUR.finditer(s):
        add("backdropBlur", m.start(), "backdrop-blur")
    for m in RE_SCROLLTO.finditer(s):
        add("scrollTo", m.start(), "window.scrollTo")
    for m in RE_ERRSTATE.finditer(s):
        add("errorState", m.start(), "<ErrorState")
    for m in RE_ERR_COND.finditer(s):
        # `!error && <LoadingBlock>` / `!mediaError ? <video>`: nhánh KHÔNG lỗi, không phải màn lỗi
        k = m.start()
        while k > 0 and (s[k - 1].isalnum() or s[k - 1] in "._?"):
            k -= 1
        if k > 0 and s[k - 1] == "!":
            continue
        if m.group(2) not in ERR_OK and not uses_error_state(s, m.end(2) - len(m.group(2)) - 1, m.group(2)):
            add("errorScreen", m.start(), f"{m.group(1)} → <{m.group(2)}>")
    for m in RE_ERR_IF.finditer(s):
        if m.group(1) not in ERR_OK and not uses_error_state(s, m.end(1) - len(m.group(1)) - 1, m.group(1)):
            add("errorScreen", m.start(), f"if(lỗi) return <{m.group(1)}>")
    for m in RE_LIT.finditer(s):
        text = m.group(1) or m.group(2) or m.group(3) or ""
        if not text or " " not in text:
            continue
        toks = base_tokens(re.sub(r"\$\{[^}]*\}", " ", text))
        if card_like(toks):
            add("rawCard", m.start(), text.strip()[:80])
        if bottom_bar(toks):
            add("bottomBar", m.start(), text.strip()[:80])
    for m in re.finditer(r"<Card\b", s):
        tag = jsx_tag(s, m.start())
        toks = []
        for lm in RE_LIT.finditer(tag):
            toks += base_tokens(re.sub(r"\$\{[^}]*\}", " ", lm.group(1) or lm.group(2) or lm.group(3) or ""))
        bad = [t for t in toks if RE_CARD_OVERRIDE_TOKEN.match(t)]
        if bad:
            add("cardOverride", m.start(), " ".join(bad)[:80])
    if rel.startswith(SHARED_KIT):
        hits = [h for h in hits if h[0] not in KIT_EXEMPT]
    if plat == "desktop":
        hits = [h for h in hits if h[0] != "scrollTo"]
    return hits


# ---------- danh sách cho phép ----------
def glob_re(g):
    out = ""
    i = 0
    while i < len(g):
        if g.startswith("**/", i):
            out += "(?:.*/)?"
            i += 3
        elif g.startswith("**", i):
            out += ".*"
            i += 2
        elif g[i] == "*":
            out += "[^/]*"
            i += 1
        elif g[i] == "?":
            out += "[^/]"
            i += 1
        else:
            out += re.escape(g[i])
            i += 1
    return re.compile(out + r"\Z")


def load_allowlist(path):
    if not os.path.exists(path):
        return []
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    items = data.get("entries", data) if isinstance(data, dict) else data
    out = []
    for e in items:
        counters = e.get("counter", "*")
        if isinstance(counters, str):
            counters = [counters]
        out.append({
            "re": glob_re(e["file"]), "counters": set(counters), "file": e["file"],
            "match": e.get("match"), "limit": e.get("limit"), "used": collections.Counter(),
        })
    return out


def allowed(allow, rel, counter, sample=""):
    """Chỗ này có trong danh sách cho phép không; `limit` giới hạn số chỗ được miễn mỗi file."""
    for e in allow:
        if ("*" in e["counters"] or counter in e["counters"]) and e["re"].match(rel):
            if e["match"] and not re.search(e["match"], sample):
                continue
            if e["limit"] is not None:
                key = (rel, counter)
                if e["used"][key] >= e["limit"]:
                    continue
                e["used"][key] += 1
            return True
    return False


def census(root, allow_path):
    allow = load_allowlist(allow_path)
    res = {}
    for plat, dirs in platform_roots(root).items():
        raw = collections.Counter()
        outside = collections.Counter()
        by_file = collections.defaultdict(collections.Counter)
        samples = collections.defaultdict(list)
        nfiles = 0
        for p, rel in iter_files(root, dirs):
            nfiles += 1
            with open(p, encoding="utf-8") as f:
                s = f.read()
            for counter, line, sample in scan_file(s, rel, plat):
                raw[counter] += 1
                if not allowed(allow, rel, counter, sample):
                    outside[counter] += 1
                    by_file[counter][rel] += 1
                    if len(samples[counter]) < 400:
                        samples[counter].append(f"{rel}:{line} {sample}")
        res[plat] = {
            "files": nfiles,
            "counters": {k: {"raw": raw[k], "outside": outside[k]} for k in COUNTERS},
            "byFile": {k: dict(by_file[k].most_common()) for k in COUNTERS if by_file[k]},
            "samples": {k: v for k, v in samples.items()},
        }
    return res


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=os.path.dirname(HERE))
    ap.add_argument("--allowlist", default=os.path.join(HERE, "ui_allowlist.json"))
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--files", metavar="COUNTER", help="in số theo file (ngoài danh sách cho phép) của một bộ đếm")
    ap.add_argument("--samples", metavar="COUNTER", help="in từng chỗ (ngoài danh sách cho phép) của một bộ đếm")
    ap.add_argument("--top", type=int, default=30)
    a = ap.parse_args()
    res = census(a.root, a.allowlist)
    if a.json:
        out = {p: {"files": v["files"], "counters": v["counters"], "byFile": v["byFile"]} for p, v in res.items()}
        json.dump(out, sys.stdout, ensure_ascii=False, indent=1)
        return
    print(f"{'bộ đếm':<16}{'máy tính thô':>13}{'ngoài DS':>10}{'đ.thoại thô':>13}{'ngoài DS':>10}  mô tả")
    for k, desc in COUNTERS.items():
        d, ph = res["desktop"]["counters"][k], res["phone"]["counters"][k]
        print(f"{k:<16}{d['raw']:>13}{d['outside']:>10}{ph['raw']:>13}{ph['outside']:>10}  {desc}")
    print(f"(file đã quét: máy tính {res['desktop']['files']}, điện thoại {res['phone']['files']})")
    if a.files:
        for plat in res:
            print(f"\n== {plat} / {a.files}")
            for f, n in list(res[plat]["byFile"].get(a.files, {}).items())[: a.top]:
                print(f"  {n:5d}  {f}")
    if a.samples:
        for plat in res:
            print(f"\n== {plat} / {a.samples}")
            for x in res[plat]["samples"].get(a.samples, [])[: a.top]:
                print("  " + x)


if __name__ == "__main__":
    main()
