from concurrent.futures import ThreadPoolExecutor
from collections import Counter, defaultdict, deque
import argparse
import json
import os
import re
import unicodedata

from build_questions import CACHE, BANK, questions, climate, earthquakes, heritage, hurricanes, world_bank
from question_sources import energy, exoplanets, formula_one, mlb, music, nhl, nobel
from question_sources_extra import world_cup, census
from question_sources_broad import box_office, owid, solar_system

SOURCES = [world_bank, climate, earthquakes, heritage, hurricanes, energy, exoplanets,
           formula_one, mlb, music, nhl, nobel, world_cup, census, box_office, owid, solar_system]
TARGETS = {
    "World": 220, "Health": 120, "Technology": 175, "Climate": 205,
    "Nature": 150, "Culture": 135, "Sports": 325, "History": 120,
    "Music": 150, "Space": 135, "United States": 95, "Movies": 170,
}
FAMILY_CAP = 150


def run(source):
    try:
        source()
    except Exception as error:
        return source.__name__, repr(error)
    return source.__name__, None


def normalized(s):
    return re.sub(r"[^a-z0-9]+", "", unicodedata.normalize("NFKD", s).casefold())


def select():
    by_cat = defaultdict(lambda: defaultdict(deque))
    prompts = set()
    ids = set()
    for q in sorted(questions, key=lambda q: (q["id"], q["source"]["publisher"] != "World Bank Open Data",
                                               q["prompt"], q["source"]["evidence"])):
        norm = normalized(q["prompt"])
        if norm in prompts or q["id"] in ids:
            continue
        prompts.add(norm)
        ids.add(q["id"])
        by_cat[q["category"]][q["family"]].append(q)
    picked = defaultdict(list)
    by_family = Counter()
    def take(cat):
        options = [family for family, cards in by_cat[cat].items() if cards and by_family[family] < FAMILY_CAP]
        if not options:
            return False
        family = min(options, key=lambda f: (by_family[f], f))
        q = by_cat[cat][family].popleft()
        picked[cat].append(q)
        by_family[family] += 1
        return True
    while sum(map(len, picked.values())) < 2000:
        available = sorted(TARGETS, key=lambda cat: (len(picked[cat]) / TARGETS[cat], cat))
        if not any(take(cat) for cat in available):
            raise RuntimeError("Insufficient audited candidates: " + str({c:len(v) for c,v in picked.items()}))
    return sorted((q for cards in picked.values() for q in cards), key=lambda q: q["id"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate the 2,000-card Wits & Wagers question bank.")
    parser.add_argument("--check", action="store_true", help="Rebuild from cached responses and compare the checked-in deck.")
    args = parser.parse_args()
    if args.check:
        os.environ["WITS_DECK_OFFLINE"] = "1"
    else:
        CACHE.mkdir(exist_ok=True)
    failures = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        for name, error in pool.map(run, SOURCES):
            print(name, "OK" if error is None else error, flush=True)
            if error is not None:
                failures.append(name)
    if failures:
        raise SystemExit("Source builders failed: " + ", ".join(failures))
    print("Candidate families:", Counter(q["family"] for q in questions), flush=True)
    chosen = select()
    content = "[\n" + ",\n".join(json.dumps(q, ensure_ascii=False, separators=(",", ":")) for q in chosen) + "\n]\n"
    if args.check:
        if BANK.read_bytes() != content.encode("utf-8"):
            raise SystemExit("The cached sources do not reproduce the checked-in deck.")
        print("Verified the checked-in deck against cached source responses.")
    else:
        BANK.parent.mkdir(exist_ok=True)
        BANK.write_bytes(content.encode("utf-8"))
    print("Bank:", Counter(q["category"] for q in chosen))
