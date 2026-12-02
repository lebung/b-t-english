# Third-Party Notices

B&T English includes or adapts material from the open-source projects listed below. Each is distributed under
the MIT License; the full license text with the original copyright line is reproduced for every project.
Material converted into content packs lives in `src/content/packs/<pack-id>/`, and each pack carries a `pack.json`
with its source URL, commit, copyright and attribution.

Original B&T English additions (for example the Vietnamese `viNote` explanations in the Cadence pack) are not part
of the upstream projects.

---

## Sprigo

- **Project:** Sprigo
- **URL:** https://github.com/ozerozdas/sprigo
- **Commit:** `b89aba5cd57c89e1ff7be623f7941930c409a8dd`
- **License:** MIT
- **What B&T English uses:** the English course syllabus (`courses/en.yml`): CEFR levels A1–C2, units, lesson
  (step) titles and descriptions, vocabulary lists, grammar patterns, activity types and level checkpoints. It is
  converted by `scripts/convert_sprigo_syllabus.py` into `src/content/packs/sprigo-en-syllabus/`. Prompts and
  schemas may be ported later (see `docs/OSS_RESEARCH.md` §3.1).

```
MIT License

Copyright (c) 2026 Mehmet Özer Özdaş

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## Cadence

- **Project:** Cadence
- **URL:** https://github.com/pstepanovum/Cadence
- **Commit:** `9d94329239892032a343a1d3e64b60b08419d867`
- **License:** MIT
- **What B&T English uses:**
  - Data, converted by `scripts/convert_cadence_pronunciation.py` into `src/content/packs/cadence-pronunciation/`:
    the phoneme catalog (`src/backend/data/phoneme_catalog.json`), practice words with IPA
    (`src/backend/data/practice_targets.json`), the 10 pronunciation modules with their lessons and words
    (`supabase/modules.sql`) and the 10 scripted conversation scenarios (`src/lib/conversation.ts`).
  - Algorithm: the Levenshtein phoneme alignment from `src/backend/ai-engine/phoneme_scorer.py`, rewritten in
    TypeScript in `src/core/phonemes.ts`.
  - Not used: the Python speech engine, models, Supabase backend, Stripe integration and any audio.

```
MIT License

Copyright (c) 2026 Pavel Stepanov

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## VocabReader

- **Project:** VocabReader
- **URL:** https://github.com/highsunday/VocabReader
- **Commit:** `39de8ec99a56f88c9594a1e2957e199baf311cc0`
- **License:** MIT
- **What B&T English uses:** planned port of the vocabulary-review and reading-comprehension prompt
  specifications (`.agents/skills/*/SKILL.md`) into the B&T English prompt library, and later an EPUB import
  feature modelled on its importer (see `docs/OSS_RESEARCH.md` §3.2). This notice is kept so that any ported
  material is covered.

```
MIT License

Copyright (c) 2026 highsunday

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## ts-fsrs

- **Project:** ts-fsrs (Open Spaced Repetition)
- **URL:** https://github.com/open-spaced-repetition/ts-fsrs
- **Version:** 6.0.0 (npm package `ts-fsrs`, dependency `^6.0.0`)
- **License:** MIT
- **What B&T English uses:** the FSRS spaced-repetition scheduler, used as a library by `src/core/srs.ts`.

```
MIT License

Copyright (c) 2026 Open Spaced Repetition

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## Exercism Java track

- **Project:** Exercism – Java track
- **URL:** https://github.com/exercism/java
- **Commit:** `eab1ea8bcd80e41823ca161ac38905530f6d92fd`
- **License:** MIT
- **What B&T English uses:** the programming mode's course: the concept list and its prerequisite graph, every
  active concept exercise (introduction, instructions, hints, starter files, JUnit tests and test helpers,
  reference solutions), and the practice exercises (instructions, difficulty, starter files, JUnit tests and
  example solutions). Imported by `scripts/import-exercism.cjs` into `src/modules/code/content/`. The
  reference solutions also provide the placement questions. The Vietnamese translations
  (`exercism-java.vi.json`, `exercism-java-practice.vi.json`) are a B&T English addition.

