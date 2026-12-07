"""Regenerate or verify the client catalog from the shared JSON source."""
import argparse
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--check',action='store_true');args=p.parse_args()
    source=ROOT/'backend/app/translations.json';target=ROOT/'backend/app/static/js/translations.js'
    catalog=json.loads(source.read_text(encoding='utf-8'))
    if not isinstance(catalog,dict) or any(not isinstance(k,str) or not isinstance(v,str) for k,v in catalog.items()):raise SystemExit('Translation catalog must map strings to strings.')
    expected='export const TR = '+json.dumps(catalog,ensure_ascii=False,indent=2)+';\n'
    if args.check:
        if target.read_text(encoding='utf-8')!=expected:raise SystemExit('Client catalog differs. Run tools/sync_translations.py.')
        print('Translation catalogs match.')
    else:target.write_text(expected,encoding='utf-8');print('Client translation catalog regenerated.')
if __name__=='__main__':main()
