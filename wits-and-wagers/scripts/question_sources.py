"""Additional deck sources. Kept separate by subject area for auditability."""
from build_questions import add, fetch, get, query
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from collections import Counter
from urllib.parse import quote
import re
import csv
import io


def mlb():
    base = "https://statsapi.mlb.com/api/v1/standings"
    years = [1978, 1986, 1993, 1998, 2004, 2008, 2013, 2016, 2019, 2021, 2022, 2024]
    def season(year):
        url = query(base, leagueId="103,104", season=year, standingsTypes="regularSeason")
        page = f"https://www.mlb.com/standings/mlb/{year}"
        for division in get(url)["records"]:
            for row in division["teamRecords"]:
                if row.get("gamesPlayed", 0) < 150 or "name" not in row["team"]:
                    continue
                team = row["team"]["name"]
                subject = f"{team} {year}"
                # One metric per club-season; mix totals with a mix of upper and lower teams.
                kind = (row["team"]["id"] + year) % 3
                if kind == 0 and row.get("runsScored"):
                    add("Sports", "MLB runs scored", subject,
                        f"How many runs did the {team} score during the {year} MLB regular season?",
                        row["runsScored"], "runs", "Major League Baseball", page, url)
                elif kind == 1 and row.get("runsAllowed"):
                    add("Sports", "MLB runs allowed", subject,
                        f"How many runs did the {team} allow during the {year} MLB regular season?",
                        row["runsAllowed"], "runs", "Major League Baseball", page, url)
                elif row.get("wins"):
                    add("Sports", "MLB wins", subject,
                        f"How many games did the {team} win during the {year} MLB regular season?",
                        row["wins"], "wins", "Major League Baseball", page, url)
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(season, years))


def nhl():
    days = ["2015-04-11","2016-04-10","2017-04-09","2018-04-08","2019-04-06",
            "2022-05-01","2023-04-14","2024-04-18","2025-04-17"]
    def season(day):
        y = int(day[:4])
        url = f"https://api-web.nhle.com/v1/standings/{day}"
        page = f"https://www.nhl.com/standings/{day}/league"
        for row in get(url)["standings"]:
            if row.get("gamesPlayed") != 82 or row.get("seasonId") != int(str(y-1)+str(y)):
                continue
            team = row["teamName"]["default"]
            season_name = f"{y-1}–{y%100:02d}"
            subject = f"{team} {y}"
            kind = (row["leagueSequence"] + y) % 3
            if kind == 0:
                add("Sports", "NHL goals scored", subject,
                    f"How many goals did the {team} score in the {season_name} NHL regular season, using the NHL standings total?",
                    row["goalFor"], "goals", "National Hockey League", page, url)
            elif kind == 1:
                add("Sports", "NHL wins", subject,
                    f"How many games did the {team} win in the {season_name} NHL regular season?",
                    row["wins"], "wins", "National Hockey League", page, url)
            else:
                add("Sports", "NHL points", subject,
                    f"How many standings points did the {team} earn in the {season_name} NHL regular season?",
                    row["points"], "points", "National Hockey League", page, url)
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(season, days))


def formula_one():
    years = [1950,1955,1962,1968,1973,1976,1980,1984,1988,1991,1994,1997,2000,2004,2007,2009,
             2010,2012,2014,2016,2018,2020,2021,2022,2023,2024]
    def season(y):
        page = f"https://www.formula1.com/en/results/{y}/races"
        evidence = query(f"https://api.jolpi.ca/ergast/f1/{y}/results/1/", limit=100)
        try:
            races = get(evidence)["MRData"]["RaceTable"]["Races"]
        except RuntimeError as error:
            print("Formula 1", y, error, flush=True)
            return
        if len(races) < 5:
            return
        add("Sports", "Formula 1 season lengths", str(y),
            f"How many Grands Prix counted toward the {y} Formula 1 World Championship?",
            len(races), "races", "Formula 1 results archive", page, evidence)
        famous = {"monaco", "silverstone", "monza", "suzuka", "spa", "villeneuve", "interlagos", "red_bull_ring",
                  "americas", "marina_bay", "baku", "las_vegas", "miami", "nurburgring", "indianapolis",
                  "zandvoort", "brands_hatch", "albert_park", "estoril", "long_beach", "watkins_glen"}
        for race in races:
            if race["Circuit"]["circuitId"] not in famous or not race["Results"]:
                continue
            winner = race["Results"][0]
            lap_count = int(winner["laps"])
            if lap_count < 15:
                continue
            title = race["raceName"]
            circuit = race["Circuit"]["circuitName"]
            add("Sports", "Formula 1 race distances", f"{y} {title}",
                f"How many laps did the winner complete in the {y} {title} at {circuit}?",
                lap_count, "laps", "Formula 1 results archive", page, evidence)
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(season, years))


