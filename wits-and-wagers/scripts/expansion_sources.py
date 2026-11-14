"""Public record extraction for the 2024–25 numerical question expansion."""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import csv
from decimal import Decimal
from datetime import datetime
from html import unescape
import io
import re
from urllib.parse import urljoin
from build_questions import fetch, get, query
from expand_deck import card, safe, words

SCIENCE = "Science & technology"
POP = "Music & culture"

def planets(_):
    url = "https://nssdc.gsfc.nasa.gov/planetary/factsheet/"
    names = "Mercury Venus Earth Moon Mars Jupiter Saturn Uranus Neptune Pluto".split()
    # NASA Goddard metric table, March 18, 2025.
    table = {
        "Diameter": "4879 12104 12756 3475 6792 142984 120536 51118 49528 2376",
        "Density": "5429 5243 5514 3340 3934 1326 687 1270 1638 1850",
        "Gravity": "3.7 8.9 9.8 1.6 3.7 23.1 9.0 8.7 11.0 0.7",
        "Escape Velocity": "4.3 10.4 11.2 2.4 5.0 59.5 35.5 21.3 23.5 1.3",
        "Length of Day": "4222.6 2802.0 24.0 708.7 24.7 9.9 10.7 17.2 16.1 153.3",
        "Distance from Sun": "57.9 108.2 149.6 0.384 228.0 778.5 1432.0 2867.0 4515.0 5906.4",
        "Orbital Velocity": "47.4 35.0 29.8 1.0 24.1 13.1 9.7 6.8 5.4 4.7",
        "Mean Temperature": "167 464 15 -20 -65 -110 -140 -195 -200 -225",
    }
    for field, values in table.items():
        props = {
            "Diameter": ("What is the diameter of {name}, in kilometers?", "km", "medium"),
            "Length of Day": ("How many Earth hours does a solar day on {name} last?", "hours", "medium"),
            "Orbital Velocity": ("How fast does {name} travel in its orbit on average, in kilometers per second?", "km/s", "hard"),
            "Mean Temperature": ("What mean temperature does NASA give for {name}, in degrees Celsius?", "°C", "medium"),
            "Escape Velocity": ("How fast would you need to launch from {name} to escape its gravity without further thrust, in kilometers per second?", "km/s", "hard"),
            "Density": ("What is the average density of {name}, in kilograms per cubic meter? Water is 1,000.", "kg/m³", "hard"),
            "Gravity": ("What is the gravity on {name}, in meters per second squared? Earth is 9.8.", "m/s²", "medium"),
            "Distance from Sun": ("What is the average distance from {name} to the Sun, in millions of kilometers?", "million km", "medium"),
        }
        if field not in props:
            continue
        template, unit, level = props[field]
        for name, raw in zip(names, values.split()):
            raw = raw.replace(",", "").replace("*", "")
            if not re.fullmatch(r"-?\d+(?:\.\d+)?", raw) or name == "Earth" and field == "Gravity" or name == "Moon" and field in ("Distance from Sun", "Orbital Velocity"):
                continue
            yield card(SCIENCE, "Space", "Planetary " + field.lower(), name, template.format(name=("the Moon" if name == "Moon" else name)),
                       raw, unit, "NASA", url, f"Metric planetary fact sheet; {field}: {raw}.", level, name, "solar system")

