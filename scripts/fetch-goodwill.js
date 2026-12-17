import 'dotenv/config';
import fetch from 'node-fetch';
import { writeFileSync, mkdirSync } from 'fs';

const OVERPASS_MIRRORS = [
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
];

// Bounding boxes per state [south, west, north, east]
const STATE_BBOXES = [
  [30.1,-88.5,35.0,-84.9],  // AL
  [54.5,-163.0,71.5,-129.0], // AK
  [31.3,-114.8,37.0,-109.0], // AZ
  [33.0,-94.6,36.5,-89.6],  // AR
  [32.5,-124.5,42.0,-114.1], // CA
  [36.9,-109.1,41.0,-102.0], // CO
  [40.9,-73.7,42.1,-71.8],  // CT
  [38.4,-75.8,39.8,-75.0],  // DE
  [24.4,-87.6,31.0,-80.0],  // FL
  [30.4,-85.6,35.0,-80.8],  // GA
  [18.9,-160.3,22.2,-154.8], // HI
  [41.9,-117.2,49.0,-111.0], // ID
  [36.9,-91.5,42.5,-87.0],  // IL
  [37.7,-88.1,41.8,-84.8],  // IN
  [40.4,-96.6,43.5,-90.1],  // IA
  [36.9,-102.1,40.0,-94.6], // KS
  [36.5,-89.6,39.1,-81.9],  // KY
  [28.9,-94.0,33.0,-88.8],  // LA
  [43.0,-71.1,47.5,-66.9],  // ME
  [37.9,-79.5,39.7,-75.0],  // MD
  [41.2,-73.5,42.9,-69.9],  // MA
  [41.7,-90.4,48.3,-82.4],  // MI
  [43.5,-97.2,49.4,-89.5],  // MN
  [30.1,-91.7,35.0,-88.1],  // MS
  [35.9,-95.8,40.6,-89.1],  // MO
  [44.3,-116.0,49.0,-104.0], // MT
  [39.9,-104.1,43.0,-95.3], // NE
  [35.0,-120.0,42.0,-114.0], // NV
  [42.7,-72.6,45.3,-70.6],  // NH
  [38.9,-75.6,41.4,-73.9],  // NJ
  [31.3,-109.1,37.0,-103.0], // NM
  [40.5,-79.8,45.0,-71.9],  // NY
  [33.8,-84.3,36.6,-75.5],  // NC
  [45.9,-104.1,49.0,-96.6], // ND
  [38.4,-84.8,42.0,-80.5],  // OH
  [33.6,-103.0,37.0,-94.4], // OK
  [41.9,-124.6,46.3,-116.5], // OR
  [39.7,-80.5,42.3,-74.7],  // PA
  [41.1,-71.9,42.0,-71.1],  // RI
  [32.0,-83.4,35.2,-78.5],  // SC
  [42.5,-104.1,45.9,-96.4], // SD
  [34.9,-90.3,36.7,-81.6],  // TN
  [25.8,-106.6,36.5,-93.5], // TX
  [36.9,-114.1,42.0,-109.0], // UT
  [42.7,-73.4,45.0,-71.5],  // VT
  [36.5,-83.7,39.5,-75.2],  // VA
  [45.5,-124.8,49.0,-116.9], // WA
  [37.2,-82.6,40.6,-77.7],  // WV
  [42.5,-92.9,47.1,-86.8],  // WI
  [40.9,-111.1,45.0,-104.1], // WY
  [17.9,-65.1,18.6,-64.5],  // PR
];

function buildQuery(bbox) {
  const b = bbox.join(',');
  return `[out:json][timeout:60];
(
  node["shop"~"charity|second_hand|thrift_store"]["name"~"Goodwill",i](${b});
  way["shop"~"charity|second_hand|thrift_store"]["name"~"Goodwill",i](${b});
);
out center tags;`;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function slugify(str) {
  return (str || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

async function queryOverpass(query) {
  for (const mirror of OVERPASS_MIRRORS) {
    try {
      const res = await fetch(mirror, {
        method: 'POST',
        body: `data=${encodeURIComponent(query)}`,
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('json')) return res.json();
    } catch (e) { /* try next */ }
  }
  throw new Error('All Overpass mirrors failed for this chunk');
}

async function main() {
  console.log(`Querying Overpass in ${STATE_BBOXES.length} chunks...`);

  const today = new Date().toISOString().slice(0, 10);
  const seen = new Set();
  const stores = [];

  for (let i = 0; i < STATE_BBOXES.length; i++) {
    process.stdout.write(`Chunk ${i + 1}/${STATE_BBOXES.length}... `);
    try {
      const json = await queryOverpass(buildQuery(STATE_BBOXES[i]));
      let added = 0;
      for (const el of json.elements) {
        const lat = el.lat ?? el.center?.lat;
        const lng = el.lon ?? el.center?.lon;
        if (!lat || !lng) continue;

        const name = el.tags?.name || 'Goodwill';
        const state = (el.tags?.['addr:state'] || '').replace(/^US-/, '');
        const city = el.tags?.['addr:city'] || null;
        const id = `goodwill_${slugify(state)}_${slugify(city)}_${String(el.id).slice(-6)}`;

        if (seen.has(id)) continue;
        seen.add(id);
        added++;

        stores.push({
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
        });
      }
      console.log(`${added} stores`);
    } catch (e) {
      console.log(`FAILED — ${e.message}`);
    }
    if (i < STATE_BBOXES.length - 1) await sleep(10000);
  }

  mkdirSync('data', { recursive: true });
  writeFileSync('data/goodwill.json', JSON.stringify(stores, null, 2));
  console.log(`Wrote ${stores.length} Goodwill stores to data/goodwill.json`);
}

main().catch(err => { console.error(err); process.exit(1); });
