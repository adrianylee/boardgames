"""Build a deterministic deck from public source snapshots. Python 3.10+, stdlib only."""
import os
import csv
import hashlib
import io
import json
import re
import threading
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path
from urllib.parse import urlencode, quote
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".question-cache"
BANK = ROOT / "data" / "questions.json"
questions = []
guard = threading.Lock()


def fetch(url):
    key = hashlib.sha256(url.encode()).hexdigest()
    p = CACHE / key
    if not p.exists():
        if os.environ.get("WITS_DECK_OFFLINE") == "1":
            raise RuntimeError(f"Missing cached response: {url}")
        error = None
        for attempt in range(3):
            try:
                with urlopen(Request(url, headers={"User-Agent":"Mozilla/5.0 (compatible; WitsAndWagers/1.0)"}), timeout=30) as r:
                    data = r.read()
                tmp = p.with_suffix("." + str(threading.get_ident()))
                tmp.write_bytes(data)
                tmp.replace(p)
                return data
            except (OSError, TimeoutError) as exc:
                error = exc
                time.sleep(attempt + 1)
        raise RuntimeError(f"{url}: {error}")
    return p.read_bytes()


def get(url):
    return json.loads(fetch(url))


def query(base, **params):
    return base + "?" + urlencode(params)


def add(category, family, subject, prompt, raw, unit, publisher, page, evidence=None, decimals=None):
    if raw is None or raw == "":
        return
    n = Decimal(str(raw))
    if not n.is_finite() or abs(n) > 10**15:
        return
    source = {"publisher": publisher, "url": page, "evidence": evidence or page}
    if decimals is not None:
        n = n.quantize(Decimal(10) ** -decimals, rounding=ROUND_HALF_UP)
        source["sourceValue"] = str(raw)
        source["roundingPlaces"] = decimals
    answer = int(n) if n == int(n) else float(n)
    key = family + "|" + subject
    record = {
        "id": hashlib.sha256(key.encode()).hexdigest()[:16],
        "category": category, "family": family, "subject": subject, "prompt": prompt,
        "answer": answer, "unit": unit, "source": source
    }
    with guard:
        questions.append(record)


COUNTRIES = dict(part.split(":", 1) for part in (
    "USA:the United States|CAN:Canada|MEX:Mexico|BRA:Brazil|ARG:Argentina|CHL:Chile|PER:Peru|COL:Colombia|"
    "CUB:Cuba|CRI:Costa Rica|URY:Uruguay|VEN:Venezuela|ECU:Ecuador|DOM:the Dominican Republic|JAM:Jamaica|"
    "GBR:the United Kingdom|IRL:Ireland|FRA:France|ESP:Spain|PRT:Portugal|DEU:Germany|ITA:Italy|"
    "GRC:Greece|NLD:the Netherlands|BEL:Belgium|CHE:Switzerland|AUT:Austria|DNK:Denmark|SWE:Sweden|"
    "NOR:Norway|FIN:Finland|ISL:Iceland|POL:Poland|CZE:Czechia|HUN:Hungary|ROU:Romania|UKR:Ukraine|"
    "RUS:Russia|TUR:Türkiye|SRB:Serbia|HRV:Croatia|BGR:Bulgaria|EST:Estonia|LTU:Lithuania|LVA:Latvia|"
    "AUS:Australia|NZL:New Zealand|CHN:China|JPN:Japan|KOR:South Korea|VNM:Vietnam|THA:Thailand|"
    "IDN:Indonesia|PHL:the Philippines|MYS:Malaysia|SGP:Singapore|KHM:Cambodia|IND:India|PAK:Pakistan|"
    "BGD:Bangladesh|LKA:Sri Lanka|NPL:Nepal|KAZ:Kazakhstan|MNG:Mongolia|ISR:Israel|JOR:Jordan|"
    "SAU:Saudi Arabia|ARE:the United Arab Emirates|IRN:Iran|IRQ:Iraq|EGY:Egypt|MAR:Morocco|TUN:Tunisia|"
    "DZA:Algeria|ZAF:South Africa|KEN:Kenya|ETH:Ethiopia|NGA:Nigeria|GHA:Ghana|SEN:Senegal|"
    "TZA:Tanzania|UGA:Uganda|MDG:Madagascar|RWA:Rwanda|ZWE:Zimbabwe|NAM:Namibia"
).split("|"))