WEATHER = """USW00014732:New York City’s LaGuardia Airport|USW00023174:Los Angeles International Airport|USW00094846:Chicago’s O’Hare Airport|USW00012960:Houston’s Intercontinental Airport|USW00023183:Phoenix’s Sky Harbor Airport|USW00013739:Philadelphia International Airport|USW00012921:San Antonio International Airport|USW00023188:San Diego International Airport|USW00003927:Dallas–Fort Worth International Airport|USW00023234:San Francisco International Airport|USW00024233:Seattle–Tacoma International Airport|USW00013874:Atlanta’s Hartsfield–Jackson Airport|USW00012839:Miami International Airport|USW00014739:Boston’s Logan Airport|USW00023169:Las Vegas’s main airport|USW00003017:Denver International Airport|USW00013958:Austin’s Camp Mabry|USW00013881:Charlotte’s Douglas Airport|USW00014822:Detroit Metropolitan Airport|USW00014922:Minneapolis–Saint Paul International Airport|USW00024229:Portland International Airport in Oregon|USW00013897:Nashville International Airport|USW00013743:Washington’s Reagan National Airport|USW00013721:Baltimore–Washington International Airport|USW00094823:Cleveland’s Hopkins Airport|USW00013880:Cincinnati’s main airport|USW00014827:Indianapolis International Airport|USW00013994:St. Louis Lambert International Airport|USW00003947:Kansas City International Airport|USW00012916:New Orleans’s Louis Armstrong Airport|USW00012842:Tampa International Airport|USW00012815:Orlando International Airport|USW00024127:Salt Lake City International Airport|USW00023050:Albuquerque’s Sunport|USW00023160:Tucson International Airport|USW00024028:Omaha’s Eppley Airfield|USW00014733:Buffalo Niagara International Airport|USW00014777:Albany International Airport|USW00014837:Milwaukee’s Mitchell Airport|USW00025309:Juneau International Airport|USW00025503:Kodiak’s airport|USW00022521:Honolulu’s main airport|USW00021504:Hilo International Airport""".split("|")

def weather(item):
    sid, name = item.split(":")
    url = f"https://www.ncei.noaa.gov/data/normals-annualseasonal/1991-2020/access/{sid}.csv"
    rows = list(csv.DictReader(io.StringIO(fetch(url).decode())))
    metrics = [
        ("ANN-SNOW-NORMAL", "annual snowfall", "inches", "easy"),
        ("ANN-PRCP-NORMAL", "annual precipitation (rain and melted snow)", "inches", "medium"),
        ("ANN-TMAX-NORMAL", "daily high temperature", "degrees Fahrenheit", "easy"),
    ]
    for key, label, unit, level in metrics:
        row = next((r for r in rows if r.get(key)), {})
        raw = (row.get(key) or "").strip()
        if not re.fullmatch(r"\d+(?:\.\d+)?", raw) or Decimal(raw) < 1:
            continue
        yield card(SCIENCE, "Climate", "Climate normals " + key, sid,
                   f"What was the average {label} at {name} from 1991 through 2020? Give the answer in {unit}, rounded to one decimal.",
                   raw, unit, "NOAA National Centers for Environmental Information", url,
                   f"Station {sid}; published climate normal {key}: {raw}.", level, name.split(" International")[0], places=1)

def earthquakes(_):
    url = "https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=2000-01-01&endtime=2025-01-01&minmagnitude=7.7"
    entries = get(url)["features"]
    for row in sorted(entries, key=lambda x: -x["properties"]["mag"])[:27]:
        p = row["properties"]
        when = datetime.utcfromtimestamp(p["time"]/1000).strftime("%B %d, %Y").replace(" 0", " ")
        title = p["place"]
        yield card(SCIENCE, "Science", "Historic earthquake magnitude", row["id"],
                   f"On {when}, a major earthquake struck {title}. What magnitude did the USGS record, to one decimal?",
                   p["mag"], "magnitude", "U.S. Geological Survey", p["url"],
                   f"USGS event {row['id']}; preferred magnitude: {p['mag']}.", "medium", "earthquakes", title, places=1)