def nobel():
    base = "https://api.nobelprize.org/2.1/nobelPrizes"
    url = query(base, limit=1000, nobelPrizeYear=1927, yearTo=2024)
    data = get(url)["nobelPrizes"]
    known = ("Fleming|Einstein|Curie|Bohr|Feynman|Higgs|Sakharov|Gorbachev|Annan|"
             "Mandela|Tutu|King, Jr.|Gandhi|Obama|Carter|Kissinger|Yousafzai|"
             "Hemingway|Faulkner|Steinbeck|Camus|Sartre|Dylan|Morrison|Neruda|Kipling|"
             "Churchill|Shaw|Beckett|Kawabata|García Márquez|Tagore|Hesse|"
             "Watson|Crick|Wilkins|Pauling|Schrödinger|Heisenberg|Chandrasekhar|"
             "Eddington|Penrose|Hawking|Penzias|Wilson|Kroto|Goodall|Tinbergen|"
             "Sanger|Banting|Best|Doudna|Charpentier|Salk|Tu Youyou|Pavlov|"
             "Friedman|Hayek|Ostrom|Kahneman|Sen|Krugman|Stiglitz|Nash|"
             "Sagan|Bethe|Rubbia|Bragg|Bardeen|Shockley|Strickland|"
             "Suu Kyi|Walesa|Wałęsa|Mother Teresa|Wiesel|Schweitzer|Dalai Lama|"
             "Red Cross|United Nations|Doctors Without Borders|"
             "Beutler|Koch|Sabin|Lederberg|McClintock|Szent-Györgyi|Hodgkin|Blackburn|"
             "Fisher|Levi-Montalcini|Berners-Lee|Townes|Ketterle|Yamanaka|Katalin Karikó|Drew Weissman").split("|")
    for prize in data:
        y = int(prize["awardYear"])
        if y < 1927 or y > 2024:
            continue
        cat = prize["category"]["en"]
        label = "Nobel Memorial Prize in Economic Sciences" if cat == "Economic Sciences" else (
            "Nobel Peace Prize" if cat == "Peace" else f"Nobel Prize in {cat}")
        for who in prize.get("laureates", []):
            name = (who.get("fullName") or who.get("orgName") or who.get("knownName") or {}).get("en")
            if not name or not any(re.search(r"(?<!\w)" + re.escape(k) + r"(?!\w)", name, re.I) for k in known):
                continue
            # Display Nobel's shorter known name if it identifies the person clearly.
            short = who.get("knownName", {}).get("en", name)
            page = who.get("links", [{}])[0].get("href")
            external = next((l.get("href") for l in who.get("links", []) if "nobelprize.org/prizes/" in l.get("href","")),
                            f"https://www.nobelprize.org/prizes/{'economic-sciences' if cat=='Economic Sciences' else ('medicine' if cat=='Physiology or Medicine' else cat.lower())}/{y}/summary/")
            add("History", "Nobel award years", f"{short} {cat}",
                f"In what year did {short} receive the {label}?", y, "year",
                "Nobel Prize Outreach", external, page or url)
    for cat in ["Physics", "Chemistry", "Physiology or Medicine", "Literature", "Peace", "Economic Sciences"]:
        for decade in range(1970, 2020, 10):
            span = [p for p in data if p["category"]["en"] == cat and decade <= int(p["awardYear"]) < decade + 10]
            people = sum(len(p.get("laureates", [])) for p in span)
            if not people:
                continue
            add("History", "Nobel laureates per decade", f"{cat} {decade}",
                f"How many laureate awards, counting each person or organization in a shared prize separately, were given in the Nobel category of {cat} in the {decade}s?",
                people, "laureate awards", "Nobel Prize Outreach", "https://www.nobelprize.org/prizes/lists/all-nobel-prizes/", url)


