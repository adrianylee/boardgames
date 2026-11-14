"""Add sourced numerical questions without changing existing IDs (Python 3, stdlib)."""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import csv
from datetime import date, datetime
from decimal import Decimal, ROUND_HALF_UP
import hashlib
import json
import re
import unicodedata
from build_questions import ROOT, fetch, get, query

TARGETS = {"Music & culture": 150, "Sports": 150, "Business": 100, "Science & technology": 300, "Everyday": 200}
OUTPUT = ROOT / "data/questions.json"
ROWS = ROOT / "scripts/expansion_facts.tsv"

def words(s):
    return ' '.join(re.findall(r"[a-z0-9]+", unicodedata.normalize('NFKD', s.lower()).encode('ascii', 'ignore').decode()))

def card(bucket, category, family, subject, prompt, raw, unit, publisher, url, evidence, level, *topics, places=None):
    raw = Decimal(str(raw))
    assert raw.is_finite() and abs(raw) <= 10**15
    n = raw.quantize(Decimal(10) ** -places, rounding=ROUND_HALF_UP) if places is not None else raw
    source = dict(publisher=publisher, url=url, evidence=url, verification=evidence)
    if places is not None:
        source.update(sourceValue=str(raw), roundingPlaces=places)
    return bucket, dict(
        id=hashlib.sha256(f"{family}|{subject}".encode()).hexdigest()[:16], category=category,
        family=family, subject=subject, prompt=prompt, answer=int(n) if n == int(n) else float(n),
        unit=unit, source=source, casual=True, difficulty=level, topics=list(dict.fromkeys(words(t) for t in topics if t))
    )

def finance(item):
    name, cik = item
    api = f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010}.json"
    facts = get(api)["facts"]["us-gaap"]
    metrics = [
        ("annual revenue", "RevenueFromContractWithCustomerExcludingAssessedTax SalesRevenueNet Revenues", True, "medium"),
        ("net income", "NetIncomeLoss ProfitLoss", True, "hard"),
        ("assets", "Assets", False, "hard"),
        ("annual operating cash flow", "NetCashProvidedByUsedInOperatingActivities", True, "medium"),
    ]
    for label, keys, annual, level in metrics:
        match = None
        for key in keys.split():
            for row in facts.get(key, {}).get("units", {}).get("USD", []):
                if row["form"] != "10-K" or row["fp"] != "FY" or row["end"][:4] != "2024" or row["filed"][:4] not in ("2024", "2025"):
                    continue
                if annual and ("start" not in row or not 350 <= (date.fromisoformat(row["end"]) - date.fromisoformat(row["start"])).days <= 380):
                    continue
                if not annual and "start" in row:
                    continue
                if row["val"] < 100_000_000 or (match and match[0]["filed"] <= row["filed"]):
                    continue
                match = row, key
        if not match:
            continue
        row, key = match
        end = date.fromisoformat(row["end"]).strftime("%B %d, %Y").replace(" 0", " ")
        context = f"for the fiscal year ending {end}" if annual else f"on {end}, its fiscal year-end"
        report = f"https://www.sec.gov/Archives/edgar/data/{cik}/{row['accn'].replace('-', '')}/{row['accn']}-index.html"
        yield card("Business", "Business", "Audited company " + label, name,
                   f"What was {name}’s {label} {context}, in billions of U.S. dollars? Round to one decimal.",
                   Decimal(row["val"])/10**9, "billion USD", "U.S. Securities and Exchange Commission", report,
                   f"10-K {row['accn']}; XBRL {key}: {row['val']:,} USD.", level, name, places=1)

COMPANIES = [
    ("Apple",320193), ("Microsoft",789019), ("Amazon",1018724), ("Walmart",104169), ("Costco",909832),
    ("NVIDIA",1045810), ("Alphabet (Google)",1652044), ("Tesla",1318605), ("Disney",1744489), ("Netflix",1065280),
    ("McDonald’s",63908), ("Starbucks",829224), ("Coca-Cola",21344), ("PepsiCo",77476), ("Nike",320187),
    ("Target",27419), ("Home Depot",354950), ("Airbnb",1559720), ("Uber",1543151), ("Chipotle",1058090),
    ("Spotify",1639920), ("Boeing",12927), ("Ford",37996), ("General Motors",1467858), ("FedEx",1048911),
    ("Visa",1403161), ("Mastercard",1141391), ("eBay",1065088), ("Hasbro",46080), ("Mattel",63276),
    ("Domino’s Pizza",1286681), ("DoorDash",1792789), ("Adobe",796343), ("Intel",50863), ("AMD",2488),
]