def mobile(_):
    code = "IT.CEL.SETS.P2"
    url = f"https://data.worldbank.org/indicator/{code}"
    allowed = "USA CAN MEX BRA ARG CHL PER COL GBR IRL FRA ESP PRT DEU ITA GRC NLD CHE SWE NOR FIN ISL POL AUS NZL CHN JPN KOR VNM THA IDN PHL SGP IND PAK ISR SAU ARE EGY ZAF KEN".split()
    data = get(query(f"https://api.worldbank.org/v2/country/all/indicator/{code}", date=2023, format="json", per_page=500))[1]
    for row in data:
        country = row["country"]["value"]
        if row["countryiso3code"] not in allowed or not row["value"]:
            continue
        yield card(SCIENCE, "Technology", "Mobile phone subscriptions", country,
                   f"In 2023, how many mobile phone subscriptions were there per 100 people in {country}? Round to a whole number.",
                   row["value"], "subscriptions per 100 people", "World Bank / International Telecommunication Union",
                   f"{url}?locations={row['country']['id']}", f"Indicator {code}; 2023: {row['value']}.", "easy",
                   country, "mobile phone subscriptions", places=0)

def nba(_):
    events = [
        (20240617, "Boston Celtics", "2024 NBA Finals Game 5"), (20230612, "Denver Nuggets", "2023 NBA Finals Game 5"),
        (20220616, "Golden State Warriors", "2022 NBA Finals Game 6"), (20210720, "Milwaukee Bucks", "2021 NBA Finals Game 6"),
        (20201011, "Los Angeles Lakers", "2020 NBA Finals Game 6"), (20190613, "Toronto Raptors", "2019 NBA Finals Game 6"),
        (20180608, "Golden State Warriors", "2018 NBA Finals Game 4"), (20170612, "Golden State Warriors", "2017 NBA Finals Game 5"),
        (20160619, "Cleveland Cavaliers", "2016 NBA Finals Game 7"), (20150616, "Golden State Warriors", "2015 NBA Finals Game 6"),
        (20140615, "San Antonio Spurs", "2014 NBA Finals Game 5"), (20130620, "Miami Heat", "2013 NBA Finals Game 7"),
        (20120621, "Miami Heat", "2012 NBA Finals Game 5"), (20110612, "Dallas Mavericks", "2011 NBA Finals Game 6"),
        (20100617, "Los Angeles Lakers", "2010 NBA Finals Game 7"), (20090614, "Los Angeles Lakers", "2009 NBA Finals Game 5"),
        (20080617, "Boston Celtics", "2008 NBA Finals Game 6"), (20070614, "San Antonio Spurs", "2007 NBA Finals Game 4"),
        (20060620, "Miami Heat", "2006 NBA Finals Game 6"), (20050623, "San Antonio Spurs", "2005 NBA Finals Game 7"),
    ]
    def row(entry):
        day, team, title = entry
        api = f"https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates={day}"
        for event in get(api)["events"]:
            if not event["status"]["type"]["completed"]:
                continue
            game = event["competitions"][0]
            competitors = game["competitors"]
            winner = next((c for c in competitors if c["winner"] and c["team"]["displayName"] == team), None)
            if not winner:
                continue
            scores = [int(c["score"]) for c in competitors]
            url = f"https://www.espn.com/nba/boxscore/_/gameId/{event['id']}"
            if len(scores) != 2:
                continue
            yield card("Sports", "Sports", "NBA championship game margin", title,
                       f"By how many points did the {team} win {title}?", max(scores)-min(scores), "points", "ESPN", url,
                       f"Final: {max(scores)}–{min(scores)}.", "easy", team, "basketball")
            break
    with ThreadPoolExecutor(6) as pool:
        yield from (x for rows in pool.map(lambda item: safe(row, item), events) for x in rows)

