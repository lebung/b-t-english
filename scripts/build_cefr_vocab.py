"""Builds the CEFR vocabulary pack (src/content/packs/cefr-vocab/) from open data.

  python -I scripts/build_cefr_vocab.py <data dir>

<data dir> must contain (see docs/ENGLISH_DATA.md for the download links):
  olp-en-cefrj/cefrj-vocabulary-profile-1.5.csv        CEFR-J A1-B2 (free incl. commercial, cite)   levels
  olp-en-cefrj/octanove-vocabulary-profile-c1c2-1.0.csv Octanove C1-C2 (CC BY-SA 4.0)              levels
  ngsl/NGSL_12_stats.csv                                NGSL 1.2 (CC BY-SA 4.0)                     frequency rank
  vi-wiktionary-en.clean.json                           Vietnamese Wiktionary via kaikki.org        Vietnamese meanings, IPA
                                                        (CC BY-SA 3.0 / GFDL), cleaned
  vie.txt                                               ManyThings vie-eng (Tatoeba, CC BY 2.0 FR)  example sentences

Output: words.json (one entry per headword: level, parts of speech, frequency rank, IPA, up to three short Vietnamese
meanings, up to two example sentence pairs with their Tatoeba credit) and pack.json (sources, licenses, sha256).
The pack as a whole is CC BY-SA 4.0 because it is derived from ShareAlike sources.
"""

import csv
import hashlib
import json
import os
import re
import sys
from datetime import date

LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "src", "content", "packs", "cefr-vocab")

POS_MAP = {
    "noun": "noun",
    "verb": "verb",
    "be-verb": "verb",
    "do-verb": "verb",
    "have-verb": "verb",
    "modal verb": "verb",
    "adjective": "adj",
    "adverb": "adv",
    "preposition": "prep",
    "pronoun": "pron",
    "determiner": "det",
    "conjunction": "conj",
    "interjection": "intj",
    "number": "num",
    "infinitive-to": "particle",
}
# Part-of-speech labels used in the Vietnamese Wiktionary extract → ours.
WIKI_POS = {
    "noun": "noun",
    "verb": "verb",
    "adj": "adj",
    "adv": "adv",
    "prep": "prep",
    "pron": "pron",
    "det": "det",
    "article": "det",
    "conj": "conj",
    "intj": "intj",
    "num": "num",
    "particle": "particle",
}