ARTISTS = """Taylor Swift|Drake|Beyoncé|Rihanna|Bad Bunny|The Weeknd|Bruno Mars|Kendrick Lamar|Eminem|Lady Gaga|BTS|Ariana Grande|Adele|Ed Sheeran|Billie Eilish|Dua Lipa|Harry Styles|Olivia Rodrigo|Justin Bieber|Katy Perry|Shakira|Usher|SZA|Miley Cyrus|Justin Timberlake|Blackpink|Coldplay|Imagine Dragons|Linkin Park|Foo Fighters|Green Day|Paramore|P!nk|Lizzo|Doja Cat|Megan Thee Stallion|Post Malone|Travis Scott|Nicki Minaj|Pitbull|Britney Spears|Jennifer Lopez|Maroon 5|Kesha|Selena Gomez|Halsey|Sabrina Carpenter|Tate McRae|Karol G|ROSALÍA|J Balvin|Alicia Keys|Kelly Clarkson|Carrie Underwood|Luke Combs|Avicii|Calvin Harris|David Guetta|Daft Punk|Gorillaz|Rita Ora|Christina Aguilera|Charlie Puth|One Direction|The Killers|Arctic Monkeys|The Black Eyed Peas|Måneskin|Lana Del Rey|Chappell Roan""".split("|")

def music(name):
    api = query("https://itunes.apple.com/search", term=name, media="music", entity="song", limit=35, country="US")
    matched = set()
    for row in get(api)["results"]:
        title = row.get("trackName", "")
        seconds = row.get("trackTimeMillis", 0)
        year = row.get("releaseDate", "")[:4]
        if (not row.get("trackViewUrl") or words(row.get("artistName", "")) != words(name) or not year.isdigit() or int(year) < 2000
                or not 120000 <= seconds <= 420000 or words(title) in matched
                or re.search(r"live|remix|karaoke|version|instrumental|acoustic|edit|from |feat\\.", title, re.I)):
            continue
        matched.add(words(title))
        yield card("Music & culture", "Music", "Hit song lengths", f"{name}|{title}",
                   f"How long is {name}’s recording of “{title}” from the release “{row['collectionName']}”? Give your answer to the nearest second.",
                   Decimal(seconds)/1000, "seconds", "Apple Music / iTunes", row["trackViewUrl"],
                   f"Apple track ID {row['trackId']}; runtime metadata: {seconds:,} milliseconds.", "easy", name, places=0)
        if len(matched) == 2:
            break

MOVIES = """Avatar|Titanic|The Dark Knight|Spider-Man|Spider-Man 2|Spider-Man 3|Iron Man|Iron Man 2|Harry Potter and the Sorcerer's Stone|Harry Potter and the Chamber of Secrets|Harry Potter and the Prisoner of Azkaban|Harry Potter and the Goblet of Fire|The Lord of the Rings: The Fellowship of the Ring|The Lord of the Rings: The Two Towers|The Lord of the Rings: The Return of the King|Finding Nemo|The Incredibles|WALL-E|Up|Ratatouille|Monsters, Inc.|Cars|Toy Story|Toy Story 2|Shrek|Shrek 2|Kung Fu Panda|Madagascar|The Lion King|Jurassic Park|The Lost World: Jurassic Park|Inception|The Matrix|The Matrix Reloaded|Gladiator|Transformers|I Am Legend|Casino Royale|Quantum of Solace|Mean Girls|Elf|The Devil Wears Prada|Mamma Mia!|High School Musical 3: Senior Year|Twilight|The Notebook|The Hangover|The Bourne Identity|The Bourne Ultimatum|Ocean's Eleven|Lilo & Stitch|Ice Age|Ice Age: The Meltdown|Hancock|Cast Away|Bruce Almighty|Night at the Museum|300|The Social Network|Rocky Balboa|A Beautiful Mind|The Departed|Catch Me If You Can|The Pursuit of Happyness|Slumdog Millionaire|The Blind Side|District 9|Cloverfield|Saw|Paranormal Activity|Kill Bill: Vol. 1|Little Miss Sunshine|The Princess and the Frog|Enchanted|Pirates of the Caribbean: The Curse of the Black Pearl|Pirates of the Caribbean: Dead Man's Chest|Hairspray|School of Rock|Legally Blonde|Freaky Friday|The Fast and the Furious|2 Fast 2 Furious|Dodgeball: A True Underdog Story|Superbad|Tropic Thunder|Moulin Rouge!|Chicago|Love Actually|Holes|Big Fish|Signs|War of the Worlds|X-Men|X2|X-Men: The Last Stand|Fantastic Four|Batman Begins|Superman Returns|The Prestige|V for Vendetta|I, Robot|Minority Report|The Day After Tomorrow|National Treasure|Charlie and the Chocolate Factory|Happy Feet|Borat|Brokeback Mountain|Million Dollar Baby|The Polar Express|The Last Samurai|King Kong""".split("|")