def f1(_):
    drivers = "Max Verstappen|Lewis Hamilton|Fernando Alonso|Charles Leclerc|Lando Norris|Michael Schumacher|Sebastian Vettel|Kimi Räikkönen|Jenson Button|Nico Rosberg".split("|")
    for year in (2024, 2023, 2016, 2012, 2009, 2004):
        api = f"https://api.jolpi.ca/ergast/f1/{year}/driverStandings/"
        row = get(api)["MRData"]["StandingsTable"]["StandingsLists"][0]["DriverStandings"]
        champion = row[0]
        d = champion["Driver"]
        name = d["givenName"] + " " + d["familyName"]
        if name not in drivers:
            continue
        url = f"https://www.formula1.com/en/results/{year}/drivers"
        yield card("Sports", "Sports", "Formula 1 champion points", name,
                   f"How many championship points did {name} earn in the {year} Formula 1 season?",
                   champion["points"], "points", "Formula 1", url, "Season-ending driver standings, first place.", "medium", name, "formula 1")
        yield card("Sports", "Sports", "Formula 1 champion wins", f"{year}|{name}",
                   f"How many Grands Prix did {name} win on the way to the {year} Formula 1 title?",
                   champion["wins"], "race wins", "Formula 1", f"https://www.formula1.com/en/results/{year}/races",
                   "Season-ending race win tally in the historical Ergast driver standings.", "easy", name, "formula 1")

TV = """Abbott Elementary|Only Murders in the Building|Severance|Ted Lasso|The Bear|The White Lotus|Bridgerton|Yellowstone|The Boys|Invincible|Arcane|The Handmaid's Tale|Andor|House of the Dragon|The Last of Us|Better Call Saul|Schitt's Creek|The Good Place|Community|Veep|Silicon Valley|30 Rock|New Girl|Modern Family|Brooklyn Nine-Nine|Stranger Things|The Crown|Wednesday|The Umbrella Academy|What We Do in the Shadows|Our Flag Means Death|Derry Girls|Never Have I Ever|The Queen's Gambit|Heartstopper|Sex Education|The Mandalorian|Loki|WandaVision|Moon Knight|Bluey|Steven Universe|Adventure Time|Regular Show|Gravity Falls|The Legend of Korra|Fargo|Barry|Atlanta|Ozark|Dark|Narcos|Unbreakable Kimmy Schmidt|The Marvelous Mrs. Maisel|Yellowjackets|Slow Horses""".split("|")

def tv(title):
    api = query("https://api.tvmaze.com/singlesearch/shows", q=title, embed="episodes")
    row = get(api)
    if words(title) != words(row["name"]) or not row.get("premiered"):
        return
    year = row["premiered"][:4]
    episodes = row["_embedded"]["episodes"]
    first = [e for e in episodes if e["season"] == 1 and e["number"] is not None and e["type"] == "regular"]
    if not first or len(first) > 55:
        return
    episode = next((e for e in first if e["number"] == 1), None)
    if episode and episode.get("runtime") and episode.get("url") and episode["runtime"] != 30:
        yield card(POP, "TV & Streaming", "TV premiere runtimes", f"{title}|{year}",
                   f"How many minutes was the first episode of “{title}” ({year}), according to its episode listing?",
                   episode["runtime"], "minutes", "TVmaze", episode["url"], f"Season 1, episode 1; listed runtime {episode['runtime']} minutes.",
                   "easy", title)
    last = first[-1]
    if last.get("airdate") and len(first) >= 5:
        yield card(POP, "TV & Streaming", "TV first season size", f"{title}|{year}",
                   f"How many regular episodes were in the first season of “{title}” ({year})?",
                   len(first), "episodes", "TVmaze", row["url"] + "/episodes", "Count of numbered regular episodes in season one.",
                   "easy", title)

