"""Compare every development-card value with the supplied PDF table.

Usage: python tools/verify-source.py /path/to/Splendor_Card_List_with_Pics.pdf
Requires pypdf. No network access or files are written.
"""
import json
import re
import sys
from pathlib import Path
from pypdf import PdfReader

colors = ['black', 'white', 'red', 'blue', 'green']
cards = []
reader = PdfReader(sys.argv[1])
assert len(reader.pages) == 5, 'Expected five supplied development-card table pages.'
for page, pdf_page in enumerate(reader.pages, 1):
    rows = re.findall(r'(Black|White|Red|Blue|Green)\s+(\d)\s+(\d)\s+(\d)\s+(\d)\s+(\d)\s+(\d)', pdf_page.extract_text())
    assert len(rows) == 18, f'Expected 18 rows on page {page}; found {len(rows)}.'
    for row, (color, *values) in enumerate(rows, 1):
        points, *cost = map(int, values)
        cards.append({
            'id': f'dev-{color.lower()}-{row:02d}',
            'tier': 1 if row <= 8 else 2 if row <= 14 else 3,
            'bonus': color.lower(), 'points': points, 'cost': dict(zip(colors, cost)),
            'source': {'file': 'Splendor_Card_List_with_Pics.pdf', 'page': page, 'row': row},
        })
actual = json.loads((Path(__file__).resolve().parents[1] / 'data/cards.json').read_text())
assert actual == cards, 'Checked-in development data differs from the supplied PDF rows.'
print('Every point value, cost, bonus color, page, and row matches all 90 source table rows. Tier assignment follows the photographed 8/6/4 groups per bonus color.')