```
MIT License

Copyright (c) 2021 Exercism

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## Open data in the CEFR vocabulary pack

The pack `src/content/packs/cefr-vocab/` is compiled by `scripts/build_cefr_vocab.py` from the sources below and is
distributed under **CC BY-SA 4.0** (some sources are ShareAlike). See `docs/ENGLISH_DATA.md`.

- **CEFR-J Wordlist Version 1.5** – compiled by Yukio Tono, Tokyo University of Foreign Studies
  (https://github.com/openlanguageprofiles/olp-en-cefrj). Free for research and commercial use with citation.
  Used for the A1–B2 level of each word.
- **Octanove Vocabulary Profile C1/C2 1.0** – Octanove Labs, CC BY-SA 4.0 (same repository). C1–C2 levels.
- **New General Service List (NGSL) 1.2** – Browne, C., Culligan, B. & Phillips, J., CC BY-SA 4.0
  (https://www.newgeneralservicelist.com). Frequency rank.
- **Vietnamese Wiktionary** – Wiktionary contributors, CC BY-SA 3.0 and GFDL (https://vi.wiktionary.org), extracted by
  Wiktextract / kaikki.org (Tatu Ylonen, "Wiktextract: Wiktionary as Machine-Readable Structured Data", LREC 2022).
  Vietnamese meanings and IPA; the everyday meanings were selected among the Wiktionary senses
  (`scripts/data/cefr-vocab-picks.json`).
- **Tatoeba** – Tatoeba contributors, CC BY 2.0 FR (https://tatoeba.org), via https://www.manythings.org/anki.
  English–Vietnamese example sentences; every sentence keeps its Tatoeba numbers and contributor names.

---

## VOA Learning English – Let's Learn English

- **Source:** https://learningenglish.voanews.com (Level 1: /p/5644.html, Level 2: /p/6765.html)
- **License:** public domain. VOA: "Learning English texts, MP3s, photos and videos are in the public domain. You are
  allowed to reprint them for educational and commercial purposes, with credit to learningenglish.voanews.com."
  Material from news agencies (AP, Reuters, AFP) is excluded; none is used.
- **What B&T English uses:** lesson titles and conversation transcripts of Levels 1–2 (`src/content/packs/voa-lle/`,
  imported by `scripts/import_voa.py`). Video and audio are streamed from VOA's servers, not bundled. Level 2 Lesson
  23 is left out because it quotes copyrighted song lyrics. "Voice of America" is VOA's trademark; the app only
  credits the source.

---

## BandReady Core – IELTS-format practice bank

- **Source:** https://github.com/Luxshan2000/ielts-prep (`content/core-en`, commit
  `b0987410f4510d67447daf81fad18f8d31e13c08`), by Luxshan Thavarasa.
- **License:** CC0 1.0 Universal (public domain dedication). Attribution is not required; it is given anyway.
- **What B&T English uses:** Reading passages, Listening scripts, Writing prompts (with chart data and model answers)
  and Speaking cards, converted by `scripts/import-bandready.cjs` into `src/content/packs/ielts-bandready/`.
- This is original practice material in the IELTS format, **not official IELTS test content**. BandReady and B&T
  English are not affiliated with, or endorsed by, British Council, IDP: IELTS Australia or Cambridge University Press
  & Assessment. "IELTS" is their trademark. The band guide and the AI examiner rubrics in the app are B&T English's own
  wording, not the official band descriptors.

---

## ISTQB® Certified Tester Foundation Level v4.0.1 – syllabus extracts

The ISTQB mode bundles short extracts of the ISTQB® CTFL Syllabus v4.0.1 (chapter and section titles, keywords, the
64 Learning Objectives with their K-levels) and of the ISTQB® Exam Structures and Rules v1.2 / Tables v1.21 (number of
questions per Learning Objective group, pass mark, duration), in `src/modules/istqb/content/ctfl-syllabus.json`.
Source: https://istqb.org/certifications/certified-tester-foundation-level-ctfl-v4-0/. Copyright © International
Software Testing Qualifications Board (ISTQB®); extracts for non-commercial use with the source acknowledged, as the
documents permit. ISTQB® is a registered trademark of the International Software Testing Qualifications Board.

The official PDFs and sample exams are **not** redistributed: they stay on the developer's PC (`docs/istqb/official/`,
git-ignored). Sample exam questions reach the app only when a learner imports them from their own copy; they are kept
on that PC. The bundled practice questions are original B&T content or adapted open-source questions (below), not
ISTQB questions.

## ISTQB® Glossary – CTFL keywords (CC BY 4.0)

`src/modules/istqb/content/glossary.json` contains the 97 keywords of the CTFL v4.0.1 syllabus with their English
definitions, synonyms, see-also links and cited sources, unchanged, from the ISTQB® Glossary v4.8.2
(https://glossary.istqb.org, retrieved 2026-12-02). © International Software Testing Qualifications Board (ISTQB®).
Licensed under the Creative Commons Attribution 4.0 International licence
(https://creativecommons.org/licenses/by/4.0/). The Vietnamese term, explanation, example and "easy to confuse" notes
beside each definition are B&T English's own additions and are not part of the ISTQB Glossary.

## Open-source ISTQB practice questions and concept notes (MIT)

`src/modules/istqb/content/open-bank.json` contains practice questions adapted from the three repositories below:
English stem and options kept (light edits are listed per question in `adapted`), answer keys checked against the
CTFL v4.0.1 syllabus and by a blind re-solve, questions that were outdated, ambiguous or overlapping the official
sample exams removed, Vietnamese explanations written by B&T. Each question names its source repository in the app.
Some lessons in `src/modules/istqb/content/lessons.json` are adapted from the concept notes of
ayazhamiya/istqb-ctfl-practice-exam (each lesson shows its origin).

- https://github.com/ayazhamiya/istqb-ctfl-practice-exam – Copyright (c) 2026 CTFL Practice Exam contributors
- https://github.com/darekwojciechowski/istqb-foundation-4-study-lab – Copyright (c) 2026 Darek Wojciechowski and
  contributors
- https://github.com/mightyman007/test-engineer-track – Copyright (c) 2026 Test Engineer Track contributors

All three are released under the MIT License:

```
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## LanguageTool (downloaded on request, not bundled)

