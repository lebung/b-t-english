"""Imports VOA Learning English "Let's Learn English" (Levels 1 and 2) into src/content/packs/voa-lle/.

  python -I scripts/import_voa.py <crawl dir>

<crawl dir> holds crawl.json (per lesson: level, n, title, url, media with every quality's URL and size) and
pages/L<level>_lesson_<n>.html (the saved lesson pages). See docs/ENGLISH_DATA.md.

VOA Learning English texts, audio and video are in the public domain (learningenglish.voanews.com/p/6861.html):
"You are allowed to reprint them for educational and commercial purposes, with credit to
learningenglish.voanews.com." Material from news agencies (AP, Reuters, AFP) is excluded; so is third-party music:
Level 2 Lesson 23 quotes copyrighted song lyrics and is left out.

Output: lessons.json (title, page URL, the conversation transcript line by line, key words with Vietnamese meanings
from the cefr-vocab pack, and media URLs: main video in two qualities, conversation MP3, extra videos) and pack.json.
Media are not bundled: the app plays them from VOA's servers.
"""

import hashlib
import json
import os
import re
import sys
from datetime import date
from html import unescape
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "src", "content", "packs", "voa-lle")
EXCLUDED = {(2, 23): "quotes copyrighted song lyrics"}
BLOCK = {"div", "p", "br", "li", "h2", "h3", "h4", "tr"}
STOP = set(
    "a an the and or but if of to in on at for with from by as is are was were be been am i you he she it we they me "
    "him her us them my your his its our their this that these those there here what who how when where why do does "
    "did have has had not no yes so very too also just can will would could should shall may might must ok okay oh "
    "hi hello bye goodbye mr mrs ms".split()
)


class Text(HTMLParser):
    """Text of an HTML fragment, one line per block element, without embedded players; keeps <strong> words."""

    def __init__(self):
        super().__init__()
        self.lines, self.cur, self.skip, self.strong, self.bold = [], [], 0, False, []

    def handle_starttag(self, tag, attrs):
        cls = dict(attrs).get("class") or ""
        if self.skip or "wsw__embed" in cls or tag in ("script", "style", "audio", "video"):
            if tag not in ("br", "img", "source", "input", "meta", "link"):
                self.skip += 1
            return
        if tag in BLOCK:
            self.flush()
        if tag in ("strong", "b"):
            self.strong = True

    def handle_endtag(self, tag):
        if self.skip:
            if tag not in ("br", "img", "source", "input", "meta", "link"):
                self.skip -= 1
            return
        if tag in BLOCK:
            self.flush()
        if tag in ("strong", "b"):
            self.strong = False

    def handle_data(self, data):
        if self.skip:
            return
        self.cur.append(data)
        if self.strong and data.strip():
            self.bold.append(data.strip())

    def flush(self):
        t = re.sub(r"\s+", " ", "".join(self.cur)).strip()
        if t:
            self.lines.append(t)
        self.cur = []


def section(html, name):
    """HTML between the <h2> whose text is `name` (tags and spaces inside the heading ignored) and the next <h2."""
    for m in re.finditer(r"<h2[^>]*>(.*?)</h2>", html, re.S | re.I):
        text = re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", "", m.group(1)))).strip()
        if text.lower() == name.lower():
            nxt = html.find("<h2", m.end())
            return html[m.end() : nxt if nxt >= 0 else len(html)]
    return ""


def transcript(html):
    part = section(html, "Conversation")
    p = Text()
    p.feed(part)
    p.flush()
    out = []
    for line in p.lines:
        # Non-breaking spaces become spaces; zero-width characters from the page are dropped.
        line = re.sub(r"[​‌‍⁠﻿]", "", unescape(line).replace(" ", " ")).strip()
        if not line or re.match(r"^(Listening Quiz|Learning Strategy|Speaking|Pronunciation|Writing|Test Yourself)\b", line, re.I):
            continue
        m = re.match(r"^([A-Z][A-Za-z.' ]{1,24}):\s*(.+)$", line)
        if m:
            out.append({"speaker": m.group(1).strip(), "text": m.group(2).strip()})
        elif out and not re.search(r"(learningenglish|voanews|VOA Learning English|Click|copyright)", line, re.I):
            out.append({"speaker": "", "text": line})
    # A trailing credit / sign-off without a speaker is not part of the dialogue.
    while out and not out[-1]["speaker"] and len(out[-1]["text"]) < 3:
        out.pop()
    return out, p.bold


def pick(downloads, prefer):
    """(url, size MB, label) for the first quality in `prefer` that exists, the URL without download/cache params."""
    items = []
    for url, label in downloads:
        q = label.split("|")[0].strip()
        size = re.search(r"([\d.]+)\s*MB", label)
        items.append((re.sub(r"\?.*$", "", url), q, float(size.group(1)) if size else None))
    for want in prefer:
        for url, q, size in items:
            if q == want:
                return {"url": url, "quality": q, "mb": size}
    return {"url": items[0][0], "quality": items[0][1], "mb": items[0][2]} if items else None