def music():
    artists = ["The Beatles","Taylor Swift","Beyoncé","Adele","Queen","Fleetwood Mac","Led Zeppelin","David Bowie",
      "Pink Floyd","Madonna","Michael Jackson","Prince","Whitney Houston","Elton John","The Rolling Stones",
      "Bob Dylan","Bruce Springsteen","Billy Joel","Eagles","ABBA","Nirvana","Pearl Jam","Radiohead","Oasis",
      "Coldplay","U2","R.E.M.","Metallica","AC/DC","The Weeknd","Drake","Rihanna","Kendrick Lamar","Eminem",
      "Lady Gaga","Dua Lipa","Billie Eilish","Olivia Rodrigo","Sabrina Carpenter","Bruno Mars","Alicia Keys",
      "Shakira","Bad Bunny","BTS","BLACKPINK","Britney Spears","Backstreet Boys","Mariah Carey","Green Day",
      "Foo Fighters","Daft Punk","Gorillaz","Outkast","Lauryn Hill","Lana Del Rey","Florence + The Machine",
      "Arctic Monkeys","Depeche Mode","The Cure","SZA","Kacey Musgraves","Dolly Parton","Johnny Cash",
      "Willie Nelson","Aretha Franklin","Stevie Wonder","Marvin Gaye","Nina Simone","Miles Davis","John Coltrane",
      "Paul Simon","Carole King","Joni Mitchell","James Taylor","Tracy Chapman","Bon Jovi","Aerosmith",
      "Red Hot Chili Peppers","Linkin Park","Sade","TLC","Janet Jackson","Kylie Minogue","George Michael",
      "The Beach Boys","The Doors","The Who","The Clash","The Smiths","Alanis Morissette","Norah Jones"]
    def artist(name):
        def normalize(s):
            return re.sub(r"[^\w]", "", s.casefold())
        url = query("https://itunes.apple.com/search", term=name, entity="album", country="us", limit=28)
        selected = []
        try:
            matches = get(url)["results"]
        except RuntimeError as error:
            print("Apple Music", name, error, flush=True)
            return
        for row in matches:
            if normalize(row.get("artistName", "")) != normalize(name) or not row.get("collectionViewUrl"):
                continue
            album = row["collectionName"].strip()
            if len(album) < 2 or re.search(r"(deluxe|bonus|remaster|live|version|anniversary|hits|best of|complete|karaoke|[([]|\bEP\b|single)", album, re.I):
                continue
            if not 7 <= row["trackCount"] <= 24 or album.casefold() in {a["collectionName"].strip().casefold() for a in selected}:
                continue
            selected.append(row)
            if len(selected) == 3:
                break
        for row in selected:
            album = row["collectionName"].strip()
            lookup = query("https://itunes.apple.com/lookup", id=row["collectionId"], country="us")
            add("Music", "Album track counts", f"{name} | {album}",
                f"How many tracks are on the U.S. Apple Music listing for {name}’s album “{album}”?",
                row["trackCount"], "tracks", "Apple Music", row["collectionViewUrl"], lookup)
    with ThreadPoolExecutor(max_workers=3) as pool:
        for _ in pool.map(artist, artists):
            pass