- **Project:** LanguageTool 6.6, https://languagetool.org – **LGPL-2.1**.
- The offline grammar check in Writing downloads the unmodified official package
  (https://languagetool.org/download/LanguageTool-6.6.zip, SHA-256 pinned in
  `src/modules/writing/main/languagetool.ts`) into the user's profile and runs it as a local server. Its license
  texts (`COPYING.txt`, `third-party-licenses/`) come with that package; the English spelling data (SCOWL, Kevin
  Atkinson) is under its own permissive license.

---

## Projects consulted for ideas only

The following projects were reviewed for product and UX ideas. **No code, data, text or media was copied** from
them, because their licenses do not permit reuse in B&T English. Any related features are independent
implementations written for B&T English.

- **EchoType** (https://github.com/bill-gx114/echotype): no license file, so all rights are reserved by the author.
  Ideas only (three-stage dictation listening, retrying missed sentences, lenient scoring mode).
- **ThirtyTutors** (https://github.com/wiss84/thirtytutors): PolyForm Noncommercial License 1.0.0, which forbids
  commercial use. Ideas only (real-time voice tutor flow, rolling learner memory, correct-and-repeat drills).
- **Babblr** (https://github.com/pkuppens/babblr): AGPL-3.0 or a commercial license; copying would require
  releasing B&T English under the AGPL. Ideas only (CEFR-based tutor constraints, structured error feedback).

---

## Libraries bundled in the application

The installed application ships the following open-source libraries (unmodified). Each is used under its own
license; full license texts are included in each package's `LICENSE` file and are available from the project pages.

| Library                         | Version | License                                                                                     | Used for                     |
| ------------------------------- | ------- | ------------------------------------------------------------------------------------------- | ---------------------------- |
| Electron (Chromium, Node.js)    | 44.10.2 | MIT (Chromium: BSD-3-Clause and others, see `LICENSES.chromium.html` in the install folder) | Desktop runtime              |
| React, React DOM                | 19.3.1  | MIT                                                                                         | User interface               |
| React Router                    | 7.18.5  | MIT                                                                                         | Navigation                   |
| Framer Motion                   | 12.43.0 | MIT                                                                                         | Animations                   |
| Lucide React                    | 1.68.0  | ISC                                                                                         | Icons                        |
| Zustand                         | 5.0.16  | MIT                                                                                         | UI state                     |
| Zod                             | 4.6.7   | MIT                                                                                         | Data validation              |
| sql.js                          | 1.15.2  | MIT (SQLite: public domain)                                                                 | Local database               |
| ts-fsrs                         | 6.0.0   | MIT                                                                                         | Spaced-repetition scheduling |
| @open-spaced-repetition/srs-kit | 1.0.0   | BSD-3-Clause                                                                                | Dependency of ts-fsrs        |
| Monaco Editor                   | 0.57.0  | MIT                                                                                         | Code editor (programming)    |
| JUnit Platform Console          | 1.10.0  | EPL-2.0                                                                                     | Grading Java exercises       |
| AssertJ                         | 3.25.1  | Apache-2.0                                                                                  | Grading Java exercises       |
| Byte Buddy                      | 1.14.11 | Apache-2.0                                                                                  | Dependency of AssertJ        |

The programming mode runs Java with a JDK already installed on the PC, or downloads Eclipse Temurin (OpenJDK,
GPL-2.0 with the Classpath Exception) from Adoptium on the learner's request. The JDK is not part of the installer.

The interface uses the Windows system typeface Segoe UI Variable; no font files are bundled.
