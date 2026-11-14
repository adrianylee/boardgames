"""Additional stable, dated source tables and computed record extracts."""
import csv
from concurrent.futures import ThreadPoolExecutor
import io
import math
import re
from build_questions import fetch
from expand_deck import card, safe

SCI = "Science & technology"
EVE = "Everyday"

def consumer():
    url = "https://www.bls.gov/news.release/archives/cesan_12192025.pdf"
    amounts = {"groceries": 6224, "cereal and bakery products": 779, "meat, poultry, fish, and eggs": 1414,
        "dairy products": 631, "fruits and vegetables": 953, "restaurant meals, takeout, and other food away from home": 3945,
        "alcoholic beverages": 643, "lodging away from home": 1347, "apparel and related services": 2001,
        "gasoline": 2411, "vehicle insurance": 1993, "public and other transportation": 1131,
        "health insurance": 4055, "medical services": 1252, "drugs": 658, "medical supplies": 233,
        "entertainment": 3609, "personal care products and services": 978, "reading material": 125,
        "education": 1569, "tobacco products and smoking supplies": 352, "cash contributions": 2292,
        "life and other personal insurance": 575, "retirement plan contributions": 1991}
    for subject, value in amounts.items():
        yield card(EVE, "Everyday Life", "U.S. spending by expense", subject,
                   f"How many dollars did the average U.S. household or other consumer unit spend on {subject} in 2024?",
                   value, "USD", "U.S. Bureau of Labor Statistics", url,
                   f"Consumer Expenditures – 2024, Table A, 2024 column: ${value:,}.", "medium", subject, "household spending")

def soccer():
    from collections import Counter
    clubs = {"Man United": "Manchester United", "Man City": "Manchester City", "Arsenal": "Arsenal", "Liverpool": "Liverpool",
             "Chelsea": "Chelsea", "Leicester": "Leicester City", "Tottenham": "Tottenham Hotspur", "Newcastle": "Newcastle United"}
    picks = {2003: ["Arsenal", "Chelsea"], 2004: ["Chelsea", "Arsenal"], 2007: ["Man United", "Liverpool"],
             2011: ["Man City", "Man United", "Tottenham"], 2013: ["Liverpool", "Man City"],
             2015: ["Leicester", "Tottenham", "Arsenal"], 2016: ["Chelsea", "Tottenham"],
             2017: ["Man City", "Liverpool", "Man United"], 2018: ["Man City", "Liverpool"],
             2019: ["Liverpool", "Leicester"], 2021: ["Liverpool", "Man City"], 2022: ["Arsenal", "Newcastle"],
             2023: ["Man City", "Arsenal", "Newcastle", "Liverpool"]}
    def season(start):
        end = str(start + 1)[-2:]
        api = f"https://www.football-data.co.uk/mmz4281/{str(start)[-2:]}{end}/E0.csv"
        source = f"https://www.premierleague.com/en/tables/premier-league/{start}-{end}/all-matchweeks"
        rows = [r for r in csv.DictReader(io.StringIO(fetch(api).decode("latin-1"))) if r.get("FTHG", "").isdigit()]
        assert len(rows) == 380
        goals, wins, draws = Counter(), Counter(), Counter()
        for r in rows:
            home, away = r["HomeTeam"], r["AwayTeam"]
            a, b = int(r["FTHG"]), int(r["FTAG"])
            goals[home] += a
            goals[away] += b
            if a == b:
                draws.update([home, away])
            else:
                wins[home if a > b else away] += 1
        for i, club in enumerate(picks[start]):
            team = clubs[club]
            key = ("goals", "wins", "draws")[i % 3]
            value = (goals, wins, draws)[i % 3][club]
            prompt = f"How many {key} did {team} finish with in the {start}–{end} English Premier League season?"
            yield card("Sports", "Sports", "Premier League season " + key, f"{team}|{start}", prompt, value, key, "Premier League", source,
                       f"Season totals computed from all 380 final scores; match dataset: {api}", "medium" if key == "goals" else "easy",
                       team, "soccer")
    with ThreadPoolExecutor(5) as pool:
        yield from (q for result in pool.map(lambda year: safe(season, year), picks) for q in result)

