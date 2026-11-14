from build_questions import add, fetch, get, query, COUNTRIES
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from html.parser import HTMLParser
from urllib.parse import urljoin, quote
import csv
import io
import re


class Rows(HTMLParser):
    """Extract visible table cells and links, regardless of site styling."""
    def __init__(self, content):
        super().__init__()
        self.rows = []
        self.row = None
        self.cell = None
        self.feed(content)

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.row = []
        elif tag in {"td", "th"} and self.row is not None:
            self.cell = [[], []]
        elif tag == "a" and self.cell is not None:
            href = dict(attrs).get("href")
            if href:
                self.cell[1].append(href)

    def handle_data(self, data):
        if self.cell is not None:
            self.cell[0].append(data)

    def handle_endtag(self, tag):
        if tag in {"td", "th"} and self.cell is not None and self.row is not None:
            self.row.append((" ".join("".join(self.cell[0]).split()), self.cell[1]))
            self.cell = None
        elif tag == "tr" and self.row is not None:
            self.rows.append(self.row)
            self.row = None


def box_office():
    base = "https://www.boxofficemojo.com"
    for offset in (0, 200, 400):
        url = query(base + "/chart/top_lifetime_gross/", area="XWW", offset=offset)
        for row in Rows(fetch(url).decode("utf-8")).rows:
            if len(row) < 4:
                continue
            rank, _ = row[0]
            title, links = row[1]
            gross, _ = row[2]
            year, _ = row[3]
            if not (rank.isdecimal() and year.isdecimal() and re.fullmatch(r"\$[\d,]+", gross) and links):
                continue
            year = int(year)
            # Preserve the cited chart date and explicitly count rereleases.
            if not 1975 <= year <= 2024 or not 1 <= int(rank) <= 450:
                continue
            if title.endswith(" 3D") or re.search(r"\((?:20|19)\d{2}\)$", title):
                continue
            millions = Decimal(gross.replace(",", "").lstrip("$")) / 10**6
            if millions < 100:
                continue
            add("Movies", "Worldwide movie grosses", f"{title} {year}",
                f"As of November 2026, how much had “{title}” ({year}) earned at the worldwide box office, according to Box Office Mojo? Give the nearest million U.S. dollars.",
                millions, "million USD", "Box Office Mojo", urljoin(base, links[0]), url, 0)


def owid():
    base = "https://ourworldindata.org/grapher/"
    indicators = [
        ("share-of-individuals-using-the-internet", 2016, "Technology", "Internet use",
         "What percentage of people in {name} used the internet in {year}, to the nearest percentage point?", "%", 0),
        ("share-of-electricity-production-from-renewable-sources", 2022, "Technology", "Renewable electricity",
         "What percentage of electricity generated in {name} in {year} came from renewable sources, to the nearest percentage point?", "%", 0),
        ("co-emissions-per-capita", 2022, "Climate", "Carbon emissions",
         "In {year}, how many metric tons of fossil carbon dioxide emissions did {name} produce per person, to one decimal place? Exclude land-use change.", "metric tons per person", 1),
        ("forest-area-as-share-of-land-area", 2022, "Nature", "Forest area",
         "What percentage of the land area in {name} was covered by forest in {year}, to the nearest percentage point?", "%", 0),
        ("child-mortality", 2000, "Health", "Child mortality",
         "In {name} in {year}, what percentage of children died before age five, to one decimal place?", "%", 1),
    ]
    for slug, year, cat, family, prompt, unit, decimals in indicators:
        page = base + slug
        url = page + ".csv"
        try:
            reader = csv.DictReader(io.StringIO(fetch(url).decode("utf-8-sig")))
            columns = [f for f in reader.fieldnames if f not in {"Entity", "Code", "Year"} and not f.endswith("(Annotations)")]
            if len(columns) != 1:
                print("Skip unexpected OWID fields", slug, columns, flush=True)
                continue
            for row in reader:
                if row["Code"] not in COUNTRIES or row["Year"] != str(year):
                    continue
                val = row[columns[0]]
                if val:
                    add(cat, family, row["Code"], prompt.format(name=COUNTRIES[row["Code"]], year=year), val,
                        unit, "Our World in Data", page + "?time=" + str(year) + "&country=" + row["Code"], url, decimals)
        except Exception as error:
            print(slug, repr(error), flush=True)


