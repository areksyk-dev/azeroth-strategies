#!/usr/bin/env python3
"""Turns the sheets in scripts/naval/stories/*.txt into public/data/content/sea-stories.json.

    == id | Title | tags | need … | w=1.5      tags: themes with commas, "-" = any expedition, "chain" = only reached through >>id
    The situation (one line).
    > Choice [60 +warships.05]                 chance in %, and what every ship or 1000 units of distance adds
    + What happens. {effects} >>next #flag     success; more than one "+" line = drawn at random
    - What happens. {effects}                  failure of a choice with a chance; END sends the ships home

"need" lists +tag, -tag and number>=n. Effects, with commas between them:
  gold 40            cargo (any resource, magic/eng/soc = the three kinds of research)
  !unity 5           reaches the realm at once
  item sea_x         a relic          battle pirates 3     a sea battle; the rest counts only when it is won
  dmg 30             hull damage (negative = repairs)      t+1, w-1     ships gained or lost
  survey 2           coast described  delay 4              days lost
  mark x             remembered for later expeditions      mod Name|gold 4|10   monthly bonus for some months
"""
import json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "public/data/content/sea-stories.json"
RES = {"magic": "research_magic", "eng": "research_engineering", "soc": "research_society"}
RESOURCES = {"gold", "food", "wood", "stone", "ore", "alloys", "goods", "mana", "unity", "influence", "manpower", *RES}

def bag(text):
    out = {}
    for part in text.split(","):
        k, v = part.split()
        assert k in RESOURCES, k
        out[RES.get(k, k)] = float(v) if "." in v else int(v)
    return out

def effects(text):
    out, loot, gain = [], {}, {}
    # Commas inside a "mod" belong to its bag.
    parts, depth = [], False
    for p in text.split(","):
        if depth: parts[-1] += "," + p
        else: parts.append(p)
        if "mod " in p and p.count("|") < 2: depth = True
        elif depth and "|" in p: depth = False
    for p in (x.strip() for x in parts):
        if not p: continue
        if m := re.fullmatch(r"([tw])([+-]\d+)", p):
            out.append({"kind": "ships", {"t": "transport", "w": "warship"}[m[1]]: int(m[2])}); continue
        head, _, rest = p.partition(" ")
        if head.startswith("!"): gain.update({k: gain.get(k, 0) + v for k, v in bag(p[1:]).items()})
        elif head in RESOURCES:
            for k, v in bag(p).items():
                if v: loot[k] = loot.get(k, 0) + v
        elif head == "dmg": out.append({"kind": "damage", "amount": int(rest)})
        elif head == "item": out.append({"kind": "item", "id": rest})
        elif head == "mark": out.append({"kind": "mark", "id": rest})
        elif head == "survey": out.append({"kind": "survey", "count": int(rest)})
        elif head == "delay": out.append({"kind": "delay", "days": int(rest)})
        elif head == "battle":
            foe, n = rest.split(); out.append({"kind": "battle", "foe": foe, "warship": int(n)})
        elif head == "mod":
            name, income, months = rest.split("|"); out.append({"kind": "modifier", "name": name, "income": bag(income), "months": int(months)})
        else: raise ValueError(p)
    if loot: out.append({"kind": "loot", "bag": loot})
    if gain: out.append({"kind": "gain", "bag": gain})
    return sorted(out, key=lambda e: e["kind"] != "battle")

def outcome(line):
    o = {}
    line = line[1:].strip()
    if line.endswith(" END"): o["end"] = True; line = line[:-4].strip()
    for m in re.findall(r"(?<= )#(\w+)", line): o.setdefault("flags", []).append(m)
    line = re.sub(r" #\w+", "", line)
    if m := re.search(r" >>(\w+)", line): o["next"] = m[1]; line = line.replace(m[0], "")
    m = re.search(r"\{(.*)\}\s*$", line)
    fx = effects(m[1]) if m else []
    o["text"] = re.sub(r"\s*\{.*\}\s*$", "", line).strip()
    if fx: o["effects"] = fx
    return {k: o[k] for k in ("text", "effects", "next", "flags", "end") if k in o}

def one(items): return items[0] if len(items) == 1 else items

def parse(path):
    story = choice = None
    for n, raw in enumerate(path.read_text().splitlines(), 1):
        line = raw.strip()
        try:
            if not line or line.startswith("#"): continue
            if line.startswith("=="):
                parts = [p.strip() for p in line[2:].split("|")]
                story = {"id": parts[0], "title": parts[1], "text": "", "choices": []}
                for p in parts[2:]:
                    for w in re.findall(r"\bw=([\d.]+)", p): story["weight"] = float(w)
                    p = re.sub(r"\s*\bw=[\d.]+", "", p).strip()
                    if p == "chain": story["chained"] = True
                    elif p.startswith("need "):
                        when = {}
                        for t in p.split()[1:]:
                            if t[0] == "+": when.setdefault("all", []).append(t[1:])
                            elif t[0] == "-": when.setdefault("none", []).append(t[1:])
                            else:
                                k, v = t.split(">="); when.setdefault("numbers", {})[k] = {"min": int(v)}
                        story["when"] = when
                    elif p.startswith("tags "): story["tags"] = p[5:].split(",")
                    elif p and p != "-": story["tags"] = p.split(",")
                yield story
            elif line[0] == ">":
                m = re.fullmatch(r"> (.*?)(?: \[(\d+)((?: [+-]\w+\.\d+)*)\])?", line)
                choice = {"label": m[1]}
                if m[2]:
                    choice["check"] = {"chance": int(m[2]) / 100}
                    per = {k: float(s + "0." + v) for s, k, v in re.findall(r" ([+-])(\w+)\.(\d+)", m[3])}
                    if per: choice["check"]["per"] = per
                choice["success"] = []
                story["choices"].append(choice)
            elif line[0] == "+": choice["success"].append(outcome(line))
            elif line[0] == "-": choice.setdefault("failure", []).append(outcome(line))
            else: story["text"] = (story["text"] + " " + line).strip()
        except Exception as e:
            sys.exit(f"{path.name}:{n}: {e!r}\n  {raw}")

stories = [s for p in sorted((HERE / "stories").glob("*.txt")) for s in parse(p)]
for s in stories:
    for c in s["choices"]:
        assert c["success"] and ("check" in c) == ("failure" in c), (s["id"], c["label"])
        c["success"] = one(c["success"])
        if "failure" in c: c["failure"] = one(c["failure"])
OUT.write_text("[\n" + ",\n".join(json.dumps(s, ensure_ascii=False) for s in stories) + "\n]\n")
print(len(stories), "stories,", sum(1 for s in stories if s.get("chained")), "chained,", OUT.stat().st_size // 1024, "KB")