def movies():
    api = "https://raw.githubusercontent.com/vega/vega-datasets/main/data/movies.json"
    catalog = {words(x["Title"]): x for x in get(api) if isinstance(x.get("Title"), str) and x.get("Production Budget") and x.get("Release Date")}
    for title in MOVIES:
        row = catalog.get(words(title))
        if not row or int(row["Release Date"][-4:]) < 1990:
            continue
        year = row["Release Date"][-4:]
        budget = row["Production Budget"]
        yield card("Music & culture", "Movies", "Film production budgets", f"{title}|{year}",
                   f"What was the reported production budget for “{title}” ({year}), in millions of U.S. dollars? Round to one decimal.",
                   Decimal(budget)/10**6, "million USD", "The Numbers (Vega dataset snapshot)",
                   "https://vega.github.io/vega-datasets/data/movies.json", f"Production Budget: {budget:,} USD; release: {row['Release Date']}.",
                   "hard", title, places=1)

MLB = """660271:Shohei Ohtani|545361:Mike Trout|592450:Aaron Judge|506433:Mookie Betts|518692:Freddie Freeman|545341:Bryce Harper|665742:Juan Soto|660670:Ronald Acuña Jr.|608070:Manny Machado|592518:Nolan Arenado|408234:Miguel Cabrera|405395:Albert Pujols|120074:David Ortiz|124493:Derek Jeter|121347:Alex Rodriguez|115223:Ken Griffey Jr.|111188:Barry Bonds|119469:Ichiro Suzuki|116338:Chipper Jones|121250:Manny Ramirez|150353:Vladimir Guerrero|665489:Fernando Tatís Jr.|547180:Christian Yelich|543037:José Altuve|605141:Francisco Lindor|502671:Anthony Rizzo|592178:Paul Goldschmidt|621043:Dansby Swanson|624413:Corey Seager|656941:Kyle Schwarber|664040:Cal Raleigh|656305:Alex Bregman|596019:J. D. Martinez|514888:Salvador Perez|519317:Giancarlo Stanton|665487:Vladimir Guerrero Jr.|668939:Bo Bichette""".split("|")

def mlb(item):
    pid, name = item.split(":")
    api = query(f"https://statsapi.mlb.com/api/v1/people/{pid}/stats", stats="yearByYear", group="hitting", sportIds=1)
    data = get(api)
    player = get(f"https://statsapi.mlb.com/api/v1/people/{pid}")["people"][0]
    if words(player["fullName"]) != words(name):
        return
    splits = [s for g in data["stats"] for s in g["splits"]
              if s.get("sport", {}).get("id") == 1 and 1990 <= int(s["season"]) <= 2024]
    if not splits:
        return
    # MLB provides an aggregate plus individual team records for traded players.
    splits = [s for s in splits if "team" not in s or not any(
        other["season"] == s["season"] and "team" not in other for other in splits)]
    metrics = [("homeRuns", "home runs", "easy"), ("stolenBases", "stolen bases", "medium"), ("hits", "hits", "hard")]
    for key, label, level in metrics:
        count = sum(int(s["stat"][key]) for s in splits)
        if count < 10:
            continue
        start = min(s["season"] for s in splits)
        end = max(s["season"] for s in splits)
        yield card("Sports", "Sports", "MLB career " + label, name,
                   f"How many MLB regular-season {label} did {name} record from {start} through {end}?",
                   count, label, "Major League Baseball", api, f"Sum of MLB yearByYear hitting splits ({key}, {start}–{end}).",
                   level, name, "baseball")

