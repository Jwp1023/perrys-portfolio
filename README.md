# Perry's Portfolio

My stock pitches and how they did. The site is plain HTML, CSS and JavaScript in `site/`, with no build step.

- `site/pitches/TICKER.json`: one pitch, with its write-up, chart data and catalysts.
- `site/prices/TICKER.csv`: five years of daily closing prices.
- `site/site.json`: site name, links and the list of pitches.
- `scripts/update_prices.py`: adds each trading day's close. It stops without changing anything if the new prices don't match the ones on file, for example after a stock split.

`.github/workflows/site.yml` puts the site online after every change, and adds closing prices on weekday evenings. To run it by hand, open Actions, then "Site", then "Run workflow".

To add a pitch: put its files in `pitches/`, `prices/` and `images/`, and add the ticker to `site.json`.

For information only. Nothing here is investment advice.
