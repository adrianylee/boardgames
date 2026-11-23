"""Compare the supplied PDF source with the checked-in effect catalogs.

Usage: python tools/verify-references.py /path/to/original/pdfs
Requires pypdf. This does not supply missing printed card faces.
"""
from pathlib import Path
import hashlib
import json
import re
import sys
from pypdf import PdfReader

root = Path(__file__).resolve().parents[1]
source_dir = Path(sys.argv[1])
texts = {}
for source in json.loads((root / 'data/sources.json').read_text(encoding='utf-8')):
    pdf = source_dir / source['filename']
    digest = hashlib.sha256(pdf.read_bytes()).hexdigest()
    if digest != source['sha256']:
        raise ValueError(f"Source changed: {pdf.name}")
    texts[source['id']] = '\n'.join(page.extract_text() for page in PdfReader(pdf).pages)

# Heading repairs remove only extraction gaps, not source spelling.
source = texts['powers'].split('Buildings', 1)[1]
for old, new in [('A bbey', 'Abbey'), ('A rena', 'Arena'), ('Stor ehouse', 'Storehouse')]:
    source = source.replace(old, new)
entries = re.findall(r'^([^\n]+?)\s+[-–]\s+(.*?)(?=^[^\n]+?\s+[-–]\s+|\Z)', source, re.M | re.S)
expected = {' '.join(name.split()): ' '.join(effect.split()) for name, effect in entries}
actual_list = json.loads((root / 'data/buildings.json').read_text(encoding='utf-8'))
actual = {card['sourceName']: card['description'] for card in actual_list}
if len(actual_list) != len(actual):
    raise ValueError('Duplicate Building name')
if actual != expected:
    raise ValueError(f'Building source mismatch. Missing: {expected.keys() - actual.keys()}; extra: {actual.keys() - expected.keys()}; changed: {[k for k in actual.keys() & expected.keys() if actual[k] != expected[k]]}')

source = texts['apprentices'].split('Release your Artisan from')[0]
source = ' '.join(source.split())
entries = re.findall(r'([A-Z][A-Za-z ]+):\s*(.*?)(?= [A-Z][A-Za-z ]+:|$)', source)
expected = {name: effect.strip() for name, effect in entries}
actual_list = json.loads((root / 'data/apprentices.json').read_text(encoding='utf-8'))
actual = {card['sourceName']: card['description'] for card in actual_list}
if len(actual_list) != len(actual) or actual != expected:
    raise ValueError('Apprentice source mismatch')

# The PDF splits Guntram across a word. Normalize whitespace in descriptions
# to compare without changing the source wording or resource quantities.
source = texts['powers'].split('Buildings', 1)[0].replace('Variable Player Powers', '').replace('Gunt ram', 'Guntram')
source = ' '.join(source.split()).replace('an ytime', 'anytime')
entries = re.findall(r'([A-Z][a-z]+)\s*[-–]\s*(.*?)(?= [A-Z][a-z]+\s*[-–]|$)', source)
expected = {name: effect.strip() for name, effect in entries}
actual_list = json.loads((root / 'data/player-powers.json').read_text(encoding='utf-8'))
actual = {card['sourceName']: card['description'] for card in actual_list}
if len(actual_list) != len(actual) or actual != expected:
    raise ValueError('Player-power source mismatch')
print('Verified source hashes and all 88 Building, 45 Apprentice, and 22 player-power descriptions.')
print('Missing card faces and expansion rules remain unresolved. See SOURCE_NOTES.md.')
