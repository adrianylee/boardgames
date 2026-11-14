"""Keep approachable originals, then add source-backed everyday questions."""
import argparse
import json
import re
import subprocess
import unicodedata
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor

from build_questions import BANK, CACHE, ROOT, add, questions
from casual_sources import movies, parks, vehicles
from casual_travel_food import flights, food
from casual_geography import state_sizes
from casual_animals import dogs
from casual_tv import television

ORIGINAL = "b0abecf"
RETIRED = ROOT / "data" / "questions-retired.json"
COLLECTED = CACHE / "casual-candidates.json"
CURATED = ROOT / "scripts" / "casual_facts.tsv"

PREFER = [
    ("Population", 74), ("Life expectancy", 41), ("Internet use", 63), ("US city populations", 96),
    ("Worldwide movie grosses", 110), ("Album track counts", 98), ("World Heritage listings", 85),
    ("World Cup total goals", 21), ("World Cup team goals", 31), ("World Cup team goals conceded", 10),
    ("Forest area", 40), ("Urban population", 45), ("Older population", 22),
    ("US average temperatures", 22), ("US annual precipitation", 20),
    ("Nobel award years", 54), ("Atlantic hurricane counts", 27), ("Hurricane winds", 23),
    ("MLB wins", 14), ("NHL wins", 10), ("Formula 1 season lengths", 17),
    ("Formula 1 race distances", 6), ("Solar System orbits", 6), ("Child mortality", 12),
    ("Renewable electricity", 20),
]


def source(fn):
    try:
        fn()
        print("Collected", fn.__name__, flush=True)
    except Exception as error:
        print("Unavailable", fn.__name__, repr(error), flush=True)


def write(path, rows):
    path.write_text("[\n" + ",\n".join(json.dumps(q, ensure_ascii=False, separators=(",", ":")) for q in rows) + "\n]\n",
                    encoding="utf-8")


def normalized(s):
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", s).lower())


def add_curated():
    for line in CURATED.read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        category, subject, answer, unit, publisher, url, prompt = line.split("\t")
        add(category, "Casual facts", subject, prompt, answer, unit, publisher, url)


def keep_originals(original):
    families = defaultdict(list)
    for q in original:
        families[q["family"]].append(q)
    kept = []
    seen = set()
    def keep(items, count):
        for q in items:
            if count <= 0 or len(kept) >= 1000:
                break
            if q["id"] in seen:
                continue
            kept.append(q)
            seen.add(q["id"])
            count -= 1
    for family, count in PREFER:
        keep(families[family], count)
    for family, _ in PREFER:
        keep(families[family], 12)
    if len(kept) != 1000:
        raise ValueError(f"Expected 1000 retained originals, got {len(kept)}")
    return kept


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--collect", action="store_true", help="Refresh cached machine-sourced candidates.")
    args = parser.parse_args()
    CACHE.mkdir(exist_ok=True)
    if args.collect:
        with ThreadPoolExecutor(max_workers=6) as pool:
            list(pool.map(source, [movies, parks, vehicles, flights, food, state_sizes, dogs, television]))
        write(COLLECTED, questions)
        print(Counter(q["family"] for q in questions))
    else:
        if RETIRED.exists():
            original = sorted([q for q in json.loads(BANK.read_text(encoding="utf-8")) if not q.get("casual")]
                              + json.loads(RETIRED.read_text(encoding="utf-8")), key=lambda q: q["id"])
        else:
            original = json.loads(subprocess.check_output(["git", "show", f"{ORIGINAL}:data/questions.json"], cwd=ROOT))
        kept = keep_originals(original)
        retired = [q for q in original if q["id"] not in {k["id"] for k in kept}]
        questions.extend(json.loads(COLLECTED.read_text(encoding="utf-8")))
        add_curated()
        added = []
        ids = {q["id"] for q in original}
        prompts = {normalized(q["prompt"]) for q in original}
        caps = {"Familiar movie runtimes": 110, "Popular baby names": 45, "Common car fuel economy": 40, "Straight-line flight distances": 75, "Familiar TV episodes": 65}
        used = Counter()
        for q in sorted(questions, key=lambda q: (q["id"], q["prompt"])):
            norm = normalized(q["prompt"])
            family = q["family"]
            if q["id"] in ids or norm in prompts or used[family] >= caps.get(family, 2000):
                continue
            added.append({**q, 'casual': True})
            ids.add(q["id"])
            prompts.add(norm)
            used[family] += 1
        write(BANK, sorted(kept + added[:2000], key=lambda q: q["id"]))
        write(RETIRED, retired)
        print("Retained:", len(kept), "new:", len(added[:2000]), "retired:", len(retired))
        print(used)
