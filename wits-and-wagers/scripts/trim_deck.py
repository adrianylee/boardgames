"""One-time editorial trim; preserve old IDs for games already in progress."""
import json
from collections import Counter
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "data"
active = root / "questions.json"
retired = root / "questions-retired.json"
cards = json.loads(active.read_text())
archive = json.loads(retired.read_text())
assert len(cards) == 2409

easy = {"Familiar movie runtimes", "Food label estimates", "Common car fuel economy",
        "Familiar dog breed estimates", "Electric car range", "Familiar TV episodes"}
hard = {"Nobel award years", "Worldwide movie grosses", "World Heritage listings",
        "US city populations", "Population", "Older population", "Child mortality",
        "Hurricane winds", "MLB wins", "NHL wins", "World Cup team goals conceded"}
protected_nobel = ("Kofi Annan", "Samuel Beckett", "Toni Morrison", "Mikhail Gorbachev", "Nelson Mandela",
                   "Martin Luther King", "Malala", "Barack Obama", "Bob Dylan", "Mother Teresa", "Albert Einstein",
                   "Marie Curie", "Ernest Hemingway", "Dalai Lama", "Jimmy Carter", "Al Gore", "Desmond Tutu",
                   "Winston Churchill", "Elie Wiesel", "European Union", "United Nations")
obscure = {
    "Nobel award years": (35, lambda q: not q["subject"].startswith(protected_nobel)),
    "Child mortality": (12, lambda q: True),
    "National railway route lengths": (9, lambda q: q["answer"] < 13000),
    "Hurricane winds": (8, lambda q: not any(name in q["subject"] for name in ("Katrina", "Sandy", "Harvey", "Andrew", "Milton", "Helene", "Ian", "Maria", "Katrina", "Michael"))),
    "US city populations": (8, lambda q: q["answer"] < 270000),
    "Film production budgets": (8, lambda q: any(name in q["subject"] for name in ("District 9", "Cloverfield", "Dodgeball", "The Last Samurai", "V for Vendetta", "Hairspray", "Big Fish", "Borat", "Hancock", "Rocky Balboa", "The Blind Side"))),
    "Audited company assets": (5, lambda q: q["subject"] in ("Mattel", "Hasbro", "eBay", "Adobe", "DoorDash", "Chipotle", "Domino’s Pizza")),
    "MLB career hits": (5, lambda q: q["subject"] not in ("Shohei Ohtani", "Aaron Judge", "Derek Jeter", "Barry Bonds", "Ichiro Suzuki")),
    "World Cup team goals conceded": (5, lambda q: True),
    "World Heritage listings": (5, lambda q: True),
}
removed = set()
for family, (count, include) in obscure.items():
    pool = [q for q in cards if q["family"] == family and include(q)]
    if family in ("US city populations", "World Heritage listings", "National railway route lengths"):
        pool.sort(key=lambda q: q["answer"])
    assert len(pool) >= count, (family, len(pool), count)
    removed.update(q["id"] for q in pool[:count])
assert len(removed) == 100
kept = []
for q in cards:
    if q["id"] in removed:
        archive.append(q)
    else:
        family = q["family"]
        q.setdefault("difficulty", "easy" if family in easy or family == "Casual facts" else "hard" if family in hard else "medium")
        kept.append(q)
def save(path, rows):
    path.write_text("[\n" + ",\n".join(json.dumps(q, ensure_ascii=False, separators=(",", ":")) for q in rows) + "\n]\n")
save(active, kept)
save(retired, archive)
print("Active:", len(kept))
print("Category:", dict(sorted(Counter(q["category"] for q in kept).items())))
print("Difficulty:", dict(Counter(q["difficulty"] for q in kept)))
print("By category and difficulty:", {c:dict(Counter(q["difficulty"] for q in kept if q["category"] == c)) for c in sorted({q["category"] for q in kept})})