def distances():
    url = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_populated_places_simple.geojson"
    from build_questions import get
    raw = get(url)
    cities = {row["properties"]["name"].lower(): row["geometry"]["coordinates"] for row in raw["features"]}
    pairs = """New York:Washington, D.C.|New York:Toronto|Miami:Havana|Miami:Nassau|Chicago:Detroit|Chicago:Toronto|Los Angeles:Las Vegas|Los Angeles:San Diego|San Francisco:Los Angeles|Seattle:Vancouver|San Francisco:Seattle|Boston:New York|Houston:Dallas|Dallas:Oklahoma City|Denver:Salt Lake City|Detroit:Buffalo|Phoenix:Las Vegas|Vancouver:Calgary|Toronto:Montreal|Montreal:Boston|Mexico City:Guadalajara|Mexico City:Havana|Panama City:Bogota|Lima:Quito|Santiago:Buenos Aires|Rio de Janeiro:Sao Paulo|Brasilia:Rio de Janeiro|Buenos Aires:Montevideo|Lima:Santiago|Lisbon:Madrid|Madrid:Barcelona|Barcelona:Paris|Paris:Brussels|Brussels:Amsterdam|Amsterdam:Berlin|Berlin:Prague|Prague:Vienna|Vienna:Budapest|Rome:Naples|Rome:Florence|Milan:Venice|Athens:Istanbul|Zurich:Munich|Geneva:Paris|Copenhagen:Stockholm|Stockholm:Oslo|Oslo:Bergen|Helsinki:Tallinn|Warsaw:Berlin|Istanbul:Ankara|Dubai:Abu Dhabi|Dubai:Doha|Cairo:Alexandria|Cairo:Athens|Jerusalem:Amman|Nairobi:Kampala|Cape Town:Johannesburg|Casablanca:Marrakech|Casablanca:Lisbon|Johannesburg:Maputo|Mumbai:Pune|New Delhi:Kathmandu|Dhaka:Kolkata|Karachi:Mumbai|Bangkok:Phnom Penh|Bangkok:Hanoi|Singapore:Kuala Lumpur|Jakarta:Singapore|Taipei:Hong Kong|Hong Kong:Manila|Beijing:Seoul|Seoul:Tokyo|Tokyo:Osaka|Beijing:Shanghai|Sydney:Canberra|Sydney:Melbourne|Melbourne:Adelaide|Auckland:Wellington|Christchurch:Wellington""".split("|")
    for pair in pairs:
        a, b = sorted(pair.split(":"))
        if a.lower() not in cities or b.lower() not in cities:
            continue
        (x1, y1), (x2, y2) = [[math.radians(n) for n in cities[k.lower()]] for k in (a, b)]
        h = math.sin((y2-y1)/2)**2 + math.cos(y1)*math.cos(y2)*math.sin((x2-x1)/2)**2
        miles = 2 * 3958.7613 * math.asin(math.sqrt(h))
        yield card(SCI, "Measurements", "City center distances", "|".join(sorted((a, b))),
                   f"How many miles apart are {a} and {b} in a straight line, center to center? Round to the nearest mile.",
                   miles, "miles", "Natural Earth", "https://www.naturalearthdata.com/downloads/110m-cultural-vectors/110m-populated-places/",
                   f"Great-circle distance from Natural Earth points; unrounded: {miles:.4f} miles.", "medium", a, b, "city distance", places=0)

def nintendo():
    for slug, system, limit in [("switch", "Nintendo Switch", 12), ("3ds", "Nintendo 3DS", 7), ("wiiu", "Wii U", 7)]:
        url = f"https://www.nintendo.co.jp/ir/en/finance/software/{slug}.html"
        html = fetch(url).decode()
        snapshot = re.search(r"As of ([A-Za-z]+ \d{1,2}, \d{4})", html)
        if not snapshot:
            continue
        when = snapshot[1]
        rows = re.findall(r'class="sales_title"[^>]*>(.*?)</p>\s*<p class="sales_value">\s*<span>([\d.,]+)</span>\s*million', html, re.I|re.S)
        for name, total in rows[:limit]:
            from html import unescape
            name = unescape(re.sub(r"<[^>]*>", "", name)).strip()
            total = total.replace(",", "")
            yield card(SCI, "Technology", "Nintendo lifetime game sales", name,
                       f"By {when}, how many million copies of “{name}” had Nintendo sold worldwide for {system}?",
                       total, "million copies", "Nintendo", url, f"Publisher's cumulative sell-in figure: {total} million.", "medium", name, "nintendo")

