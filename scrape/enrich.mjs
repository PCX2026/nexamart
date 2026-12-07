// Enrich products.json with StarTech product-page details:
// brand, key features, warranty, stock — then sync site/products.js.
// Run: node enrich.mjs   (best-effort; failures keep the product as-is)

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const data = JSON.parse(readFileSync(new URL('./products.json', import.meta.url), 'utf8'));

async function fetchText(url, tries = 2) {
  for (let i = 0; i <= tries; i++) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 20000);
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal });
      clearTimeout(t);
      if (res.ok) return await res.text();
    } catch { /* retry */ }
  }
  return null;
}

function clean(s) { return (s || '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(); }

function extract(html) {
  const out = {};

  // Brand: <table class="product-brand"...><td>BrandName</td></table>
  const b = html.match(/product-brand[\s\S]{0,300}?itemprop="name">\s*([^<]{2,60}?)\s*<\/td>/i)
    || html.match(/product-brand[\s\S]{0,400}?<td[^>]*>\s*([^<]{2,60}?)\s*<\/td>/i);
  if (b) out.brand = clean(b[1]);

  // Key features: <ul> inside short-description, drop the "View More Info" li
  const d = html.match(/short-description[\s\S]{0,4000}?<ul>([\s\S]*?)<\/ul>/i);
  if (d) {
    const feats = [...d[1].matchAll(/<li>([\s\S]*?)<\/li>/gi)]
      .map(m => clean(m[1]))
      .filter(x => x && !/view more/i.test(x));
    if (feats.length) out.features = feats.slice(0, 24);
  }

  // Warranty value
  const w = html.match(/Manufacturing\s+Warranty<\/td>\s*<td class="value">\s*([\s\S]+?)\s*<\/td>/i)
    || html.match(/Warranty[\s\S]{0,200}?<td class="value">\s*([\s\S]+?)\s*<\/td>/i);
  if (w) out.warranty = clean(w[1]).slice(0, 60);

  // Stock: <link itemprop="availability" href="http://schema.org/InStock">
  const a = html.match(/itemprop="availability"\s+href="http:\/\/schema\.org\/([A-Za-z]+)\/?/i);
  if (a) out.stock = a[1] === 'InStock' ? 'In Stock' : a[1] === 'OutOfStock' ? 'Out of Stock' : 'Available';
  else if (/<link[^>]*availability[^>]*InStock/i.test(html)) out.stock = 'In Stock';

  // Model (first feature that looks like a model number)
  if (out.features) {
    const model = out.features.find(f => /^(model|model no|model no:|part no)/i.test(f));
    if (model) out.model = model;
  }
  return out;
}

// Simple concurrency pool
const CONC = 5;
let done = 0;
async function pool(items, worker) {
  const queue = items.slice();
  async function next() {
    if (!queue.length) return;
    const it = queue.shift();
    await worker(it);
    return next();
  }
  await Promise.all(Array.from({ length: CONC }, next));
}

await pool(data, async p => {
  done++;
  if (done % 25 === 0) console.log(`progress ${done}/${data.length}`);
  if (!p.url) return;
  const html = await fetchText(p.url);
  if (html) Object.assign(p, extract(html));
});

// Trim heavy fields for embedding: keep brand/features/warranty/stock only
const slim = data.map(p => ({
  id: p.id, name: p.name, url: p.url, slug: p.slug,
  image: p.image, price: p.price, price_old: p.price_old, save: p.save,
  description: p.description, category: p.category, image_local: p.image_local,
  ...(p.brand ? { brand: p.brand } : {}),
  ...(p.features?.length ? { features: p.features } : {}),
  ...(p.warranty ? { warranty: p.warranty } : {}),
  ...(p.stock ? { stock: p.stock } : {}),
  ...(p.model ? { model: p.model } : {}),
}));

writeFileSync(join(HERE, 'products.json'), JSON.stringify(slim, null, 2));

// Sync into the site
const siteDir = join(HERE, '..', 'site');
writeFileSync(join(siteDir, 'products.json'), JSON.stringify(slim, null, 2));
writeFileSync(join(siteDir, 'products.js'), '// generated from StarTech scrape + enrich\nwindow.PRODUCTS = ' + JSON.stringify(slim) + ';\n');

const withBrand = slim.filter(p => p.brand).length;
const withFeats = slim.filter(p => p.features?.length).length;
console.log(`\nDone: ${data.length} products. brand: ${withBrand}, features: ${withFeats}, warranty: ${slim.filter(p => p.warranty).length}, stock: ${slim.filter(p => p.stock).length}`);
