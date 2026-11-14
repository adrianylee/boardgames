from concurrent.futures import ThreadPoolExecutor
from html import unescape
from decimal import Decimal
import re

from build_questions import add, fetch

BREEDS = {
    "Labrador Retriever":"labrador-retriever", "Golden Retriever":"golden-retriever", "French Bulldog":"french-bulldog",
    "German Shepherd":"german-shepherd-dog", "Beagle":"beagle", "Dachshund":"dachshund",
    "Chihuahua":"chihuahua", "Boxer":"boxer", "Siberian Husky":"siberian-husky",
    "Great Dane":"great-dane", "Shih Tzu":"shih-tzu", "Pomeranian":"pomeranian",
    "Rottweiler":"rottweiler", "Border Collie":"border-collie", "Australian Shepherd":"australian-shepherd",
    "Cocker Spaniel":"cocker-spaniel", "Pug":"pug", "Doberman Pinscher":"doberman-pinscher",
    "Cavalier King Charles Spaniel":"cavalier-king-charles-spaniel", "Yorkshire Terrier":"yorkshire-terrier",
    "Bichon Frise":"bichon-frise", "Boston Terrier":"boston-terrier", "Dalmatian":"dalmatian",
    "Greyhound":"greyhound", "Basset Hound":"basset-hound", "Great Pyrenees":"great-pyrenees",
    "Bernese Mountain Dog":"bernese-mountain-dog", "Maltese":"maltese", "Newfoundland":"newfoundland",
    "English Springer Spaniel":"english-springer-spaniel", "Rhodesian Ridgeback":"rhodesian-ridgeback",
    "Miniature Schnauzer":"miniature-schnauzer", "Shiba Inu":"shiba-inu", "Havanese":"havanese",
    "Whippet":"whippet", "Brittany":"brittany", "Basenji":"basenji", "Bloodhound":"bloodhound",
    "Chow Chow":"chow-chow", "Irish Setter":"irish-setter", "Samoyed":"samoyed",
    "West Highland White Terrier":"west-highland-white-terrier", "Scottish Terrier":"scottish-terrier",
}


def dogs():
    def one(item):
        i, (name, slug) = item
        url = f"https://www.akc.org/dog-breeds/{slug}/"
        try:
            html = fetch(url).decode(errors="replace")
        except Exception:
            return
        text = unescape(re.sub(r"<[^>]*>", " ", html))
        for j, (section, unit, phrasing) in enumerate([
            ("Weight", "pounds", "weigh"),
            ("Height", "inches", "stand at the shoulder"),
            ("Life Expectancy", "years", "live"),
        ]):
            if (i + j) % 3:
                continue
            match = re.search(rf"\b{section}\s*:?\s+([0-9]+(?:\.[0-9]+)?)\s*[-–]\s*([0-9]+(?:\.[0-9]+)?)\s+{unit}\b(?:\s*\((male|female)\))?", text, re.I)
            if not match:
                continue
            animal = (match[3].lower() + " " if match[3] else "") + name
            adjective = "an" if animal[0].lower() in "aeiou" else "a"
            add("Animals & Pets", "Familiar dog breed estimates", name,
                f"At the midpoint of the American Kennel Club’s range, how many {unit} does {adjective} {animal} {phrasing}?",
                (Decimal(match[1]) + Decimal(match[2])) / 2, unit, "American Kennel Club", url)
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(one, enumerate(BREEDS.items())))