def grocery_prices():
    from build_questions import get
    # Codes are from the BLS CPI Average Price Data item definitions.
    products = [
        ("a dozen large Grade A eggs", "708111"), ("a gallon of whole milk", "709112"),
        ("a pound of fresh whole chicken", "706111"), ("a pound of sliced bacon", "704111"),
        ("a pound of stick butter", "FS1101"), ("a pound of natural cheddar", "710212"),
        ("a half-gallon of prepackaged ice cream", "710411"), ("eight ounces of yogurt", "FJ4101"),
        ("a pound of bananas", "711211"), ("a pound of navel oranges", "711311"),
        ("a pound of lemons", "711412"), ("a pound of white potatoes", "712112"),
        ("a pound of iceberg lettuce", "712211"), ("a pound of field-grown tomatoes", "712311"),
        ("a pound of fresh broccoli", "712412"), ("a pound of granulated white sugar", "715211"),
        ("a 2-liter bottle of soda", "FN1101"), ("a pound of ground roast coffee", "717311"),
        ("a pound of potato chips", "718311"), ("one kilowatt-hour of electricity", "72610"),
    ]
    def price(item):
        name, code = item
        sid = "APU0000" + code
        api = f"https://api.bls.gov/publicAPI/v2/timeseries/data/{sid}?startyear=2024&endyear=2024"
        rows = get(api)["Results"]["series"][0]["data"]
        match = next((r for r in rows if r["year"] == "2024" and r["period"] == "M12"), None)
        if match is None:
            return
        yield card(EVE, "Everyday Life", "Typical U.S. retail prices", name,
                   f"What was the U.S. urban average price in December 2024 for {name}? Give dollars to the nearest cent.",
                   match["value"], "USD", "U.S. Bureau of Labor Statistics", api,
                   f"Average Price series {sid}, December 2024.", "medium", name, "retail prices", places=2)
    with ThreadPoolExecutor(6) as pool:
        yield from (q for result in pool.map(lambda item: safe(price, item), products) for q in result)

def rail():
    from build_questions import get, query, COUNTRIES
    code = "IS.RRS.TOTL.KM"
    api = query(f"https://api.worldbank.org/v2/country/all/indicator/{code}", date=2021, format="json", per_page=500)
    for row in get(api)[1]:
        name = COUNTRIES.get(row["countryiso3code"])
        if not name or not row["value"] or row["value"] < 1000:
            continue
        yield card(SCI, "Technology", "National railway route lengths", name,
                   f"In 2021, how many kilometers of railway routes were in operation in {name}, according to the World Bank?",
                   row["value"], "km", "World Bank / International Union of Railways",
                   f"https://data.worldbank.org/indicator/{code}?locations={row['country']['id']}",
                   f"World Bank indicator {code}, 2021; routes are counted once regardless of parallel tracks.",
                   "hard", name, "railway lengths")

def time_use():
    url = "https://www.bls.gov/news.release/archives/atus_06272024.htm"
    # All-person, all-day column of Table 1; minutes calculated from reported hours.
    hours = {
        "sleeping, including naps": "9.07", "eating and drinking": "1.20", "housework": ".61",
        "preparing food and cleaning up afterward": ".65", "lawn and garden care": ".17",
        "managing their households": ".13", "shopping for consumer goods": ".31",
        "getting professional or personal care services": ".08", "helping or caring for children in their household": ".38",
        "attending classes": ".21", "doing homework or research": ".16", "volunteering through organizations": ".10",
        "socializing and communicating": ".57", "watching television": "2.67",
        "participating in sports, exercise, or recreation": ".31", "phone calls, mail, and email": ".16",
    }
    from decimal import Decimal
    for name, raw in hours.items():
        yield card(EVE, "Everyday Life", "U.S. daily time use", name,
                   f"In the 2023 U.S. time-use survey, how many minutes a day did people ages 15 and up spend on {name}, on average? Round to the nearest minute.",
                   Decimal(raw)*60, "minutes", "U.S. Bureau of Labor Statistics", url,
                   f"Table 1, average hours per day for all surveyed groups: {raw}.", "medium",
                   name, "daily time use", places=0)

def collect_more():
    jobs = (consumer, soccer, distances, nintendo, grocery_prices, rail, time_use)
    with ThreadPoolExecutor(6) as pool:
        return [q for result in pool.map(lambda job: safe(lambda _: job(), None), jobs) for q in result]
