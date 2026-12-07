// StarTech scraper — Node 18+ (uses global fetch)
// Crawls category listing pages, extracts products (Schema.org markup),
// downloads product images locally, and writes products.json.

import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const OUT_DIR = process.cwd();
mkdirSync(join(OUT_DIR, 'img'), { recursive: true });

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const BASE = 'https://www.startech.com.bd';

// Broad, popular categories to draw 150+ unique products from.
// Each gets crawled up to `maxPages` pages. Pages that 404 / have no products are skipped.
const CATEGORIES = [
  'accessories/headphone',
  'accessories/keyboards',
  'accessories/bluetooth-speaker',
  'accessories/microphone',
  'accessories/mouse-pad',
  'gaming-laptop',
  'laptop-notebook/laptop',
  'msi-gaming-laptop',
  'television-startech',
  'air-conditioner',
  'washing-machine',
  'geyser-water-heater',
  'oven',
  'blender',
  'fan',
  'accessories/digital-voice-recorder',
];

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

// Turn a price like "8,800" into 8800 (strip currency symbol + commas)
function toNum(s) {
  if (!s) return null;
  const m = s.replace(/[^\d]/g, '');
  return m ? parseInt(m, 10) : null;
}

// Extract clean short description (plain text from the <ul>)
function cleanDesc(chunk) {
  const m = chunk.match(/short-description">([\s\S]*?)<\/div>/);
  if (!m) return '';
  return m[1]
    .replace(/<li>/gi, '• ')
    .replace(/<\/ul>|<ul[^>]*>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .replace(/•\s*\n?/g, '')
    .trim()
    .slice(0, 180);
}

function parseProducts(html) {
  const out = [];
  const chunks = html.split('<div class="p-item"');
  for (let i = 1; i < chunks.length; i++) {
    const chunk = chunks[i];
    const url = chunk.match(/itemprop="url"\s+content="([^"]+)"/)?.[1];
    const name = chunk.match(/itemprop="name"\s+content="([^"]+)"/)?.[1];
    const img = chunk.match(/itemprop="image"\s+src="([^"]+)"/)?.[1];
    if (!url || !name) continue; // safety

    const priceNew = chunk.match(/price-new">([^<]+)</)?.[1]?.trim() || '';
    const priceOld = chunk.match(/price-old">([^<]+)</)?.[1]?.trim() || '';
    const save = chunk.match(/class="mark">([^<]+)</)?.[1]?.trim() || '';
    const pid = chunk.match(/cart\.add\('(\d+)'/)?.[1] || '';

    out.push({
      id: pid,
      name,
      url,
      slug: url.replace(BASE, '').replace(/^\//, '').replace(/\.html?$/, ''),
      image: img || '',
      price: toNum(priceNew),
      price_old: toNum(priceOld),
      save: save,
      description: cleanDesc(chunk),
    });
  }
  return out;
}

const seen = new Set();
const products = [];

// Round-robin: page 1 of every category, then page 2, etc. → balanced variety.
const TARGET = 150;
const EXHAUSTED = new Set();
for (let page = 1; page <= 6; page++) {
  if (products.length >= TARGET + 5) break;
  let any = false;
  for (const cat of CATEGORIES) {
    if (products.length >= TARGET + 5) break;
    if (EXHAUSTED.has(cat)) continue;
    const url = page === 1 ? `${BASE}/${cat}` : `${BASE}/${cat}?page=${page}`;
    try {
      const html = await fetchText(url);
      const items = parseProducts(html);
      let fresh = 0;
      for (const p of items) {
        if (seen.has(p.slug)) continue;
        if (!p.price) continue; // skip out-of-stock / no-price items
        seen.add(p.slug);
        p.category = cat;
        products.push(p);
        fresh++;
      }
      console.log(`${cat} p${page}: ${items.length} items, ${fresh} new (total ${products.length})`);
      any = any || fresh > 0 || items.length > 0;
      if (items.length === 0 || fresh === 0) EXHAUSTED.add(cat); // no new items → stop paging this cat
    } catch (e) {
      console.log(`${cat} p${page}: ERR ${e.message}`);
      EXHAUSTED.add(cat);
    }
  }
  if (!any) break;
}

const final = products.slice(0, TARGET);
console.log(`\nTotal collected: ${products.length} -> keeping ${final.length}`);

// Download images (dedupe by slug), best-effort
const imgMap = {};
for (const p of final) {
  const fname = `${p.slug.replace(/[^\w-]+/g, '-').replace(/-+/g, '-')}.webp`;
  p.image_local = `img/${fname}`;
  const dest = join(OUT_DIR, 'img', fname);
  if (existsSync(dest)) { imgMap[p.slug] = p.image_local; continue; }
  if (!p.image) { imgMap[p.slug] = ''; continue; }
  try {
    const res = await fetch(p.image, { headers: { 'User-Agent': UA } });
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      writeFileSync(dest, buf);
      imgMap[p.slug] = p.image_local;
    } else {
      imgMap[p.slug] = p.image; // fall back to remote
    }
  } catch {
    imgMap[p.slug] = p.image; // fall back to remote
  }
}

writeFileSync(join(OUT_DIR, 'products.json'), JSON.stringify(final, null, 2));
console.log(`Wrote products.json (${final.length} products). Images in img/.`);