def food(_):
    page = "https://www.ers.usda.gov/data-products/food-availability-per-capita-data-system"
    html = fetch(page).decode()
    products = {
        "fruit-fresh": ("Fresh fruit (retail weight): Per capita availability",
                        "apples|avocados|bananas|blueberries|cherries|grapes|kiwifruit|lemons|limes|mangoes|melons|oranges and temples|pears|pineapples|raspberries|strawberries|tangerines and tangelos|peaches and nectarines"),
        "vegetables-fresh": ("fresh", "asparagus|broccoli|cabbage|carrots|cauliflower|celery|cucumbers|lettuce|onions|peppers|pumpkins|spinach|sweet corn|tomatoes"),
        "dairy-products": ("per capita", "cheddar cheese|mozzarella cheese|butter|ice cream|yogurt|cottage cheese|cream cheese|all cheese"),
        "grains": ("per capita", "wheat flour|rice|corn flour and meal|oat products|rye flour|all flour"),
        "red-meat-poultry-and-fish": ("per capita", "beef|pork|chicken|turkey|fish and shellfish"),
        "sugar-and-sweeteners-added": ("per capita", "refined cane and beet sugar|high fructose corn syrup|honey|total caloric sweeteners"),
        "fruit-juices": ("per capita", "apple juice|orange juice|grape juice|grapefruit juice|pineapple juice|cranberry juice"),
        "dairy-fluid-milk": ("per capita", "whole milk|2% milk|skim milk|buttermilk|flavored milk|total fluid milk"),
        "peanuts-and-tree-nuts": ("per capita", "peanuts|almonds|walnuts|pecans|cashews|pistachios|hazelnuts|macadamia nuts"),
    }
    links = {re.search(r"/([^/]+)\.csv", href)[1]: urljoin(page, unescape(href))
             for href in re.findall(r'<a[^>]+href="([^"]+)"', html) if re.search(r"/([^/]+)\.csv", href)}
    for key, (series, names) in products.items():
        if key not in links:
            continue
        records = list(csv.DictReader(io.StringIO(fetch(links[key]).decode("utf-8-sig", errors="replace"))))
        for name in names.split("|"):
            matches = [r for r in records if series.lower() in r["Commodity"].lower() and "per capita" in r["Commodity"].lower()
                       and any(words(s) == words(name) for s in r["Attribute"].split("-")[:-1])
                       and words(r["Attribute"].split("-")[-1]) in ("pounds", "gallons")
                       and (r["Year"] or "").isdigit() and 2018 <= int(r["Year"]) <= 2022
                       and re.fullmatch(r"\d+(?:\.\d+)?", r["Value"] or "")]
            if not matches:
                continue
            latest = max(r["Year"] for r in matches)
            distinct = {(r["Commodity"], r["Attribute"], r["Value"]) for r in matches if r["Year"] == latest}
            if len(distinct) != 1:
                continue
            commodity, attr, raw = distinct.pop()
            if Decimal(raw) < Decimal(".15"):
                continue
            unit = words(attr.split("-")[-1])
            yield card("Everyday", "Food & Drink", "U.S. food supply per person", name,
                       f"In {latest}, how many {unit} of {name} per person entered the U.S. food supply? Round to one decimal.",
                       raw, unit, "USDA Economic Research Service", links[key],
                       f"{commodity}; {attr}; {latest}: {raw}. This is availability, not food actually eaten.",
                       "easy", name, "us food supply", places=1)

