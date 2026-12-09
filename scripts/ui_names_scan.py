# Quét tên cấm theo bảng 4.7 (tên gọi) của docs/ux-upgrade/PLAN.md, theo từng chế độ, cho cả hai ngôn ngữ.
# Khớp nguyên từ (Unicode) trong chuỗi TS/TSX và chữ JSX; bỏ qua src/content/**, data/**, test và chú thích.
# Danh sách cho phép: scripts/ui_allowlist.json, counter "names", match = regex trên tên cấm.
# Dùng: python -I -X utf8 scripts/ui_names_scan.py [--root <repo>] [--json] [--all]
import argparse
import collections
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True  # không để lại __pycache__
sys.path.insert(0, HERE)
from ui_census import allowed, is_test, load_allowlist, strip_comments  # noqa: E402

# (chế độ, tên cấm, ngôn ngữ áp dụng: vi | en | both, khái niệm ở bảng 4.7)
# Chế độ "all" áp cho mọi file. Tên ghi "(trong giao diện tiếng Việt)" chỉ xét chuỗi tiếng Việt.
BANNED = [
    ("all", "Tổng quan", "vi", "Trang đầu của mỗi chế độ → Hôm nay"),
    ("all", "Dashboard", "both", "Trang đầu của mỗi chế độ → Hôm nay / Today"),
    ("all", "Overview", "both", "Trang đầu của mỗi chế độ → Hôm nay / Today"),
    ("english", "Lộ trình học", "vi", "Trang /journey → Hành trình"),
    ("english", "Lộ trình & khóa học", "vi", "Trang /journey → Hành trình"),
    ("english", "Lộ trình 12 tuần", "vi", "Kế hoạch dài hạn → Kế hoạch 12 tuần"),
    ("english", "Lộ trình khóa học", "vi", "Giáo trình A1–C2 → Giáo trình"),
    ("english", "Khóa học", "vi", "Giáo trình A1–C2 → Giáo trình"),
    ("english", "Level", "vi", "Trình độ / Cấp (trong giao diện tiếng Việt)"),
    ("english", "due words", "both", "Thẻ cần ôn → thẻ cần ôn / cards due"),
    ("english", "thẻ đến hạn", "vi", "Thẻ cần ôn → thẻ cần ôn"),
    ("english", "Rạp phim", "vi", "Truyện tương tác"),
    ("english", "Phim ngắn", "vi", "Truyện tương tác"),
    ("english", "HẾT PHIM", "vi", "Truyện tương tác"),
    ("english", "Cinema Mode", "both", "Truyện tương tác / Interactive stories"),
    ("english", "AI Coach", "vi", "Huấn luyện AI (trong giao diện tiếng Việt)"),
    ("english", "Báo cáo AI", "vi", "Huấn luyện AI › Báo cáo"),
    ("english", "VOA Let's Learn English", "both", "Khóa video VOA (làm tên mục)"),
    ("english", "Thống kê", "vi", "Trang tiến độ → Tiến độ (làm tên tab)"),
    ("istqb", "Thi thử", "vi", "Trang /istqb → Hôm nay"),
    ("istqb", "Mock exams", "both", "Trang /istqb → Today"),
    ("istqb", "Lộ trình học", "vi", "Trang /istqb/learn → Bài học"),
    ("istqb", "Báo cáo AI", "vi", "Báo cáo AI của một bài làm → Báo cáo đánh giá"),
    ("code", "Lộ trình Java", "vi", "Trang /code → Hôm nay; khóa học → Khóa Java"),
    ("code", "Bài học", "vi", "Tab /code/learn → Bài OCP (làm tên tab)"),
    ("all", "Offline", "vi", "Mất mạng → Ngoại tuyến (trong giao diện tiếng Việt)"),
    ("all", "Lingua Quest", "both", "Thương hiệu → B&T English"),
    ("all", "khoá", "vi", "Chính tả → khóa"),
    ("all", "xoá", "vi", "Chính tả → xóa"),
    ("all", "hoá", "vi", "Chính tả → hóa"),
    ("all", "tuỳ", "vi", "Chính tả → tùy"),
    ("all", "hoà", "vi", "Chính tả → hòa"),
]
# Khoảng ôn viết tắt (1m, 6m, 10m, 8d) trong chữ hiển thị
INTERVAL = ("all", r"\d{1,3}[md]", "both", "Khoảng ôn → 1 phút, 8 ngày / 1 min, 8 days")

