from concurrent.futures import ThreadPoolExecutor
import json
import re

from build_questions import add, fetch, query

SHOWS = """Friends|Seinfeld|The Office|Parks and Recreation|Brooklyn Nine-Nine|The Good Place|Community|Modern Family|The Big Bang Theory|How I Met Your Mother|New Girl|Ted Lasso|Schitt's Creek|30 Rock|Arrested Development|Curb Your Enthusiasm|Frasier|Cheers|The Fresh Prince of Bel-Air|Full House|Gilmore Girls|Gossip Girl|Buffy the Vampire Slayer|Angel|Smallville|Supernatural|The Vampire Diaries|Pretty Little Liars|Riverdale|Glee|The O.C.|One Tree Hill|Dawson's Creek|Breaking Bad|Better Call Saul|Game of Thrones|The Sopranos|The Wire|Mad Men|Succession|Sherlock|Downton Abbey|Fleabag|Broadchurch|Peaky Blinders|The Crown|Lost|House|Prison Break|Dexter|Criminal Minds|Bones|Monk|Psych|Suits|White Collar|The West Wing|Friday Night Lights|This Is Us|Once Upon a Time|The Walking Dead|Orange Is the New Black|Ozark|Mindhunter|Mr. Robot|BoJack Horseman|Avatar: The Last Airbender|The Legend of Korra|Gravity Falls|Adventure Time|Regular Show|Steven Universe|Sailor Moon|Cowboy Bebop|Death Note|Fullmetal Alchemist: Brotherhood|Neon Genesis Evangelion|The IT Crowd|Derry Girls|Black Books|The Inbetweeners|Skins|Merlin|Orphan Black|Killing Eve|Veronica Mars|Ugly Betty|Scrubs|Everybody Loves Raymond|Malcolm in the Middle|That '70s Show|Boy Meets World|Charmed|7th Heaven|The Middle|The Marvelous Mrs. Maisel|Veep|Silicon Valley|Unbreakable Kimmy Schmidt|Atlanta|Insecure|Jane the Virgin|Crazy Ex-Girlfriend|Hannah Montana|Wizards of Waverly Place|That's So Raven|iCarly|Victorious|Drake & Josh""".split("|")
EXCLUDE = {"Criminal Minds", "Curb Your Enthusiasm", "Frasier", "Charmed", "iCarly", "Avatar: The Last Airbender", "The Office", "House"}
PREFERRED = {"Frasier": "1993", "Charmed": "1998", "iCarly": "2007", "Avatar: The Last Airbender": "2005", "The Office": "2005",
             "House": "2004", "Curb Your Enthusiasm": "2000", "Criminal Minds": "2005"}


def television():
    def one(title):
        api = query("https://api.tvmaze.com/search/shows", q=title)
        try:
            candidates = [r["show"] for r in json.loads(fetch(api)) if r["show"]["name"].casefold() == title.casefold()]
            if title in EXCLUDE:
                candidates = [r for r in candidates if (r["premiered"] or "").startswith(PREFERRED[title])]
            if len(candidates) != 1:
                return
            row = candidates[0]
            if row["status"] != "Ended" or not row["premiered"] or not row["ended"]:
                return
            url = f"https://api.tvmaze.com/shows/{row['id']}/episodes"
            episodes = [e for e in json.loads(fetch(url)) if e["type"] == "regular" and e["number"] is not None]
        except Exception:
            return
        if len(episodes) < 10:
            return
        title = row["name"]
        start, end = row["premiered"][:4], row["ended"][:4]
        years = start if start == end else start + "–" + end
        if len(episodes) > 100:
            episode_count = len(episodes)
            add("TV & Streaming", "Familiar TV episodes", title,
                f"How many regular episodes did {title} ({years}) air, to the nearest ten?",
                int(episode_count / 10 + .5) * 10, "episodes", "TVmaze episode guide", row["url"].replace("http:", "https:", 1), url)
        else:
            add("TV & Streaming", "Familiar TV episodes", title,
                f"How many regular episodes were made for {title} ({years}), excluding specials?",
                len(episodes), "episodes", "TVmaze episode guide", row["url"].replace("http:", "https:", 1), url)

    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(one, SHOWS))