def world_bank():
    indicators = [
        ("SP.POP.TOTL", 2020, "World", "Population", "How many people lived in {name} in {year}, according to the World Bank?", "people", 0),
        ("SP.DYN.LE00.IN", 2022, "Health", "Life expectancy", "In {name} in {year}, what was life expectancy at birth, to the nearest year?", "years", 0),
        ("IT.NET.USER.ZS", 2016, "Technology", "Internet use", "In {year}, what percentage of people in {name} used the internet, to the nearest percentage point?", "%", 0),
        ("SP.URB.TOTL.IN.ZS", 2023, "World", "Urban population", "What percentage of people in {name} lived in urban areas in {year}, to the nearest percentage point?", "%", 0),
        ("EG.ELC.RNEW.ZS", 2021, "Technology", "Renewable electricity", "What percentage of electricity generated in {name} in {year} came from renewable sources, to the nearest percentage point?", "%", 0),
        ("SP.POP.65UP.TO.ZS", 2023, "Health", "Older population", "What percentage of people in {name} were age 65 or older in {year}, to the nearest percentage point?", "%", 0),
        ("EN.ATM.CO2E.PC", 2020, "Climate", "Carbon emissions", "In {year}, how many metric tons of carbon dioxide did {name} emit per person, to one decimal place?", "metric tons per person", 1),
        ("AG.LND.FRST.ZS", 2022, "Nature", "Forest area", "What percentage of {name}'s land area was covered by forest in {year}, to the nearest percentage point?", "%", 0),
        ("SP.POP.DPND", 2023, "World", "Age dependency", "In {name} in {year}, for every 100 people ages 15–64, how many people were either younger than 15 or older than 64? Round to a whole person.", "people per 100", 0),
    ]
    def load(item):
        ind, year, cat, family, template, unit, decimals = item
        url = query(f"https://api.worldbank.org/v2/country/all/indicator/{ind}", date=year, format="json", per_page=500)
        try:
            data = get(url)
        except RuntimeError as error:
            print("World Bank", ind, error, flush=True)
            return
        if len(data) < 2 or not data[1]:
            return
        for row in data[1]:
            iso = row["countryiso3code"]
            if iso not in COUNTRIES or row["value"] is None:
                continue
            name = COUNTRIES[iso]
            page = f"https://data.worldbank.org/indicator/{ind}?locations={row['country']['id']}"
            specific = query(f"https://api.worldbank.org/v2/country/{iso}/indicator/{ind}", date=year, format="json")
            add(cat, family, iso, template.format(name=name, year=year), row["value"], unit,
                "World Bank Open Data", page, specific, decimals)
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(load, indicators))


def heritage():
    evidence = "https://whc.unesco.org/en/list/xml/"
    root = ET.fromstring(fetch(evidence))
    # Filter to relatively recognizable sites; a fixed list avoids relying on an opaque fame score.
    needles = ("pyramid", "machu picchu", "iguazu", "iguaçu", "great wall", "venice", "colosseum",
       "florence", "pompeii", "tower of london", "stonehenge", "versailles", "mont-saint-michel", "london",
       "edinburgh", "bath", "westminster", "alhambra", "santiago de compostela", "sagrada", "gaudí",
       "acropolis", "olympia", "delphi", "rhodes", "petra", "wadi rum", "jerusalem", "taj mahal",
       "agra", "hampi", "angkor", "bali", "komodo", "borobudur", "ha long", "hoi an", "hạ long",
       "himeji", "kyoto", "hiroshima", "fuji", "mount fuji", "nara", "chichen", "chichén",
       "teotihuacan", "oaxaca", "havana", "galápagos", "easter island", "rapa nui", "patagonia",
       "yellowstone", "yosemite", "grand canyon", "everglades", "liberty", "independence hall",
       "canadian rocky", "niagara", "banff", "redwood", "mammoth cave", "hawai", "sydney opera",
       "great barrier", "uluru", "uluṟu", "kakadu", "tasmanian", "milford", "tongariro", "te wahipounamu",
       "serengeti", "ngorongoro", "kilimanjaro", "victoria falls", "robben island", "table mountain",
       "okavango", "marrakesh", "timbuktu", "abu simbel", "thebes", "luxor", "lalibela",
       "forbidden city", "imperial palaces", "terracotta", "qing", "gugong", "sichuan", "himalaya", "everest",
       "lhasa", "lake baikal", "kremlin", "red square", "st petersburg", "saint petersburg",
       "salzburg", "vienna", "prague", "budapest", "krak", "auschwitz", "dubrovnik",
       "brugge", "brussels", "amsterdam", "rotterdam", "copenhagen", "bergen", "stockholm",
       "dresden", "cologne", "aachen", "berlin", "potsdam", "reykjav", "surtsey", "thingvellir",
       "þingvellir", "são paulo", "rio de janeiro", "brasília", "cusco", "cuzco", "lima", "quito",
       "cartagena", "hagia", "istanbul", "cappadocia", "ephesus", "carthage", "dubai", "mecca",
       "singapore", "penang", "malacca", "delhi", "mumbai", "goa", "jaipur", "sri lanka", "kathmandu",
       "valparaíso", "lisbon", "porto", "sintra", "toledo", "seville", "córdoba", "segovia", "barcelona",
       "dolomites", "etna", "pisa", "siena", "ravenna", "verona", "naples", "rome", "vatican", "ferrara",
       "amalfi", "bruges", "versailles", "geneva", "montreal", "québec", "liverpool", "greenwich", "kew",
       "falkland", "bikini atoll", "fiji", "samoa", "antarctic", "vietnam", "gibraltar", "grand pré")
    for row in root.findall("row"):
        name = re.sub(r"</?[^>]+>", "", row.findtext("site", "")).strip()
        name = " ".join(name.split())
        year = row.findtext("date_inscribed")
        page = row.findtext("http_url")
        if not name or not year or not page or not any(x in name.casefold() for x in needles):
            continue
        add("Culture", "World Heritage listings", name,
            f"In what year did UNESCO first put {name} on its World Heritage List?",
            year, "year", "UNESCO World Heritage Centre", page, evidence)