def household(_):
    api = "https://www.eia.gov/consumption/residential/data/2020/csv/recs2020_public_v7.csv"
    page = "https://www.eia.gov/consumption/residential/data/2020/index.php?view=microdata"
    rows = list(csv.DictReader(io.StringIO(fetch(api).decode("utf-8-sig"))))
    metrics = [
        ("KWH", "electricity", "kilowatt-hours", "How many kilowatt-hours of electricity did a household in {place} use on average in 2020? Round to the nearest whole kilowatt-hour.", "hard", 0),
        ("DOLLAREL", "electric bills", "USD", "How many dollars did a household in {place} spend on electricity on average over all of 2020? Round to the nearest dollar.", "medium", 0),
        ("TVCOLOR", "televisions", "televisions", "In 2020, how many TVs did a household in {place} use on average? Round to one decimal.", "easy", 1),
        ("NUMFRIG", "refrigerators", "refrigerators", "In 2020, how many refrigerators did a household in {place} have on average? Round to one decimal.", "easy", 1),
        ("BEDROOMS", "bedrooms", "bedrooms", "In 2020, how many bedrooms did a home in {place} have on average? Round to one decimal.", "easy", 1),
        ("TOTSQFT_EN", "home size", "sq ft", "How many square feet was the average home in {place} in 2020, using the U.S. Energy Information Administration’s definition? Round to the nearest square foot.", "medium", 0),
    ]
    places = ["California", "New York", "Texas", "Florida", "Washington", "Alaska", "Hawaii", "Nevada",
              "Arizona", "Massachusetts", "Colorado", "Ohio", "North Carolina", "Michigan", "New Jersey",
              "Illinois", "Georgia", "Pennsylvania", "Oregon", "Minnesota", "the United States"]
    for i, place in enumerate(places):
        subset = [r for r in rows if r["state_name"] == place or place == "the United States"]
        for j, (key, label, unit, template, level, places_) in enumerate(metrics):
            if (i + j) % 3 == 0 and place != "the United States":
                continue
            points = [(Decimal(r["NWEIGHT"]), Decimal(r[key])) for r in subset if r.get(key) and Decimal(r[key]) >= 0]
            if len(points) < 100:
                continue
            raw = sum(w * v for w, v in points)/sum(w for w, _ in points)
            yield card("Everyday", "Everyday Life", "Household " + label, place, template.format(place=place),
                       raw, unit, "U.S. Energy Information Administration", page,
                       f"2020 RECS public microdata: NWEIGHT-weighted mean of {key}, {len(points)} valid responses for {place}.",
                       level, place, label, places=places_)

def superbowls(_):
    dates = (20250209, 20240211, 20230212, 20220213, 20210207, 20200202, 20190203, 20180204, 20170205,
             20160207, 20150201, 20140202, 20130203, 20120205, 20110206, 20100207, 20090201, 20080203,
             20070204, 20060205, 20050206, 20040201, 20030126, 20020203, 20010128, 20000130)
    def game(day):
        api = f"https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates={day}"
        for event in get(api)["events"]:
            g = event["competitions"][0]
            comps = g["competitors"]
            winner = next((c for c in comps if c["winner"]), None)
            if not winner or not any("Super Bowl" in n.get("headline", "") for n in g.get("notes", [])):
                continue
            team = winner["team"]["displayName"]
            year = day // 10000
            url = f"https://www.espn.com/nfl/boxscore/_/gameId/{event['id']}"
            score = sum(int(c["score"]) for c in comps)
            attendance = g.get("attendance")
            yield card("Sports", "Sports", "Super Bowl total points", str(year),
                       f"How many points did both teams score combined when the {team} won the Super Bowl in {year}?",
                       score, "points", "ESPN", url, f"Sum of both final scores: {score}.", "easy", team, "american football")
            if attendance and year in (2021, 2011, 2008, 2014, 2024, 2025):
                yield card("Sports", "Sports", "Super Bowl attendance", str(year),
                           f"How many people attended the Super Bowl the {team} won in {year}?",
                           attendance, "people", "ESPN", url, f"Game information attendance: {attendance:,}.", "medium", team, "american football")
            break
    with ThreadPoolExecutor(5) as pool:
        yield from (q for result in pool.map(lambda day: safe(game, day), dates) for q in result)

def collect():
    jobs = [(planets, None), (earthquakes, None), (mobile, None), (nba, None), (f1, None), (food, None), (household, None), (superbowls, None)]
    jobs += [(weather, sid) for sid in WEATHER] + [(tv, title) for title in TV]
    with ThreadPoolExecutor(8) as pool:
        result = [q for rows in pool.map(lambda job: safe(*job), jobs) for q in rows]
    print("Additional candidates:", Counter((b, q["family"]) for b, q in result), flush=True)
    return result
