import 'dotenv/config';
import fetch from 'node-fetch';
import { writeFileSync, mkdirSync } from 'fs';

const OVERPASS_MIRRORS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

// Bounding box covers contiguous US + Alaska + Hawaii
const BBOX = '18.0,-180.0,72.0,-60.0';

const QUERY = `
[out:json][timeout:180];
(
  node["shop"~"charity|second_hand|thrift_store"]["name"~"Goodwill",i](${BBOX});
  way["shop"~"charity|second_hand|thrift_store"]["name"~"Goodwill",i](${BBOX});
);
out center tags;
`;

function slugify(str) {
  return (str || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

async function main() {
  console.log('Querying Overpass for Goodwill locations...');

  let res;
  for (const mirror of OVERPASS_MIRRORS) {
    console.log(`Trying ${mirror}...`);
    try {
      res = await fetch(mirror, {
        method: 'POST',
        body: `data=${encodeURIComponent(QUERY)}`,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('json')) break;
      const errText = await res.text();
      console.log(`Failed (${res.status}, ${contentType}): ${errText.slice(0, 300)}`);
      console.log('Trying next mirror...');
    } catch (e) {
      console.log(`Error (${e.message}), trying next mirror...`);
    }
  }

  if (!res?.ok) throw new Error(`All Overpass mirrors failed`);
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