def exoplanets():
    page = "https://exoplanetarchive.ipac.caltech.edu/"
    base = page + "TAP/sync"
    names = ("51 Peg b|Proxima Cen b|TRAPPIST-1 b|TRAPPIST-1 c|TRAPPIST-1 d|TRAPPIST-1 e|TRAPPIST-1 f|"
             "TRAPPIST-1 g|TRAPPIST-1 h|Kepler-22 b|Kepler-16 b|Kepler-452 b|Kepler-186 f|Kepler-62 f|"
             "Kepler-69 c|Kepler-10 b|Kepler-10 c|Kepler-11 b|Kepler-20 e|Kepler-20 f|55 Cnc e|"
             "HD 209458 b|HD 189733 b|HD 40307 g|WASP-12 b|WASP-17 b|WASP-39 b|WASP-76 b|"
             "WASP-96 b|WASP-107 b|WASP-121 b|K2-18 b|LHS 1140 b|TOI-700 d|TOI-700 e|"
             "GJ 1214 b|GJ 436 b|GJ 581 c|GJ 667 C c|GJ 504 b|"
             "HR 8799 b|HR 8799 c|HR 8799 d|HR 8799 e|bet Pic b|"
             "AU Mic b|Barnard b|TOI-270 d|HIP 65426 b|Pi Men c|HAT-P-7 b|"
             "CoRoT-7 b|KELT-9 b|WASP-18 b|WASP-43 b|Kepler-90 i|Kepler-9 b|"
             "Kepler-37 b|Kepler-138 d|K2-141 b|K2-229 b|L 98-59 b|TOI-1231 b|"
             "HD 219134 b|ups And b|tau Boo b|HD 80606 b|HD 21749 b|"
             "HD 95338 b|BD+20 594 b|LTT 1445 A b|GJ 3470 b|"
             "Kepler-47 c|TOI-178 g|TOI-561 b|L 168-9 b|LHS 475 b|GJ 1132 b").split("|")
    filter_names = ",".join("'" + x + "'" for x in names)
    fields = "pl_name,disc_year,pl_orbper,pl_rade,sy_dist"
    evidence = query(base, query=f"select {fields} from pscomppars where pl_name in ({filter_names})", format="json")
    for i, row in enumerate(sorted(get(evidence), key=lambda p: p["pl_name"])):
        name = row["pl_name"]
        url = page + "overview/" + quote(name, safe="")
        specific = query(base, query=f"select {fields} from pscomppars where pl_name = '{name}'", format="json")
        if row["pl_orbper"] and i % 3 != 1 and row["pl_orbper"] >= 0.1:
            add("Space", "Exoplanet orbits", name,
                f"How many Earth days does exoplanet {name} take to orbit its star, to one decimal place?",
                row["pl_orbper"], "Earth days", "NASA Exoplanet Archive", url, specific, 1)
        elif row["pl_rade"] and row["pl_rade"] >= 0.25:
            add("Space", "Exoplanet radii", name,
                f"How many Earth radii is the radius of exoplanet {name}, to one decimal place?",
                row["pl_rade"], "Earth radii", "NASA Exoplanet Archive", url, specific, 1)


def energy():
    base = "https://www.eia.gov/totalenergy/data/browser/"
    for table, series in [
        ("T01.01", {"TETCBUS": ("US total energy use", "consume in total", "of energy"),
                    "FFPRBUS": ("US fossil fuel production", "produce from fossil fuels", "of energy")}),
        ("T10.01", {"REPRBUS": ("US renewable energy production", "produce from renewable sources", "of energy")}),
    ]:
        url = query(base + "csv.php", tbl=table)
        page = base + "#/?f=A&start=1973&end=2024&charted=0&l=1"
        for row in csv.DictReader(io.StringIO(fetch(url).decode("utf-8-sig"))):
            if not row["YYYYMM"].endswith("13") or row["MSN"] not in series or not re.fullmatch(r"-?[0-9.]+", row["Value"]):
                continue
            year = int(row["YYYYMM"][:4])
            if year not in [1973,1975,1980,1985,1990,1995,2000,2005,2008,2010,2015,2019,2020,2021,2022,2023,2024]:
                continue
            family, phrase, of_energy = series[row["MSN"]]
            add("Technology", family, str(year),
                f"How many quadrillion BTU {of_energy} did the United States {phrase} in {year}, to one decimal place?",
                row["Value"], "quadrillion BTU", "U.S. Energy Information Administration", page, url, 1)
