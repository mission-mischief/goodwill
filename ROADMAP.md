# missionmischief-goodwill — Repo Roadmap & Handoff Notes

## What This Repo Is

Standalone data repo for Mission Mischief.
Collects all Goodwill store locations in the USA via a one-time scrape
of the Goodwill store locator, stores as flat JSON, serves via GitHub Pages.

Fetch URL:
```
https://missionmischief-goodwill.github.io/data/goodwill.json
```

This data changes slowly — new stores open, old ones close.
Monthly refresh is sufficient.

---

## Repo Structure

```
missionmischief-goodwill/
├── data/
│   └── goodwill.json
├── scripts/
│   └── fetch-goodwill.js
├── .github/
│   └── workflows/
│       └── refresh.yml
└── ROADMAP.md
```

---

## Data Source

**Goodwill Store Locator**
- URL: `https://www.goodwill.org/locator/`
- No public API — uses an internal endpoint that powers their store locator map
- The locator map makes XHR requests to fetch store data as JSON
- Inspect Network tab on goodwill.org/locator/ to find the current endpoint
- As of research: the locator calls an endpoint that returns store data including
  name, address, lat, lng, phone, hours
- ~3,200 USA locations
- Changes slowly — monthly refresh is plenty

### How to find the current endpoint
1. Open goodwill.org/locator/ in Chrome
2. Open DevTools → Network tab → filter by XHR/Fetch
3. Interact with the map (zoom, pan, search)
4. Look for requests returning JSON arrays of store objects
5. That URL is the scrape target — update `LOCATOR_URL` in the script

### Alternative approach if endpoint is locked down
Goodwill Industries International has member organizations listed at:
`https://www.goodwill.org/find-jobs-and-services/find-a-goodwill/`
Each member org has its own website with store locations.
If the main locator endpoint is blocked, scrape each member org's store list.
This is more work but more resilient.

---

## Output Schema

```json
{
  "id": "goodwill_ca_riverside_001",
  "name": "Goodwill Southern California — Riverside",
  "type": "goodwill",
  "address": "3700 Van Buren Blvd",
  "city": "Riverside",
  "state": "CA",
  "zip": "92503",
  "lat": 33.9512,
  "lng": -117.4194,
  "website": "https://www.goodwillsocal.org",
  "phone": "(951) 688-1560",
  "hasEvents": false,
  "lastUpdated": "2025-01-01"
}
```

---

## The Fetch Script — scripts/fetch-goodwill.js

```js
import fetch from 'node-fetch';
import fs from 'fs';

// UPDATE THIS — inspect goodwill.org/locator/ network tab to find current endpoint
const LOCATOR_URL = 'https://www.goodwill.org/wp-json/goodwill/v1/locations';

async function fetchGoodwill() {
  const response = await fetch(LOCATOR_URL, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; MissionMischief/1.0)',
      'Accept': 'application/json'
    }
  });

  const data = await response.json();

  // Shape will depend on what the endpoint returns
  // Adjust mapping below to match actual response structure
  const stores = (Array.isArray(data) ? data : data.locations || data.stores || [])
    .map((store, index) => {
      const city = store.city || store.address?.city || '';
      const state = store.state || store.address?.state || '';
      const citySlug = city.toLowerCase().replace(/[^a-z0-9]/g, '');
      const stateSlug = state.toLowerCase().replace(/[^a-z0-9]/g, '');

      return {
        id: `goodwill_${stateSlug}_${citySlug}_${index}`,
        name: store.name || store.title || 'Goodwill',
        type: 'goodwill',
        address: store.address1 || store.address?.street || '',
        city,
        state,
        zip: store.zip || store.postcode || store.address?.zip || '',
        lat: parseFloat(store.lat || store.latitude || 0) || null,
        lng: parseFloat(store.lng || store.longitude || store.lon || 0) || null,
        website: store.website || store.url || null,
        phone: store.phone || null,
        hasEvents: false,
        lastUpdated: new Date().toISOString().split('T')[0]
      };
    })
    .filter(s => s.lat && s.lng);

  fs.writeFileSync('data/goodwill.json', JSON.stringify(stores, null, 2));
  console.log(`Written ${stores.length} Goodwill stores to data/goodwill.json`);
}

fetchGoodwill().catch(console.error);
```

---

## GitHub Action — .github/workflows/refresh.yml

```yaml
name: Refresh Goodwill Data

on:
  schedule:
    - cron: '0 4 1 * *'   # 1st of every month, 4AM UTC
  workflow_dispatch:

jobs:
  refresh:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: '20'

      - name: Install dependencies
        run: npm install

      - name: Fetch Goodwill locations
        run: node scripts/fetch-goodwill.js

      - name: Commit updated data
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "github-actions[bot]@users.noreply.github.com"
          git add data/goodwill.json
          git diff --staged --quiet || git commit -m "chore: refresh goodwill data $(date -u +%Y-%m-%d)"
          git push
```

---

## package.json

```json
{
  "name": "missionmischief-goodwill",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "fetch": "node scripts/fetch-goodwill.js"
  },
  "dependencies": {
    "node-fetch": "^3.3.2"
  }
}
```

---

## GitHub Pages Setup

1. Repo Settings → Pages → Deploy from branch → main → /root
2. Add `.nojekyll` file at root
3. Add `_config.yml`: `plugins: []`
4. Live at: `https://missionmischief-goodwill.github.io/data/goodwill.json`

---

## First Run Checklist

- [ ] Inspect goodwill.org/locator/ network tab — find current locator endpoint
- [ ] Update `LOCATOR_URL` in fetch script
- [ ] Adjust response mapping to match actual JSON shape
- [ ] Create repo on GitHub as `missionmischief-goodwill`
- [ ] Enable GitHub Pages
- [ ] Add `.nojekyll` and `_config.yml`
- [ ] `npm install` + `npm run fetch` locally
- [ ] Commit and push `data/goodwill.json`
- [ ] Add GitHub Action workflow
- [ ] Confirm live at GitHub Pages URL

---

## Status
- [ ] Locator endpoint identified
- [ ] Repo created
- [ ] Initial data seeded
- [ ] GitHub Action running
- [ ] GitHub Pages live
