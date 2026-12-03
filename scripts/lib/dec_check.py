"""Check one dec-* tutorial batch without Node: schema rules + real C++/Python runs.

Usage (from repo root, Windows):  python scripts/lib/dec_check.py <batch>
The batch name is the part after "dec-" in src/lib/newProblemLessons/data/dec-<batch>.json.
Runs compiled/interpreted programs only inside WSL (kali-linux), like the Node verifier.
"""
import json, pathlib, subprocess, sys, re

batch = sys.argv[1]
root = pathlib.Path(__file__).resolve().parents[2]
data = json.loads((root / f"src/lib/newProblemLessons/data/dec-{batch}.json").read_text(encoding="utf-8"))
fx = root / "scripts/fixtures/dec-new-problems"
source = {p["code"]: p for p in json.loads((fx / f"source-{batch}.json").read_text(encoding="utf-8"))["problems"]}
checks = json.loads((fx / f"checks-{batch}.json").read_text(encoding="utf-8"))
topics = {"basics", "simulation", "strings", "search", "sorting", "greedy", "dp", "graphs", "trees", "number-theory", "geometry", "data-structures"}
norm = lambda t: "\n".join(l.rstrip() for l in t.replace("\r\n", "\n").split("\n")).rstrip()
errors = []

def err(code, msg):
    errors.append(f"{code}: {msg}")

codes = [l["code"] for l in data]
if sorted(codes) != sorted(source):
    err("batch", f"lesson codes and source codes differ: {sorted(set(codes) ^ set(source))}")
if len(set(codes)) != len(codes):
    err("batch", "duplicate codes")
lessons = []
for l in data:
    c = l["code"]
    s = source.get(c)
    if not s:
        continue
    if l.get("title") != re.sub(rf"^{c}\.\s*", "", s["title"]):
        err(c, "title must equal source title without the code prefix")
    if l.get("topic") not in topics:
        err(c, "bad topic")
    if l.get("level") not in ("easy", "medium", "hard"):
        err(c, "bad level")
    for f in ["concept", "goal", "complexity", "pitfall", "traceLabel", "cpp", "python"]:
        if not (isinstance(l.get(f), str) and l[f].strip()):
            err(c, f"missing {f}")
    ex = l.get("explanation")
    if not (isinstance(ex, list) and len(ex) >= 2 and all(isinstance(p, str) and len(p) > 10 for p in ex)):
        err(c, "explanation needs >=2 paragraphs")
    if re.search(r"TODO|待補教學|尚未撰寫|之後補上", "\n".join([l.get("goal", ""), *(ex or []), l.get("pitfall", "")])):
        err(c, "placeholder text")
    if s["samples"]:
        if l.get("exampleKind") == "constructed":
            err(c, "must keep public example")
        if norm(l.get("sampleInput", "")) != norm(s["samples"][0]["input"]) or norm(l.get("sampleOutput", "")) != norm(s["samples"][0]["output"]):
            err(c, "sampleInput/sampleOutput must equal first public sample")
    else:
        if l.get("exampleKind") != "constructed":
            err(c, "no public sample -> exampleKind must be 'constructed'")
        if not l.get("sampleOutput", "").strip():
            err(c, "constructed example needs output")
        if not any(k["code"] == c and norm(k["input"]) == norm(l.get("sampleInput", "")) and norm(k["output"]) == norm(l.get("sampleOutput", "")) for k in checks):
            err(c, "constructed example must also appear in checks")
    tr = l.get("trace", [])
    if len(tr) < 3:
        err(c, "trace needs >=3 steps")
    for st in tr:
        if not (st.get("title") and st.get("description") and st.get("cells")):
            err(c, "bad trace step")
            continue
        if not all(isinstance(i, int) and 0 <= i < len(st["cells"]) for i in st.get("active", [])):
            err(c, "trace active index out of range")
        if not all(isinstance(p, list) and len(p) == 2 and all(isinstance(x, str) for x in p) for x in [0] for p in st.get("variables", [])):
            err(c, "trace variables must be [str,str] pairs")
    mine = [k for k in checks if k["code"] == c]
    if not mine:
        err(c, "needs independent check cases")
    for k in mine:
        if not (isinstance(k.get("input"), str) and isinstance(k.get("output"), str) and k.get("reason")):
            err(c, "malformed check")
        if any(norm(k["input"]) == norm(x["input"]) for x in s["samples"]) and not (l.get("exampleKind") == "constructed" and norm(k["input"]) == norm(l.get("sampleInput", ""))):
            err(c, "a check duplicates a public sample")
    lessons.append({**l, "samples": s["samples"], "checks": mine})
for k in checks:
    if k["code"] not in codes:
        err(k["code"], "orphan check")

if errors:
    print("SCHEMA ERRORS:\n" + "\n".join(errors[:60]))
    sys.exit(1)

helper = root / "scripts/lib/check-new-problem-lessons.py"
d = str(helper).replace("\\", "/")
wsl_path = "/mnt/" + d[0].lower() + d[2:]
res = subprocess.run(["wsl.exe", "-d", "kali-linux", "--exec", "python3", wsl_path], input=json.dumps(lessons), capture_output=True, text=True, encoding="utf-8", timeout=1800)
out = [l for l in res.stdout.splitlines() if not l.startswith("REPORT_JSON=")]
print("\n".join(out)[-3000:])
rep = next((l for l in res.stdout.splitlines() if l.startswith("REPORT_JSON=")), None)
if rep:
    r = json.loads(rep[len("REPORT_JSON="):])
    print("failures:", len(r.get("failures", [])))
    for f in r.get("failures", [])[:10]:
        print(json.dumps(f, ensure_ascii=False)[:600])
    sys.exit(1 if r.get("failures") else res.returncode)
print(res.stderr[-2000:])
sys.exit(res.returncode or 1)
