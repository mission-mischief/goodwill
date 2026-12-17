# missionmischief-goodwill

A data pipeline that collects all Goodwill store locations across the USA and serves them as a static JSON file via GitHub Pages. Location data is fetched from OpenStreetMap via the Overpass API and refreshed automatically on a monthly schedule.

## Data

```
https://missionmischief-goodwill.github.io/data/goodwill.json
```

Each record includes name, address, city, state, zip, coordinates, phone, and website.

## Usage

```bash
npm install
npm run fetch
```

## Refresh Schedule

A GitHub Action runs on the 1st of every month to pull the latest data and commit any changes.

## Data Source

Location data is sourced from [OpenStreetMap](https://www.openstreetmap.org/) via the [Overpass API](https://overpass-api.de/).
OpenStreetMap data is © OpenStreetMap contributors, available under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/).

## License

MIT © 2026 Loyal9 LLC
