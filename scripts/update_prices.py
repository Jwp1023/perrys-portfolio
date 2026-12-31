"""Adds each new trading day's closing price for every pitch and SPY.  Usage: update_prices.py SITE_FOLDER [--check]
Writes nothing unless every ticker agrees with the closes already on file and covers the same days."""
import json, sys, time, urllib.request
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
SITE = sys.argv[1].rstrip('/') + '/'; NY = ZoneInfo('America/New_York'); now = datetime.now(NY)
def fetch(t):
    for k in range(4):
        url = f'https://query{1 + k % 2}.finance.yahoo.com/v8/finance/chart/{t}?range=3mo&interval=1d'   # try the second server if the first refuses
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=20) as r: q = json.load(r)['chart']['result'][0]; break
        except Exception as e:
            if k == 3: raise SystemExit(f'STOP: could not get {t}: {e}')
            time.sleep(2 ** (k + 1))
    out = {}
    for ts, c in zip(q['timestamp'], q['indicators']['quote'][0]['close']):
        d = datetime.fromtimestamp(ts, NY)
        if c is None or (d.date() == now.date() and now.hour * 60 + now.minute < 16 * 60 + 20): continue   # today only counts after the close
        out[d.date().isoformat()] = f'{c:.2f}'
    return out
tickers = [*json.load(open(SITE + 'site.json'))['pitches'], 'SPY']; new, files = {}, {}
for t in tickers:
    old = [l.split(',') for l in open(f'{SITE}prices/{t}.csv').read().split()[1:]]; got = fetch(t); files[t] = old
    both = [(d, c, got[d]) for d, c in old if d in got]; bad = [x for x in both if abs(float(x[1]) - float(x[2])) > .011]
    if len(both) < 5: raise SystemExit(f'STOP: {t} has a gap; only {len(both)} days overlap')
    if bad: raise SystemExit(f'STOP: {t} closes on file no longer match (a split, or bad data): {bad[:3]}')
    new[t] = {d: c for d, c in got.items() if d > old[-1][0]}; print(t, len(both), 'days match; new:', new[t] or 'none')
days = {tuple(sorted(v)) for v in new.values()}
if len(days) != 1: raise SystemExit(f'STOP: tickers cover different days: {new}')
if '--check' not in sys.argv and list(days)[0]:
    for t in tickers: open(f'{SITE}prices/{t}.csv', 'w').write('date,close\n' + ''.join(f'{d},{c}\n' for d, c in files[t] + sorted(new[t].items())))
print('NEW DAYS:', ' '.join(list(days)[0]) or 'none')