VI_CHARS = re.compile(r"[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]", re.I)
RE_LIT = re.compile(r"'((?:[^'\\\n]|\\.)*)'|\"((?:[^\"\\\n]|\\.)*)\"|`((?:[^`\\\n]|\\.)*)`")
RE_JSX_TEXT = re.compile(r">([^<>{}=;]*[^\W\d_][^<>{}=;]*)<")
# Màn điện thoại ở gốc screens/ chỉ thuộc Tiếng Anh
PHONE_ENGLISH = {"web/src/screens/LearnHub.tsx", "web/src/screens/Review.tsx", "web/src/screens/Stats.tsx"}
SPELL = {"khoá", "xoá", "hoá", "tuỳ", "hoà"}
SKIP_DIRS = ("src/content/", "data/", "web/src/content/")


def mode_of(rel):
    """Chế độ của file theo đường dẫn; khung app và phần dùng chung chỉ xét tên chung."""
    m = re.match(r"src/modules/([^/]+)/", rel)
    if m:
        mod = m.group(1)
        return mod if mod in ("istqb", "code") else "english"
    if rel.startswith("web/src/screens/istqb/") or rel.startswith("web/src/lib/istqb"):
        return "istqb"
    if rel.startswith("web/src/screens/code/") or rel.startswith("web/src/lib/code"):
        return "code"
    if rel.startswith("web/src/screens/en/") or rel in PHONE_ENGLISH:
        return "english"
    return "shared"


def scan_roots(root):
    roots = [os.path.join(root, "src", "renderer", "src"), os.path.join(root, "web", "src"), os.path.join(root, "src", "shared")]
    mods = os.path.join(root, "src", "modules")
    if os.path.isdir(mods):
        for m in sorted(os.listdir(mods)):
            r = os.path.join(mods, m, "renderer")
            if os.path.isdir(r):
                roots.append(r)
    return roots


def class_like(text):
    # Chuỗi toàn class Tailwind hay đường dẫn: bỏ qua
    toks = text.split()
    return bool(toks) and all(re.fullmatch(r"[!\w:/\[\].%#&()-]+", t) and ("-" in t or ":" in t or "/" in t) for t in toks)


def pieces(s):
    """Trả (vị trí, chữ, ngôn ngữ) cho chuỗi và chữ JSX. Ngôn ngữ: vi | en | ?"""
    out = []
    for m in RE_LIT.finditer(s):
        text = m.group(1) if m.group(1) is not None else (m.group(2) if m.group(2) is not None else m.group(3))
        if not text or class_like(text):
            continue
        before = s[max(0, m.start() - 40) : m.start()]
        lang = "?"
        if re.search(r"\bvi\s*:\s*$", before):
            lang = "vi"
        elif re.search(r"\ben\s*:\s*$", before):
            lang = "en"
        elif re.search(r"\bL\(\s*$", before):
            lang = "en"  # L('en', 'vi')
        elif re.search(r"\bL\(\s*(['\"`])(?:(?!\1).)*\1\s*,\s*$", before, flags=re.S):
            lang = "vi"
        out.append((m.start(), text, lang))
    for m in RE_JSX_TEXT.finditer(s):
        text = m.group(1).strip()
        if text and not class_like(text):
            out.append((m.start(1), text, "?"))
    return out


def lang_of(text, lang):
    if lang != "?":
        return lang
    return "vi" if VI_CHARS.search(text) else "en?"