NHL = """8478402:Connor McDavid|8471675:Sidney Crosby|8471214:Alex Ovechkin|8479318:Auston Matthews|8477934:Leon Draisaitl|8477492:Nathan MacKinnon|8478550:Mitch Marner|8476453:Nikita Kucherov|8480069:Cale Makar|8473419:Brad Marchand|8474141:Patrick Kane|8471215:Evgeni Malkin|8474564:Steven Stamkos|8475166:John Tavares|8470595:Patrice Bergeron|8470613:Marc-André Fleury|8476883:Andrei Vasilevskiy|8474651:Erik Karlsson|8473412:Claude Giroux|8470606:Joe Pavelski|8475794:Mark Stone|8476460:Johnny Gaudreau|8479325:Matthew Tkachuk|8480002:Elias Pettersson|8478483:Jack Eichel""".split("|")

def nhl(item):
    pid, name = item.split(":")
    api = f"https://api-web.nhle.com/v1/player/{pid}/landing"
    row = get(api)
    if words(row["firstName"]["default"] + " " + row["lastName"]["default"]) != words(name):
        return
    seasons = [s for s in row["seasonTotals"] if s["leagueAbbrev"] == "NHL" and s["gameTypeId"] == 2 and s["season"] <= 20232024]
    seasons = [s for s in seasons if not any(t["season"] == s["season"] and not t.get("teamName", {}).get("default")
               and s.get("teamName", {}).get("default") for t in seasons)]
    if not seasons or len({s["season"] for s in seasons}) != len(seasons):
        return
    for key, label, level in [("goals", "goals", "medium"), ("assists", "assists", "medium"),
                               ("shutouts", "shutouts", "hard"), ("wins", "goalie wins", "easy")]:
        count = sum(s.get(key, 0) for s in seasons)
        if count < 15:
            continue
        end = max(s["season"] for s in seasons) % 10000
        yield card("Sports", "Sports", "NHL career " + label, name,
                   f"How many NHL regular-season {label} did {name} have through the season ending in {end}?",
                   count, label, "National Hockey League", api, f"Sum of NHL regular season {key} through {end}.",
                   level, name, "hockey")

def safe(fn, arg):
    try:
        return list(fn(arg))
    except (RuntimeError, KeyError, ValueError, IndexError, TypeError) as exc:
        print(f"Skipped {fn.__name__} {arg}: {exc}", flush=True)
        return []

