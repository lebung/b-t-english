# Kiểm tra PLAN.md: mọi phát hiện được gắn đúng một việc; sinh Phụ lục A; xuất findings.json có phase/task.
# Dùng: python plan_check.py <PLAN.md> <all_findings.json> <findings_out.json> [--write]
import json
import re
import sys
from collections import Counter, defaultdict

plan_path, all_path, out_path = sys.argv[1], sys.argv[2], sys.argv[3]
write = "--write" in sys.argv

text = open(plan_path, encoding="utf-8").read()
findings = json.load(open(all_path, encoding="utf-8"))
by_id = {f["id"]: f for f in findings}

PHASE_NAMES = {}
for m in re.finditer(r"^### Giai đoạn (\d) – (.+)$", text, re.M):
    PHASE_NAMES[m.group(1)] = m.group(2).strip()

tasks = []  # (task_id, title, [ids])
cur = None
for line in text.splitlines():
    m = re.match(r"^#### (\d+\.\d+) (.+)$", line)
    if m:
        cur = {"id": m.group(1), "title": m.group(2).strip(), "ids": []}
        tasks.append(cur)
        continue
    if cur is not None and line.startswith("Phát hiện:"):
        cur["ids"] += re.findall(r"\b[dp]-[a-z-]+-\d{2}\b", line)

assign = defaultdict(list)
for t in tasks:
    for i in t["ids"]:
        assign[i].append(t["id"])

unknown = sorted(i for i in assign if i not in by_id)
missing = sorted(i for i in by_id if i not in assign)
dups = {i: v for i, v in assign.items() if len(v) > 1}

print(f"tasks={len(tasks)} assigned={len(assign)} findings={len(by_id)}")
print("unknown:", unknown)
print("missing:", missing)
print("duplicates:", dups)

phase_count = Counter()
phase_sev = defaultdict(Counter)
for i, v in assign.items():
    if i in by_id:
        ph = v[0].split(".")[0]
        phase_count[ph] += 1
        phase_sev[ph][by_id[i]["severity"]] += 1
for ph in sorted(phase_count):
    print(f"GĐ{ph}: {phase_count[ph]} {dict(phase_sev[ph])}")

# Mention check: IDs cited in section 2.3 must exist
sec23 = text.split("### 2.3", 1)[1].split("## 3.", 1)[0]
cited = set(re.findall(r"\b[dp]-[a-z-]+-\d{2}\b", sec23))
print("2.3 cited unknown:", sorted(i for i in cited if i not in by_id))

if write and not (unknown or missing or dups):
    # Appendix A: P0/P1 grouped by task
    title_of = {t["id"]: t["title"] for t in tasks}
    rows = []
    rows.append("| Mã | Mức | Nền tảng | Vấn đề | Việc |")
    rows.append("| --- | --- | --- | --- | --- |")
    sev_order = {"P0": 0, "P1": 1}
    p01 = [f for f in findings if f["severity"] in ("P0", "P1")]
    p01.sort(key=lambda f: (tuple(int(x) for x in assign[f["id"]][0].split(".")), sev_order[f["severity"]], f["id"]))
    plat = {"desktop": "Máy tính", "phone": "Điện thoại", "both": "Cả hai"}
    for f in p01:
        tid = assign[f["id"]][0]
        title = " ".join(f["title"].split()).replace("|", "/")
        rows.append(f"| {f['id']} | {f['severity']} | {plat.get(f['platform'], f['platform'])} | {title} | {tid} {title_of[tid]} |")
    summary = []
    summary.append(f"{len(p01)} phát hiện P0 và P1, xếp theo việc. Toàn bộ {len(findings)} phát hiện (kể cả P2, P3) có trường `phase` và `task` trong `findings.json`.")
    summary.append("")
    block = "\n".join(summary + rows)
    new_text = re.sub(r"<!-- APPENDIX-A:START -->.*?<!-- APPENDIX-A:END -->",
                      "<!-- APPENDIX-A:START -->\n" + block + "\n<!-- APPENDIX-A:END -->", text, flags=re.S)
    open(plan_path, "w", encoding="utf-8", newline="\n").write(new_text)
    # findings.json with phase/task
    out = []
    for f in findings:
        g = dict(f)
        tid = assign[f["id"]][0]
        g["phase"] = int(tid.split(".")[0])
        g["task"] = tid
        out.append(g)
    out.sort(key=lambda f: ({"P0": 0, "P1": 1, "P2": 2, "P3": 3}[f["severity"]], f["phase"], f["task"], f["id"]))
    meta = {
        "about": "Phát hiện của đợt rà soát UX/UI ngày 08/12/2026 cho B&T English (máy tính 1.45.5, điện thoại 1.5.7). "
                 "Mỗi phát hiện có bằng chứng (ảnh theo tên file harness tạo ở GĐ0, dòng mã), đề xuất sửa, và việc trong PLAN.md (phase, task).",
        "counts": dict(Counter(f["severity"] for f in findings)),
        "fields": {
            "id": "d-… máy tính, p-… điện thoại; phần giữa là mảng rà soát",
            "severity": "P0 chặn việc học · P1 khó chịu hằng ngày · P2 chưa chỉn chu · P3 nhỏ",
            "platform": "desktop | phone | both",
            "screens": "màn hình liên quan",
            "evidence": "bằng chứng: đường dẫn ảnh (desktop/…, phone/…, desktop-extra/…, phone-extra/…) hoặc file:dòng",
            "userImpact": "ảnh hưởng tới người dùng",
            "recommendation": "đề xuất sửa cụ thể",
            "effort": "S | M | L",
            "confidence": "high | medium | low",
            "systemic": "true nếu là lỗi ở thành phần/mẫu dùng chung",
            "area": "nhóm rà soát",
            "phase": "giai đoạn trong PLAN.md",
            "task": "việc trong PLAN.md (ví dụ 2.6)",
        },
    }
    json.dump({"meta": meta, "findings": out}, open(out_path, "w", encoding="utf-8", newline="\n"), ensure_ascii=False, indent=1)
    print("written appendix + findings.json")