def norm_spelling(t):
    # So tên cấm không phụ thuộc kiểu bỏ dấu (khoá = khóa)
    for a, b in (("oá", "óa"), ("Oá", "Óa"), ("oà", "òa"), ("uỳ", "ùy"), ("oạ", "ọa"), ("oả", "ỏa")):
        t = t.replace(a, b)
    return t


def word_re(name):
    return re.compile(r"(?<![\w])" + re.escape(name) + r"(?![\w])", re.I if name.islower() else 0)


def scan(root, allow_path, include_all=False):
    allow = load_allowlist(allow_path)
    rules = [(mode, name, lang, why, word_re(name)) for mode, name, lang, why in BANNED]
    rules.append((INTERVAL[0], "1m/6m/8d", INTERVAL[2], INTERVAL[3], re.compile(r"(?<![\w.#-])(?<!\dh )" + INTERVAL[1] + r"(?![\w-])")))
    seen = set()
    hits = []
    for base in scan_roots(root):
        for d, subdirs, fs in os.walk(base):
            subdirs[:] = [x for x in subdirs if x not in ("node_modules", "dist")]
            for f in fs:
                if not f.endswith((".ts", ".tsx")):
                    continue
                p = os.path.join(d, f)
                rel = os.path.relpath(p, root).replace(os.sep, "/")
                if rel in seen or is_test(rel) or rel.startswith(SKIP_DIRS) or "/content/" in rel:
                    continue
                seen.add(rel)
                with open(p, encoding="utf-8") as fh:
                    s = strip_comments(fh.read())
                mode = mode_of(rel)
                for pos, text, lang in pieces(s):
                    l = lang_of(text, lang)
                    if text.strip() in ("2d", "3d"):
                        continue  # getContext('2d'), không phải khoảng ôn
                    for rmode, name, rlang, why, rx in rules:
                        if rmode not in ("all", mode):
                            continue
                        # luật "vi" chỉ xét chuỗi tiếng Việt; "en?" là chuỗi không dấu chưa rõ ngôn ngữ
                        if rlang == "vi" and l != "vi":
                            continue
                        hay = text if name in SPELL else norm_spelling(text)
                        for mm in rx.finditer(hay):
                            line = s.count("\n", 0, pos) + 1
                            hits.append({
                                "file": rel, "line": line, "mode": mode, "name": name, "found": mm.group(0),
                                "lang": l, "concept": why, "text": text.strip()[:100],
                                "allowed": allowed(allow, rel, "names", mm.group(0)),
                            })
    return hits


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", default=os.path.dirname(HERE))
    ap.add_argument("--allowlist", default=os.path.join(HERE, "ui_allowlist.json"))
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--all", action="store_true", help="in cả chỗ đã có trong danh sách cho phép")
    a = ap.parse_args()
    hits = scan(a.root, a.allowlist)
    outside = [h for h in hits if not h["allowed"]]
    by_file = collections.Counter(h["file"] for h in outside)
    by_name = collections.Counter(h["name"] for h in outside)
    if a.json:
        json.dump({
            "total": len(hits), "outside": len(outside), "byFile": dict(by_file.most_common()),
            "byName": dict(by_name.most_common()), "hits": hits if a.all else outside,
        }, sys.stdout, ensure_ascii=False, indent=1)
        return
    cur = None
    for h in sorted(hits if a.all else outside, key=lambda h: (h["file"], h["line"])):
        if h["file"] != cur:
            cur = h["file"]
            print(f"\n{cur}  ({by_file.get(cur, 0)} chỗ, chế độ {h['mode']})")
        mark = "  [cho phép]" if h["allowed"] else ""
        print(f"  {h['line']:5d}  {h['found']!r:24} {h['lang']:3}  «{h['text']}»{mark}")
    print("\nTheo tên cấm: " + ", ".join(f"{k} {v}" for k, v in by_name.most_common()))
    print(f"Tổng: {len(hits)} chỗ, {len(outside)} chỗ ngoài danh sách cho phép, {len(by_file)} file")


if __name__ == "__main__":
    main()
