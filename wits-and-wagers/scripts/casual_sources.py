"""Select only familiar subjects from public datasets."""
import csv
import io
import json
import os
import re
import zipfile
from collections import defaultdict
from decimal import Decimal

from build_questions import add, fetch


def decimal(s):
    return Decimal(s.replace(",", ""))


def normalized(s):
    return re.sub(r"[^a-z0-9]", "", s.lower())


def movies():
    titles = """Toy Story|Toy Story 2|Toy Story 3|Toy Story 4|Finding Nemo|Finding Dory|Monsters, Inc.|Monsters University|The Incredibles|Incredibles 2|Cars|Cars 2|Ratatouille|WALL-E|Up|Inside Out|Inside Out 2|Coco|Soul|Turning Red|Luca|Frozen|Frozen II|Moana|Moana 2|Encanto|Tangled|The Lion King|Aladdin|The Little Mermaid|Beauty and the Beast|Mulan|Hercules|Lilo & Stitch|Pocahontas|Tarzan|The Jungle Book|Bambi|Dumbo|Cinderella|Sleeping Beauty|Peter Pan|Pinocchio|Shrek|Shrek 2|Kung Fu Panda|Kung Fu Panda 2|How to Train Your Dragon|Madagascar|The LEGO Movie|The LEGO Batman Movie|The Super Mario Bros. Movie|The SpongeBob SquarePants Movie|Despicable Me|Minions|The Secret Life of Pets|Spider-Man|Spider-Man 2|Spider-Man: Into the Spider-Verse|Spider-Man: Across the Spider-Verse|Spider-Man: No Way Home|Iron Man|Captain America: The First Avenger|Black Panther|Captain Marvel|Thor: Ragnarok|Doctor Strange|Guardians of the Galaxy|The Avengers|Avengers: Infinity War|Avengers: Endgame|Deadpool|Logan|The Dark Knight|Batman Begins|The Batman|Wonder Woman|Aquaman|Superman Returns|Harry Potter and the Sorcerer's Stone|Harry Potter and the Chamber of Secrets|Harry Potter and the Prisoner of Azkaban|Harry Potter and the Goblet of Fire|Harry Potter and the Order of the Phoenix|Harry Potter and the Half-Blood Prince|Harry Potter and the Deathly Hallows: Part 1|Harry Potter and the Deathly Hallows: Part 2|The Hunger Games|The Hunger Games: Catching Fire|Twilight|The Lord of the Rings: The Fellowship of the Ring|The Lord of the Rings: The Two Towers|The Lord of the Rings: The Return of the King|The Hobbit: An Unexpected Journey|Pirates of the Caribbean: The Curse of the Black Pearl|Jurassic Park|Jurassic World|Jaws|E.T. the Extra-Terrestrial|Raiders of the Lost Ark|Indiana Jones and the Last Crusade|Back to the Future|Back to the Future Part II|Star Wars: A New Hope|Star Wars: The Empire Strikes Back|Star Wars: The Force Awakens|Rogue One: A Star Wars Story|Interstellar|Inception|The Matrix|Avatar|Avatar: The Way of Water|Titanic|Oppenheimer|Barbie|Dune: Part Two|Dune|The Martian|Gravity|Apollo 13|Alien|Aliens|Terminator 2: Judgment Day|The Terminator|Predator|The Shawshank Redemption|Forrest Gump|Pulp Fiction|The Godfather|The Godfather Part II|Goodfellas|The Wolf of Wall Street|The Social Network|The Truman Show|Cast Away|Saving Private Ryan|Gladiator|Braveheart|The Silence of the Lambs|The Green Mile|Fight Club|Parasite|Everything Everywhere All at Once|Get Out|Us|A Quiet Place|The Sixth Sense|The Shining|Scream|Hocus Pocus|The Nightmare Before Christmas|Home Alone|Elf|The Polar Express|Mean Girls|Clueless|Legally Blonde|10 Things I Hate About You|The Devil Wears Prada|The Princess Bride|Mamma Mia!|La La Land|High School Musical|Wicked|Grease|The Sound of Music|Mary Poppins|Rocky|Creed|Top Gun|Top Gun: Maverick|Mission: Impossible|John Wick|The Fast and the Furious|Ocean's Eleven|National Treasure|Night at the Museum|Ferris Bueller's Day Off|The Breakfast Club|Groundhog Day|Ghostbusters|Men in Black|Mrs. Doubtfire|The Parent Trap|The Princess Diaries|Crazy Rich Asians|The Notebook|Pretty Woman|Love Actually|When Harry Met Sally...""".split("|")

    # The Vega dataset contains a fixed historical snapshot of The Numbers movie records.
    url = "https://raw.githubusercontent.com/vega/vega-datasets/main/data/movies.json"
    records = json.loads(fetch(url))
    by_title = defaultdict(list)
    for row in records:
        if isinstance(row["Running Time min"], (int, float)) and 60 <= row["Running Time min"] <= 260:
            by_title[normalized(str(row["Title"]))].append(row)
    for title in titles:
        matches = by_title[normalized(title)]
        matches = [row for row in matches if re.search(r"\b(19|20)\d{2}\b", str(row["Release Date"] or ""))]
        if len(matches) != 1:
            continue
        row = matches[0]
        year = re.search(r"\b(19|20)\d{2}\b", str(row["Release Date"]))[0]
        add("Movies", "Familiar movie runtimes", title,
            f"How many minutes long is the original release of {title} ({year}), according to The Numbers movie dataset?",
            row["Running Time min"], "minutes", "The Numbers via Vega Datasets", "https://github.com/vega/vega-datasets/blob/main/data/movies.json", url)