def integrate(candidates, existing):
    unique = []
    ids = {q["id"] for q in existing}
    prompts = {words(q["prompt"]) for q in existing}
    skipped = 0
    airport_cities = dict(item.split(":") for item in """JFK:New York|LAX:Los Angeles|SFO:San Francisco|ORD:Chicago|ATL:Atlanta|DFW:Dallas|DEN:Denver|BOS:Boston|SEA:Seattle|MIA:Miami|LAS:Las Vegas|PHX:Phoenix|HNL:Honolulu|ANC:Anchorage|IAD:Washington, D.C.|MCO:Orlando|MSP:Minneapolis|SAN:San Diego|PDX:Portland|DTW:Detroit|SLC:Salt Lake City|IAH:Houston|BNA:Nashville|MSY:New Orleans|AUS:Austin|YYZ:Toronto|YVR:Vancouver|YUL:Montreal|MEX:Mexico City|CUN:Cancun|LHR:London|CDG:Paris|AMS:Amsterdam|FRA:Frankfurt|MAD:Madrid|FCO:Rome|DUB:Dublin|BCN:Barcelona|ZRH:Zurich|IST:Istanbul|DXB:Dubai|DOH:Doha|DEL:New Delhi|BOM:Mumbai|SIN:Singapore|HKG:Hong Kong|NRT:Tokyo|ICN:Seoul|SYD:Sydney|AKL:Auckland|BKK:Bangkok|MNL:Manila|PEK:Beijing|CPT:Cape Town|JNB:Johannesburg|CAI:Cairo|GRU:Sao Paulo|GIG:Rio de Janeiro|EZE:Buenos Aires|LIM:Lima|BOG:Bogota|SCL:Santiago|KEF:Reykjavik""".split("|"))
    def route(a, b):
        return tuple(sorted((words(a), words(b))))
    old_routes = {route(*[airport_cities.get(code, code) for code in q["subject"].split("-")])
                  for q in existing if q["family"] == "Straight-line flight distances"}
    old_series = {words(q["subject"]) for q in existing if q["family"] == "Familiar TV episodes"}
    for bucket, q in candidates:
        prompt = words(q["prompt"])
        if (q["id"] in ids or prompt in prompts
                or q["family"] == "City center distances" and route(*q["subject"].split("|")) in old_routes
                or q["family"] == "TV first season size" and words(q["subject"].split("|")[0]) in old_series):
            skipped += 1
            continue
        ids.add(q["id"])
        prompts.add(prompt)
        unique.append((bucket, q))
    # Round-robin by source family; cap related templates and keep a range of difficulty.
    limits = {"Hit song lengths": 60, "Film production budgets": 40,
              "TV premiere runtimes": 24, "TV first season size": 26,
              "Climate normals ANN-PRCP-NORMAL": 18, "Climate normals ANN-SNOW-NORMAL": 22, "Climate normals ANN-TMAX-NORMAL": 12,
              "Mobile phone subscriptions": 24, "Historic earthquake magnitude": 19,
              "U.S. food supply per person": 65, "Super Bowl total points": 16, "City center distances": 38,
              "Typical U.S. retail prices": 18, "National railway route lengths": 17,
              "MLB career home runs": 19, "MLB career stolen bases": 15, "MLB career hits": 16,
              "NHL career goals": 15, "NHL career assists": 15,
              "Audited company annual revenue": 35, "Audited company net income": 26,
              "Audited company assets": 20, "Audited company annual operating cash flow": 20}
    def order(q):
        return hashlib.sha256(q["id"].encode()).hexdigest()
    used = Counter()
    difficulty = Counter()
    added = []
    for bucket, target in TARGETS.items():
        pending = [(b, q) for b, q in unique if b == bucket]
        families = Counter()
        while pending and used[bucket] < target:
            pending.sort(key=lambda pair: (
                families[pair[1]["family"]],
                difficulty[pair[1]["difficulty"]] / {"easy": .30, "medium": .50, "hard": .20}[pair[1]["difficulty"]],
                order(pair[1]),
            ))
            _, q = pending.pop(0)
            if families[q["family"]] >= limits.get(q["family"], target):
                continue
            families[q["family"]] += 1
            difficulty[q["difficulty"]] += 1
            used[bucket] += 1
            added.append(q)
    print("Before:", Counter(q["category"] for q in existing), flush=True)
    print("Candidate duplicates skipped:", skipped, flush=True)
    print("Added:", dict(used), "difficulty:", dict(difficulty), flush=True)
    print("After:", Counter(q["category"] for q in existing + added), flush=True)
    return added

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--stage", default="all", choices=("all", "core", "extra"))
    args = ap.parse_args()
    staged = ROOT / ".question-cache" / "expansion-core.json"
    if args.stage != "extra":
        jobs = [(finance, c) for c in COMPANIES] + [(music, a) for a in ARTISTS] + [(mlb, a) for a in MLB] + [(nhl, a) for a in NHL]
        with ThreadPoolExecutor(8) as pool:
            candidates = [q for result in pool.map(lambda job: safe(*job), jobs) for q in result]
        candidates += safe(lambda _: movies(), None)
        staged.write_text(json.dumps(candidates))
    if args.stage == "core":
        print("Core candidates:", Counter(b for b, _ in candidates))
        return
    from expansion_sources import collect
    from expansion_more import collect_more
    candidates = collect() + collect_more() + json.loads(staged.read_text())
    if ROWS.exists():
        with ROWS.open(encoding="utf-8") as f:
            for row in csv.reader(f, delimiter="\t"):
                if not row or row[0].startswith("#"):
                    continue
                candidates.append(card(*row))
    bank = json.loads(OUTPUT.read_text(encoding="utf-8"))
    old = [q for q in bank if "difficulty" not in q]
    assert len(old) == 1561
    added = integrate(candidates, old)
    if args.write:
        lines = [json.dumps(q, ensure_ascii=False, separators=(",", ":")) for q in old + added]
        OUTPUT.write_text("[\n" + ",\n".join(lines) + "\n]\n", encoding="utf-8")

if __name__ == "__main__":
    main()
