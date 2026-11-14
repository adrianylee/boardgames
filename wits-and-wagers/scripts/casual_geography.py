import re
from decimal import Decimal, ROUND_HALF_UP

from build_questions import add, fetch
from question_sources_broad import Rows


def state_sizes():
    page = "https://www.census.gov/geographies/reference-files/2010/geo/state-local-geo-guides-2010/selected-data-2010.html"
    for row in Rows(fetch(page).decode(errors="replace")).rows:
        if len(row) < 10:
            continue
        state = row[1][0]
        area = row[4][0]
        if not row[0][0].isdigit() or not re.fullmatch(r"[\d,]+\.\d+", area) or state in {"District of Columbia", "Puerto Rico"}:
            continue
        value = (Decimal(area.replace(",", "")) / 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP) * 100
        add("United States", "U.S. state land area", state,
            f"How large is {state} by land area, excluding water, to the nearest hundred square miles?",
            value, "square miles", "U.S. Census Bureau", page)