def main():
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(1)
    d = sys.argv[1]
    crawl = json.load(open(os.path.join(d, "crawl.json"), encoding="utf-8"))
    words = json.load(open(os.path.join(ROOT, "src", "content", "packs", "cefr-vocab", "words.json"), encoding="utf-8"))["words"]
    by_word = {}
    for w in words:
        for k in [w["w"], *w.get("variants", [])]:
            by_word.setdefault(k.lower(), w)

    lessons, skipped = [], []
    for item in crawl:
        if item.get("kind") != "lesson":
            continue
        key = (item["level"], item["n"])
        if key in EXCLUDED:
            skipped.append(f"L{key[0]} lesson {key[1]}: {EXCLUDED[key]}")
            continue
        page = os.path.join(d, "pages", f"L{item['level']}_lesson_{item['n']}.html")
        html = open(page, encoding="utf-8").read()
        lines, bold = transcript(html)
        videos = [m for m in item.get("media", []) if m["kind"] == "video"]
        audios = [m for m in item.get("media", []) if m["kind"] == "audio"]
        main = next((v for v in videos if "lesson" in v["title"].lower() and "practice" not in v["title"].lower() and "pronunciation" not in v["title"].lower()), videos[0] if videos else None)
        extra = [v for v in videos if v is not main and "blooper" not in v["title"].lower()]
        media = {}
        if main:
            media["video"] = pick(main["downloads"], ["240p", "270p"])
            media["videoHq"] = pick(main["downloads"], ["360p", "480p"])
        if audios:
            media["audio"] = pick(audios[0]["downloads"], ["64 kbps", "128 kbps"])
        media["extra"] = [
            {"title": unescape(v["title"]), **(pick(v["downloads"], ["270p", "240p", "360p"]) or {})} for v in extra
        ]
        # Key words: the lesson's bold words (Level 2), else transcript words of the learner's level that are not
        # among the most common ones; Vietnamese meanings come from the cefr-vocab pack.
        text = " ".join(l["text"] for l in lines)
        tokens = [t.lower() for t in re.findall(r"[A-Za-z][A-Za-z'-]+", text)]
        cand = [b.lower().strip(".,!?") for b in bold] if item["level"] == 2 and bold else []
        if not cand:
            seen = set()
            for t in tokens:
                w = by_word.get(t)
                if t in STOP or t in seen or not w or not w["vi"]:
                    continue
                seen.add(t)
                if w["cefr"] in ("A1", "A2", "B1") and (w.get("rank") or 9999) > 250:
                    cand.append(t)
        key_words = []
        for c in cand:
            w = by_word.get(c)
            if w and w["vi"] and all(k["word"] != w["w"] for k in key_words):
                key_words.append({"word": w["w"], "cefr": w["cefr"], "vi": w["vi"][0], **({"ipa": w["ipa"]} if w.get("ipa") else {})})
            if len(key_words) >= 12:
                break
        lessons.append(
            {
                "id": f"voa-l{item['level']}-{item['n']:02d}",
                "level": item["level"],
                "n": item["n"],
                "cefr": "A1" if item["level"] == 1 else "A2",
                "title": unescape(item["title"]),
                "url": item["url"],
                "transcript": lines,
                "keyWords": key_words,
                "media": media,
            }
        )

    lessons.sort(key=lambda x: (x["level"], x["n"]))
    os.makedirs(OUT, exist_ok=True)
    body = json.dumps({"lessons": lessons}, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(OUT, "lessons.json"), "w", encoding="utf-8", newline="\n") as f:
        f.write(body + "\n")
    meta = {
        "id": "voa-lle",
        "name": "VOA Learning English - Let's Learn English (Levels 1-2)",
        "version": "1.0.0",
        "license": "Public-Domain",
        "source": "https://learningenglish.voanews.com/p/5644.html",
        "commit": "n/a",
        "copyright": "Voice of America (public domain)",
        "attribution": (
            "Lessons, transcripts, audio and video: VOA Learning English, Let's Learn English Levels 1 and 2 "
            "(learningenglish.voanews.com), public domain. Key-word meanings: B&T English cefr-vocab pack "
            "(CC BY-SA 4.0). Media are streamed from VOA's servers, not bundled."
        ),
        "files": ["lessons.json"],
        "content_sha256": hashlib.sha256(body.encode("utf-8")).hexdigest(),
        "converted_at": date.today().isoformat(),
    }
    with open(os.path.join(OUT, "pack.json"), "w", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
    no_tr = [l["id"] for l in lessons if len(l["transcript"]) < 4]
    print(f"{len(lessons)} lessons ({sum(l['level'] == 1 for l in lessons)} L1, {sum(l['level'] == 2 for l in lessons)} L2), {len(body) / 1024:.0f} KB")
    print("skipped:", skipped)
    print("short transcripts:", no_tr)


if __name__ == "__main__":
    main()
