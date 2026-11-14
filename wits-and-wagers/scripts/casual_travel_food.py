from math import asin, cos, radians, sin, sqrt
from urllib.parse import quote
from decimal import Decimal
import csv
import io
import re

from build_questions import add, fetch
from question_sources_broad import Rows


def flights():
    url = "https://raw.githubusercontent.com/davidmegginson/ourairports-data/main/airports.csv"
    rows = {r["iata_code"]: r for r in csv.DictReader(io.StringIO(fetch(url).decode("utf-8-sig")))
            if r["iata_code"] and r["type"] == "large_airport"}
    places = dict(item.split("=", 1) for item in """JFK=New York JFK|LAX=Los Angeles LAX|SFO=San Francisco SFO|ORD=Chicago O’Hare|ATL=Atlanta Hartsfield–Jackson|DFW=Dallas/Fort Worth|DEN=Denver International|BOS=Boston Logan|SEA=Seattle–Tacoma|MIA=Miami International|LAS=Las Vegas Harry Reid|PHX=Phoenix Sky Harbor|HNL=Honolulu International|ANC=Anchorage Ted Stevens|IAD=Washington Dulles|MCO=Orlando International|MSP=Minneapolis–Saint Paul|SAN=San Diego International|PDX=Portland International|DTW=Detroit Metropolitan|SLC=Salt Lake City International|IAH=Houston Intercontinental|BNA=Nashville International|MSY=New Orleans Louis Armstrong|AUS=Austin–Bergstrom|YYZ=Toronto Pearson|YVR=Vancouver International|YUL=Montréal–Trudeau|MEX=Mexico City International|CUN=Cancún International|LHR=London Heathrow|CDG=Paris Charles de Gaulle|AMS=Amsterdam Schiphol|FRA=Frankfurt Airport|MAD=Madrid Barajas|FCO=Rome Fiumicino|DUB=Dublin Airport|BCN=Barcelona El Prat|ZRH=Zurich Airport|IST=Istanbul Airport|DXB=Dubai International|DOH=Doha Hamad|DEL=Delhi Indira Gandhi|BOM=Mumbai International|SIN=Singapore Changi|HKG=Hong Kong International|NRT=Tokyo Narita|ICN=Seoul Incheon|SYD=Sydney Airport|AKL=Auckland Airport|BKK=Bangkok Suvarnabhumi|MNL=Manila International|PEK=Beijing Capital|CPT=Cape Town International|JNB=Johannesburg O. R. Tambo|CAI=Cairo International|GRU=São Paulo Guarulhos|GIG=Rio de Janeiro Galeão|EZE=Buenos Aires Ezeiza|LIM=Lima Jorge Chávez|BOG=Bogotá El Dorado|SCL=Santiago International|KEF=Reykjavík Keflavík""".split("|"))
    routes = """
    JFK:LAX SFO ORD ATL DFW DEN BOS SEA MIA LAS PHX HNL IAD MCO
    LAX:SFO SEA HNL LAS PHX MEX YVR NRT SYD AKL JFK ORD ATL DEN MIA
    SEA:ANC HNL ORD LAS DEN MCO SAN PDX YVR NRT ICN
    ORD:SFO DFW ATL BOS MIA DEN SEA MCO PHX YUL
    ATL:DFW MIA MCO BNA AUS MSY SEA BOS MEX LHR
    DEN:SFO SAN PHX LAS SLC DFW MSP IAH
    SFO:PDX SAN HNL SIN HKG SYD
    DFW:AUS IAH PHX CUN LHR CDG
    MIA:MEX CUN BOG LIM GRU EZE MAD
    BOS:DUB LHR CDG YYZ YUL
    JFK:LHR CDG DUB FCO MAD AMS DXB DEL NRT ICN GRU
    LHR:CDG AMS FRA MAD FCO DUB BCN ZRH IST DXB DEL BOM SIN HKG SYD JNB CAI KEF
    CDG:MAD FCO IST CAI YUL GRU BCN
    YYZ:YVR YUL LHR MEX HNL
    MEX:CUN BOG LIM GRU
    NRT:ICN PEK HKG SIN BKK SYD
    SYD:AKL SIN HKG
    DXB:DOH DEL BOM CAI
    SIN:BKK HKG MNL
    EZE:GIG GRU SCL
    CPT:JNB
    """
    seen = set()
    for line in routes.splitlines():
        if not line.strip():
            continue
        a, targets = line.strip().split(":")
        for b in targets.split():
            pair = tuple(sorted((a, b)))
            if pair in seen or a not in rows or b not in rows:
                continue
            seen.add(pair)
            lat1, lon1 = [radians(float(rows[a][key])) for key in ["latitude_deg", "longitude_deg"]]
            lat2, lon2 = [radians(float(rows[b][key])) for key in ["latitude_deg", "longitude_deg"]]
            hav = sin((lat2-lat1)/2)**2 + cos(lat1)*cos(lat2)*sin((lon2-lon1)/2)**2
            miles = 2 * 3958.76 * asin(sqrt(min(1, hav)))
            if miles < 160:
                continue
            # Nearest 50 miles, calculated between airport coordinates with a mean-radius Earth.
            value = int(miles / 50 + .5) * 50
            add("Travel & Landmarks", "Straight-line flight distances", "-".join(pair),
                f"As the crow flies, how far is {places[a]} from {places[b]}, to the nearest 50 miles?",
                value, "miles", "OurAirports airport coordinates", "https://github.com/davidmegginson/ourairports-data", url)


def food():
    base = "https://www.fda.gov/food/labeling-nutrition/"
    pages = {"fruits": "raw-fruits-poster-text-version-accessible-version",
             "vegetables": "raw-vegetables-poster-text-accessible-version",
             "fish": "cooked-seafood-poster-text-version-accessible-version"}
    for kind, path in pages.items():
        page = base + path
        try:
            html = fetch(page).decode(errors="replace")
        except Exception as error:
            print("food unavailable", kind, repr(error))
            continue
        rows = Rows(re.sub(r"<br\s*/?>", " ", html, flags=re.I)).rows
        for index, row in enumerate(rows):
            if len(row) < 10 or not re.fullmatch(r"\d+", row[1][0]):
                continue
            label = row[0][0]
            grams = re.search(r"(\d+)\s*g\s*[/)]", label)
            if not grams and kind != 'fish':
                continue
            name = re.split(r"\s+(?:California,|[1-9]\d*/?\d*\s|\()", label, maxsplit=1)[0]
            if len(name) > 36 or not name:
                continue
            nutrient, column, unit = "calories", 1, "calories"
            if kind == "fruits" and index % 2 and len(row) >= 18:
                nutrient, column, unit = "grams of sugar", 14, "grams"
            if kind == "fish" and not grams:
                continue
            if not re.fullmatch(r"\d+(?:\.\d+)?", row[column][0]):
                continue
            add("Food & Drink", "Food label estimates", name,
                f"According to the FDA chart, how many {nutrient} are in a {grams[1]}-gram serving of {name.lower()}?",
                row[column][0], unit, "U.S. Food and Drug Administration", page)