def vehicles():
    url = "https://www.fueleconomy.gov/feg/epadata/vehicles.csv.zip"
    archive = zipfile.ZipFile(io.BytesIO(fetch(url)))
    with archive.open("vehicles.csv") as stream:
        rows = list(csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8")))
    examples = {
        "Honda": ["Civic", "Accord", "CR-V", "HR-V", "Odyssey", "Pilot", "Passport", "Ridgeline", "Fit"],
        "Toyota": ["Camry", "Corolla", "Prius", "RAV4", "Highlander", "Sienna", "Tacoma", "Tundra", "4Runner", "Yaris", "Sequoia", "Avalon"],
        "Ford": ["Escape", "Explorer", "Expedition", "Focus", "Fusion", "Bronco", "Ranger", "Maverick", "Mustang", "Edge", "F150 Pickup"],
        "Chevrolet": ["Malibu", "Equinox", "Tahoe", "Suburban", "Traverse", "Spark", "Cruze", "Colorado", "Corvette", "Camaro", "Trax"],
        "Subaru": ["Outback", "Forester", "Crosstrek", "Impreza", "Legacy", "Ascent", "WRX", "BRZ"],
        "Hyundai": ["Elantra", "Sonata", "Tucson", "Santa Fe", "Kona", "Palisade", "Accent", "Venue"],
        "Kia": ["Soul", "Forte", "Sportage", "Sorento", "Telluride", "Carnival", "Rio", "Seltos"],
        "Nissan": ["Altima", "Sentra", "Rogue", "Murano", "Pathfinder", "Maxima", "Frontier", "Versa"],
        "Mazda": ["CX-5", "CX-30", "CX-9", "MX-5", "Mazda3", "Mazda6"],
        "Volkswagen": ["Jetta", "Golf", "Tiguan", "Atlas", "Beetle", "Passat"],
        "Jeep": ["Wrangler", "Grand Cherokee", "Compass", "Cherokee", "Renegade"],
        "Tesla": ["Model 3", "Model Y", "Model S", "Model X"],
    }
    for make, models in examples.items():
        for i, model in enumerate(models):
            candidates = [r for r in rows if r["make"] == make
                and (r["model"] == model or r["model"].startswith(model + " "))
                and 2018 <= int(r["year"]) <= 2024 and r["trany"].startswith("Automatic")]
            if make == "Tesla":
                candidates = [r for r in candidates if r["fuelType1"] == "Electricity" and int(r["range"] or 0) > 0]
            else:
                candidates = [r for r in candidates if r["fuelType1"] == "Regular Gasoline" and not r["fuelType2"]]
            if not candidates:
                continue
            row = min(candidates, key=lambda r: (-int(r["year"]), r["model"] != model, r["model"], int(r["comb08"]), int(r["id"])))
            vehicle = row["year"] + " " + make + " " + row["model"]
            page = "https://www.fueleconomy.gov/feg/Find.do?action=sbs&id=" + row["id"]
            if make == "Tesla":
                add("Everyday Life", "Electric car range", vehicle, f"How far can the {vehicle} travel on a full charge, according to its EPA rating?",
                    row["range"], "miles", "U.S. Department of Energy and EPA", page, url)
            else:
                field, context = [("comb08", "in combined city and highway driving"), ("highway08", "on the highway"), ("city08", "in city driving")][i % 3]
                drive = (" with " + row["drive"].lower()) if row["drive"] else ""
                engine = (f", with its {Decimal(row['displ']):g}-liter engine" if row["displ"] else "")
                add("Everyday Life", "Common car fuel economy", vehicle, f"What is the EPA fuel economy rating for the automatic {vehicle}{drive}{engine} {context}?",
                    row[field], "miles per gallon", "U.S. Department of Energy and EPA", page, url)


def parks():
    url = "https://irma.nps.gov/DataStore/FileSource/Get/2310175?filename=Statistical+abstract+2024.pdf"
    import subprocess
    output = subprocess.run([os.environ.get("WITS_PDFTOTEXT", "pdftotext"), "-layout", "-", "-"], input=fetch(url), check=True, capture_output=True).stdout.decode()
    park_names = """Acadia|Arches|Badlands|Big Bend|Biscayne|Bryce Canyon|Canyonlands|Capitol Reef|Carlsbad Caverns|Channel Islands|Congaree|Crater Lake|Death Valley|Denali|Dry Tortugas|Everglades|Glacier|Grand Canyon|Grand Teton|Great Basin|Great Sand Dunes|Great Smoky Mountains|Haleakalā|Hawaiʻi Volcanoes|Hot Springs|Indiana Dunes|Isle Royale|Joshua Tree|Kenai Fjords|Kings Canyon|Lassen Volcanic|Mammoth Cave|Mesa Verde|Mount Rainier|New River Gorge|North Cascades|Olympic|Petrified Forest|Pinnacles|Redwood|Rocky Mountain|Saguaro|Sequoia|Shenandoah|Theodore Roosevelt|Virgin Islands|Voyageurs|White Sands|Wind Cave|Yellowstone|Yosemite|Zion""".split("|")
    # The first park table reports recreation visits with a percent-change column next to the count.
    for name in park_names:
        pattern = rf"(?im)^\s*{re.escape(name)}\s+N(?:P|ational Park)(?:\s+&\s+PRES)?\s+(?:\d+\s+)?([0-9]{{1,3}}(?:,[0-9]{{3}})+)\s+(?:[−-]?\d+(?:\.\d+)?%)"
        match = re.search(pattern, output)
        if match:
            count = decimal(match[1])
            add("Travel & Landmarks", "National park visits", name, f"How many recreational visits did {name} National Park record in 2024, rounded to the nearest thousand?",
                count / 1000, "thousand visits", "National Park Service", url, url, 0)