def solar_system():
    # NASA JPL's individual object lookup gives physical units and an orbit epoch.
    objects = {"1":"Ceres","2":"Pallas","3":"Juno","4":"Vesta","5":"Astraea","6":"Hebe","7":"Iris",
        "8":"Flora","9":"Metis","10":"Hygiea","11":"Parthenope","12":"Victoria","13":"Egeria",
        "16":"Psyche","21":"Lutetia","22":"Kalliope","24":"Themis","31":"Euphrosyne",
        "52":"Europa","65":"Cybele","87":"Sylvia","90":"Antiope","107":"Camilla","153":"Hilda",
        "216":"Kleopatra","243":"Ida","253":"Mathilde","433":"Eros","511":"Davida","588":"Achilles",
        "624":"Hektor","704":"Interamnia","951":"Gaspra","1862":"Apollo","2060":"Chiron",
        "3200":"Phaethon","4179":"Toutatis","9969":"Braille","25143":"Itokawa","25352":"Brianmay",
        "65803":"Didymos","99942":"Apophis","101955":"Bennu","162173":"Ryugu","134340":"Pluto",
        "136108":"Haumea","136199":"Eris","136472":"Makemake","50000":"Quaoar","90377":"Sedna",
        "486958":"Arrokoth","1P":"Halley","2P":"Encke","9P":"Tempel 1","19P":"Borrelly",
        "21P":"Giacobini–Zinner","55P":"Tempel–Tuttle","67P":"Churyumov–Gerasimenko",
        "81P":"Wild 2","103P":"Hartley 2","109P":"Swift–Tuttle","C/1995 O1":"Hale–Bopp",
        "C/1996 B2":"Hyakutake","C/2020 F3":"NEOWISE","46P":"Wirtanen"}
    def load(item):
        ident, name = item
        url = query("https://ssd-api.jpl.nasa.gov/sbdb.api", sstr=ident, **{"phys-par":"true"})
        data = get(url)
        page = "https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=" + quote(ident)
        kind = data.get("object", {}).get("kind", "")
        noun = "comet" if kind.startswith("c") else "small Solar System body"
        if ident in {"134340","136108","136199","136472","1"}:
            noun = "dwarf planet"
        values = {x["name"]: x for x in data.get("phys_par", [])}
        diameter = values.get("diameter")
        if diameter and diameter.get("units") == "km" and diameter.get("value") not in {None, ""}:
            d = Decimal(diameter["value"])
            if d >= 0.1:
                decimals = 0 if d >= 10 else 1
                ask = "to the nearest kilometer" if decimals == 0 else "to one decimal place"
                add("Space", "Solar System object sizes", ident,
                    f"What diameter does NASA JPL list for the {noun} {name}, in kilometers {ask}?",
                    d, "km", "NASA Jet Propulsion Laboratory", page, url, decimals)
                return
        orbital = next((x for x in data.get("orbit", {}).get("elements", []) if x["name"] == "per" and x["units"] == "d"), None)
        if orbital:
            period = Decimal(orbital["value"]) / Decimal("365.25")
            if 1 <= period <= 100_000:
                add("Space", "Solar System orbits", ident,
                    f"How many Earth years does the {noun} {name} take to go around the Sun, to the nearest year?",
                    period, "Earth years", "NASA Jet Propulsion Laboratory", page, url, 0)
    with ThreadPoolExecutor(max_workers=4) as pool:
        for _ in pool.map(load, objects.items()):
            pass
