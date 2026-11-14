from build_questions import add, fetch, get
from concurrent.futures import ThreadPoolExecutor
from collections import Counter
import csv
import io


def world_cup():
    years = [1930,1934,1938,1950,1954,1958,1962,1966,1970,1974,1978,1982,1986,1990,
             1994,1998,2002,2006,2010,2014,2018,2022]
    countries = {"Brazil","Argentina","Uruguay","Mexico","United States","USA","England","Germany","West Germany",
        "France","Italy","Netherlands","Spain","Portugal","Belgium","Croatia","Japan","South Korea","Korea Republic",
        "Cameroon","Morocco","Senegal","Ghana","Australia","Canada","Switzerland","Sweden","Denmark","Poland",
        "Chile","Colombia","Costa Rica","Ecuador","Peru","Paraguay","Nigeria","Ivory Coast","Côte d'Ivoire"}
    def season(year):
        evidence = f"https://raw.githubusercontent.com/openfootball/worldcup.json/master/{year}/worldcup.json"
        page = f"https://github.com/openfootball/worldcup.json/tree/master/{year}"
        rows = get(evidence)["matches"]
        games = Counter()
        goals = Counter()
        against = Counter()
        complete = 0
        for match in rows:
            score = match.get("score", {})
            result = score.get("et", score.get("ft")) if isinstance(score, dict) else score
            if not result or len(result) != 2:
                continue
            a, b = match["team1"], match["team2"]
            complete += 1
            for team, own, conceded in [(a,result[0],result[1]), (b,result[1],result[0])]:
                games[team] += 1
                goals[team] += own
                against[team] += conceded
        if complete != len(rows):
            return
        add("Sports", "World Cup total goals", str(year),
            f"How many goals were scored in the {year} men’s FIFA World Cup, excluding penalty shootouts?",
            sum(goals.values()), "goals", "openfootball World Cup results", page, evidence)
        for team in sorted(countries & games.keys()):
            if games[team] < 3:
                continue
            if (sum(ord(c) for c in team) + year) % 2:
                add("Sports", "World Cup team goals", f"{team} {year}",
                    f"How many goals did {team} score in the {year} men’s FIFA World Cup finals tournament, excluding penalty shootouts?",
                    goals[team], "goals", "openfootball World Cup results", page, evidence)
            else:
                add("Sports", "World Cup team goals conceded", f"{team} {year}",
                    f"How many goals did {team} concede in the {year} men’s FIFA World Cup finals tournament, excluding penalty shootouts?",
                    against[team], "goals", "openfootball World Cup results", page, evidence)
    with ThreadPoolExecutor(max_workers=4) as pool:
        for _ in pool.map(season, years):
            pass


def census():
    page = "https://www.census.gov/data/tables/time-series/demo/popest/2020s-total-cities-and-towns.html"
    url = "https://www2.census.gov/programs-surveys/popest/datasets/2020-2024/cities/totals/sub-est2024.csv"
    data = list(csv.DictReader(io.StringIO(fetch(url).decode("latin1"))))
    cities = sorted((r for r in data if r["SUMLEV"] == "162" and r["POPESTIMATE2024"].isdigit()),
                    key=lambda r: int(r["POPESTIMATE2024"]), reverse=True)
    for i, row in enumerate(cities[:130]):
        name = row["NAME"]
        for suffix in [" city"," town"," village"," borough"," municipality"," urban county"," metro government"," unified government"]:
            if name.endswith(suffix):
                name = name[:-len(suffix)]
                break
        label = f"{name}, {row['STNAME']}"
        year = [2024, 2023, 2022][i % 3]
        add("United States", "US city populations", label,
            f"What population did the U.S. Census Bureau estimate for the city limits of {label}, on July 1, {year}?",
            row[f"POPESTIMATE{year}"], "people", "U.S. Census Bureau", page, url)