def read_levels(path, level_col="CEFR"):
    out = []
    with open(path, encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            level = (row.get(level_col) or "").strip().upper()
            if level not in LEVELS:
                continue
            variants = [v.strip() for v in (row.get("headword") or "").split("/") if v.strip()]
            if not variants:
                continue
            pos = POS_MAP.get((row.get("pos") or "").strip().lower(), (row.get("pos") or "").strip().lower() or "other")
            out.append((variants, pos, level))
    return out


def short_gloss(g):
    """A learner-sized meaning: the first clause, at most two comma-separated parts, 60 characters."""
    g = re.sub(r"\s+", " ", g).strip().strip(".;: ")
    g = g.split(";")[0].strip()
    parts = [p.strip() for p in g.split(",") if p.strip()]
    s = ", ".join(parts[:2])
    if len(s) > 60:
        s = s[:60].rsplit(" ", 1)[0].rstrip(",;: ")
    return s


def balanced(s):
    """Closes a bracket the shortening left open ("Bờ (sông, hồ" → "Bờ (sông, hồ)") and drops stray closers."""
    out, depth = [], 0
    for ch in s:
        if ch == ")" and depth == 0:
            continue
        depth += 1 if ch == "(" else -1 if ch == ")" else 0
        out.append(ch)
    return ("".join(out) + ")" * depth).strip()


def pick_glosses(entries, pos_wanted):
    """Up to three distinct short meanings, the senses of the wanted parts of speech first."""
    ranked = sorted(entries, key=lambda e: 0 if WIKI_POS.get(e.get("pos"), e.get("pos")) in pos_wanted else 1)
    out = []
    for e in ranked:
        for g in e.get("glosses", []):
            s = short_gloss(g)
            if s and s.lower() not in (x.lower() for x in out) and re.search(r"[^\x00-\x7f]|[a-z]", s):
                out.append(s)
            if len(out) >= 3:
                return out
    return out


def main():
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(1)
    d = sys.argv[1]
    rows = read_levels(os.path.join(d, "olp-en-cefrj", "cefrj-vocabulary-profile-1.5.csv"))
    rows += read_levels(os.path.join(d, "olp-en-cefrj", "octanove-vocabulary-profile-c1c2-1.0.csv"))

    words = {}
    for variants, pos, level in rows:
        head = variants[0].lower()
        w = words.setdefault(head, {"w": variants[0], "variants": [], "pos": [], "cefr": level})
        for v in variants[1:]:
            if v.lower() != head and v not in w["variants"]:
                w["variants"].append(v)
        if pos not in w["pos"]:
            w["pos"].append(pos)
        if LEVELS.index(level) < LEVELS.index(w["cefr"]):
            w["cefr"] = level  # the most basic use decides when the word is taught

    rank = {}
    with open(os.path.join(d, "ngsl", "NGSL_12_stats.csv"), encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            rank[row["Lemma"].strip().lower()] = int(row["SFI Rank"])

    with open(os.path.join(d, "vi-wiktionary-en.clean.json"), encoding="utf-8") as f:
        wiki = json.load(f)
    # Curated choice of the everyday meanings among the Wiktionary senses (scripts/data/cefr-vocab-picks.json):
    # Wiktionary lists senses historically, so its first sense is often rare. A word mapped to [] had no correct
    # everyday meaning among the candidates and gets none.
    picks_path = os.path.join(ROOT, "scripts", "data", "cefr-vocab-picks.json")
    picks = {}
    if os.path.exists(picks_path):
        with open(picks_path, encoding="utf-8") as f:
            picks = json.load(f)
    wiki_lower = {}
    for k, v in wiki.items():
        wiki_lower.setdefault(k.lower(), v)

    # Example sentences: index English tokens → pair numbers.
    pairs = []
    with open(os.path.join(d, "vie.txt"), encoding="utf-8") as f:
        for line in f:
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 3:
                continue
            credit = re.sub(r"^CC-BY 2\.0 \(France\) Attribution: ", "", parts[2]).strip()
            pairs.append((parts[0].strip(), parts[1].strip(), credit))
    index = {}
    for i, (en, _, _) in enumerate(pairs):
        for t in set(re.findall(r"[a-z]+(?:'[a-z]+)?", en.lower())):
            index.setdefault(t, []).append(i)

    def examples(word):
        if " " in word:
            cand = [i for i in index.get(word.split()[0].lower(), []) if re.search(r"\b" + re.escape(word) + r"\b", pairs[i][0], re.I)]
        else:
            cand = index.get(word.lower(), [])
        scored = []
        for i in cand:
            en = pairs[i][0]
            n = len(en.split())
            scored.append(((0 if 4 <= n <= 12 else 1), 1 if "Tom" in en else 0, n, i))
        out, seen = [], set()
        for *_, i in sorted(scored):
            en, vi, credit = pairs[i]
            if en.lower() in seen:
                continue
            seen.add(en.lower())
            out.append({"en": en, "vi": vi, "src": credit})
            if len(out) == 2:
                break
        return out

    result = []
    stats = {lv: {"words": 0, "vi": 0, "ex": 0} for lv in LEVELS}
    for head, w in words.items():
        entries = []
        for key in [head, *[v.lower() for v in w["variants"]]]:
            entries += wiki_lower.get(key, [])
        vi = [balanced(g) for g in (picks[w["w"]] if w["w"] in picks else pick_glosses(entries, set(w["pos"])))]
        ipa = next((e.get("ipa") for e in entries if e.get("ipa")), None)
        item = {"w": w["w"], "cefr": w["cefr"], "pos": w["pos"]}
        if w["variants"]:
            item["variants"] = w["variants"]
        r = rank.get(head)
        if r:
            item["rank"] = r
        if ipa:
            item["ipa"] = ipa
        item["vi"] = vi
        ex = examples(w["w"])
        if ex:
            item["ex"] = ex
        result.append(item)
        st = stats[w["cefr"]]
        st["words"] += 1
        st["vi"] += 1 if vi else 0
        st["ex"] += 1 if ex else 0

    result.sort(key=lambda x: (LEVELS.index(x["cefr"]), x.get("rank", 99999), x["w"].lower()))
    os.makedirs(OUT, exist_ok=True)
    body = json.dumps({"words": result}, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(OUT, "words.json"), "w", encoding="utf-8", newline="\n") as f:
        f.write(body + "\n")
    meta = {
        "id": "cefr-vocab",
        "name": "CEFR vocabulary with Vietnamese meanings (A1-C2)",
        "version": "1.0.0",
        "license": "CC-BY-SA-4.0",
        "source": "https://github.com/openlanguageprofiles/olp-en-cefrj",
        "commit": "n/a",
        "copyright": "CEFR-J Wordlist (c) Tono Laboratory, TUFS; Octanove C1/C2 (c) Octanove Labs; NGSL (c) Browne, Culligan & Phillips; Wiktionary contributors; Tatoeba contributors",
        "attribution": (
            "Levels: CEFR-J Wordlist Version 1.5, compiled by Yukio Tono, Tokyo University of Foreign Studies "
            "(retrieved from http://www.cefr-j.org/download.html) and the Octanove Vocabulary Profile C1/C2 1.0 "
            "(CC BY-SA 4.0). Frequency: New General Service List (NGSL) 1.2 (CC BY-SA 4.0). Vietnamese meanings and IPA: "
            "Vietnamese Wiktionary (vi.wiktionary.org, CC BY-SA 3.0 / GFDL) via kaikki.org (Tatu Ylonen, Wiktextract, "
            "LREC 2022). Example sentences: Tatoeba (tatoeba.org, CC BY 2.0 FR) via www.manythings.org/anki; each "
            "sentence keeps its Tatoeba number and contributors. Compiled for B&T English; this pack is CC BY-SA 4.0."
        ),
        "files": ["words.json"],
        "content_sha256": hashlib.sha256(body.encode("utf-8")).hexdigest(),
        "converted_at": date.today().isoformat(),
    }
    with open(os.path.join(OUT, "pack.json"), "w", encoding="utf-8", newline="\n") as f:
        f.write(json.dumps(meta, ensure_ascii=False, indent=2) + "\n")
    total = sum(s["words"] for s in stats.values())
    print(f"{total} words, {len(body) / 1048576:.1f} MB")
    for lv in LEVELS:
        s = stats[lv]
        print(f"  {lv}: {s['words']:5d} words, {s['vi']:5d} with Vietnamese, {s['ex']:5d} with examples")


if __name__ == "__main__":
    main()