def climate():
    base = "https://www.ncei.noaa.gov/access/monitoring/climate-at-a-glance"
    for code, family, prompt, unit, decimals in [
        ("tavg", "US average temperatures", "What was the average temperature across the contiguous United States in {year}, to the nearest degree Fahrenheit?", "°F", 0),
        ("pcp", "US annual precipitation", "How many inches of precipitation did the contiguous United States average in {year}, to the nearest inch?", "inches", 0),
    ]:
        page = f"{base}/national/time-series/110/{code}/12/12/1926-2024"
        data = get(page + ".json")["data"]
        for year in [1927, 1930, 1933, 1934, 1936, 1940, 1945, 1948, 1950, 1955, 1960, 1965, 1969, 1970, 1975, 1980, 1985, 1988, 1990, 1993, 1995, 1998, 2000, 2005, 2010, 2012, 2015, 2016, 2020, 2023, 2024]:
            row = data.get(str(year), data.get(f"{year}12"))
            if row:
                add("Climate", family, str(year), prompt.format(year=year), row["value"], unit,
                    "NOAA National Centers for Environmental Information", page, page + ".json", decimals)


def hurricanes():
    page = "https://www.nhc.noaa.gov/data/#hurdat"
    directory = "https://www.nhc.noaa.gov/data/hurdat/"
    listing = fetch(directory).decode("latin1")
    names = set(re.findall(r'href="(hurdat2-1851-20[0-9]{2}-[0-9]+\.txt)"', listing))
    url = directory + sorted(names, reverse=True)[0]
    counts = Counter()
    major = {}
    key = None
    for row in csv.reader(fetch(url).decode("ascii").splitlines()):
        if len(row) < 4:
            continue
        if re.fullmatch(r"AL\d{6}", row[0].strip()):
            key = (row[0].strip(), row[1].strip().title())
            major[key] = [0, 2000, False]
            continue
        if not key or len(row) < 8:
            continue
        if row[3].strip() in {"TS", "HU", "SS"}:
            major[key][0] = max(major[key][0], int(row[6]))
        if row[3].strip() == "HU" and int(row[6]) >= 64:
            major[key][2] = True
        if int(row[7]) > 0:
            major[key][1] = min(major[key][1], int(row[7]))
    famous = {"Andrew","Katrina","Camille","Sandy","Harvey","Irma","Maria","Ike","Hugo","Rita","Wilma",
        "Floyd","Michael","Ian","Ida","Dorian","Matthew","Ivan","Charley","Isabel","Fran","Allen","Agnes",
        "David","Frederic","Bob","Gloria","Opal","Klaus","Katrina","Florence","Laura","Helene","Milton","Beryl",
        "Mitch","Gilbert","Joan","Fifi","Janet","Hattie","Dean","Felix","Gustav","Paloma","Iota","Eta","Otis",
        "Hanna","Nate","Joaquin","Tomas","Luis","Marilyn","Georges","Lenny","Michelle","Jeanne","Dennis",
        "Emily","Irene","Nicole","Hazel","Audrey","Diane","Donna","Betsy","Beulah","Celia","Carmen","Alicia"}
    for (ident, name), (wind, _pressure, reached_hurricane) in major.items():
        year = int(ident[-4:])
        if reached_hurricane:
            counts[year] += 1
        if year < 1950 or year > 2024 or wind < 85 or name not in famous:
            continue
        add("Climate", "Hurricane winds", f"{name} {year}",
            f"What maximum sustained wind speed, in knots, does NOAA record for Atlantic Hurricane {name} in {year}?",
            wind, "knots", "NOAA National Hurricane Center", page, url)
    for year, count in counts.items():
        if 1945 <= year <= 2024 and (year % 2 == 0 or year >= 2000):
            add("Climate", "Atlantic hurricane counts", str(year),
                f"How many storms reached hurricane strength in the {year} Atlantic season, according to NOAA?",
                count, "hurricanes", "NOAA National Hurricane Center", page, url)


def earthquakes():
    base = "https://earthquake.usgs.gov/fdsnws/event/1/query"
    url = query(base, format="geojson", starttime="1926-11-13", endtime="2025-01-01",
                minmagnitude=7.5, orderby="magnitude")
    for item in get(url)["features"]:
        p = item["properties"]
        from datetime import datetime, timezone
        date = datetime.fromtimestamp(p["time"] / 1000, timezone.utc).strftime("%B %d, %Y").replace(" 0", " ")
        place = (p["place"] or "").strip()
        if not place or p["mag"] < 7.7 or "region" in place.lower() and p["mag"] < 8:
            continue
        # Include both place and date because several earthquakes have the same regional name.
        add("Nature", "Major earthquakes", item["id"],
            f"What magnitude does the USGS list for the {date} earthquake it locates as “{place}”? Give one decimal place.",
            p["mag"], "magnitude", "U.S. Geological Survey", p["url"], p["detail"], 1)
