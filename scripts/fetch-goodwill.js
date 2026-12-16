import 'dotenv/config';
import fetch from 'node-fetch';
import { writeFileSync, mkdirSync } from 'fs';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

const QUERY = `
[out:json][timeout:180];
area["ISO3166-1"="US"][admin_level=2]->.usa;
(
  node["shop"="charity"]["name"~"Goodwill",i](area.usa);
  way["shop"="charity"]["name"~"Goodwill",i](area.usa);
  node["shop"="second_hand"]["name"~"Goodwill",i](area.usa);
  way["shop"="second_hand"]["name"~"Goodwill",i](area.usa);
);
out center tags;
`;

function slugify(str) {
  return (str || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

async function main() {
  console.log('Querying Overpass for Goodwill locations...');

  let res;
  for (let attempt = 1; attempt <= 3; attempt++) {
    res = await fetch(OVERPASS_URL, {
      method: 'POST',
      body: `data=${encodeURIComponent(QUERY)}`,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    });
    if (res.ok) break;
    console.log(`Overpass attempt ${attempt} failed (${res.status}), retrying in ${attempt * 15}s...`);
    if (attempt < 3) await new Promise(r => setTimeout(r, attempt * 15000));
  }

  if (!res.ok) throw new Error(`Overpass error: ${res.status}`);
  const json = await res.json();

  const today = new Date().toISOString().slice(0, 10);
  const seen = new Set();

  const stores = json.elements.map(el => {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (!lat || !lng) return null;

    const name = el.tags?.name || 'Goodwill';
    const state = (el.tags?.['addr:state'] || '').replace(/^US-/, '');
    const city = el.tags?.['addr:city'] || null;
    const suffix = String(el.id).slice(-6);
    const id = `goodwill_${slugify(state)}_${slugify(city)}_${suffix}`;

    if (seen.has(id)) return null;
    seen.add(id);

    return {
      id,
      name,
      type: 'goodwill',
      address: el.tags?.['addr:street']
        ? `${el.tags['addr:housenumber'] || ''} ${el.tags['addr:street']}`.trim()
        : null,
      city,
      state,
      zip: el.tags?.['addr:postcode'] || null,
      lat,
      lng,
      website: el.tags?.website || null,
      phone: el.tags?.phone || null,
      hasEvents: false,
      lastUpdated: today
    };
  }).filter(Boolean);

  mkdirSync('data', { recursive: true });
  writeFileSync('data/goodwill.json', JSON.stringify(stores, null, 2));
  console.log(`Wrote ${stores.length} Goodwill stores to data/goodwill.json`);
}

main().catch(err => { console.error(err); process.exit(1); });
