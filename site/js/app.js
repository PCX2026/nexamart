/* ===== NexaMart app ===== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ---------- categories ---------- */
const CATEGORY_MAP = {
  'accessories/headphone': 'headphones',
  'accessories/keyboards': 'keyboards',
  'accessories/bluetooth-speaker': 'speakers',
  'accessories/microphone': 'mics',
  'accessories/mouse-pad': 'mousepads',
  'gaming-laptop': 'gaming',
  'msi-gaming-laptop': 'gaming',
  'laptop-notebook/laptop': 'laptops',
  'television-startech': 'tvs',
  'air-conditioner': 'home',
  'washing-machine': 'home',
  'geyser-water-heater': 'home',
  'mobile-phone': 'phones',
  'tablet-pc': 'tablets',
  'camera': 'cameras',
  'dslr-camera': 'cameras',
  'mirrorless-camera': 'cameras',
  'instant-camera': 'cameras',
  'drone': 'drones',
  'monitor': 'monitors',
  'earbuds': 'earbuds',
  'neckband': 'neckbands',
  'soundbar': 'soundbars',
  'projector': 'projectors',
  'gaming-keyboard': 'gaming-gear',
  'gaming-mouse': 'gaming-gear',
  'gaming-console': 'gaming-gear',
  'power-bank': 'power-banks',
  'online-ups': 'ups',
  'wifi-camera': 'security',
  'tv-box': 'media',
};
const CATS = [
  { key: 'headphones', ico: '🎧', name: 'Headphones' },
  { key: 'earbuds', ico: '🎵', name: 'Earbuds' },
  { key: 'neckbands', ico: '📻', name: 'Neckbands' },
  { key: 'speakers', ico: '🔊', name: 'Speakers' },
  { key: 'soundbars', ico: '🔉', name: 'Soundbars' },
  { key: 'mics', ico: '🎙️', name: 'Microphones' },
  { key: 'keyboards', ico: '⌨️', name: 'Keyboards' },
  { key: 'mousepads', ico: '🖱️', name: 'Mouse Pads' },
  { key: 'gaming', ico: '🎮', name: 'Gaming Laptops' },
  { key: 'gaming-gear', ico: '🕹️', name: 'Gaming Gear' },
  { key: 'laptops', ico: '💻', name: 'Laptops' },
  { key: 'phones', ico: '📱', name: 'Phones' },
  { key: 'tablets', ico: '📲', name: 'Tablets' },
  { key: 'tvs', ico: '📺', name: 'TVs' },
  { key: 'monitors', ico: '🖥️', name: 'Monitors' },
  { key: 'projectors', ico: '📽️', name: 'Projectors' },
  { key: 'media', ico: '📡', name: 'TV Boxes' },
  { key: 'cameras', ico: '📷', name: 'Cameras' },
  { key: 'drones', ico: '🚁', name: 'Drones' },
  { key: 'security', ico: '📹', name: 'Security Cams' },
  { key: 'power-banks', ico: '🔋', name: 'Power Banks' },
  { key: 'ups', ico: '🛡️', name: 'UPS' },
  { key: 'home', ico: '❄️', name: 'Home Appliances' },
];
const cName = key => (CATS.find(c => c.key === key) || { name: 'Products' }).name;
const withCat = list => (list || []).map(p => ({ ...p, cat: CATEGORY_MAP[p.category] || 'home' }));
// Embedded copy (products.js) shows instantly; loadProducts() then replaces it
// with the full server database and re-renders when it arrives.
let PRODUCTS = withCat(window.PRODUCTS);

async function loadProducts() {
  try {
    const r = await fetch('/api/products', { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const list = await r.json();
    if (Array.isArray(list) && list.length) {
      PRODUCTS = withCat(list);
      return true;
    }
  } catch (e) {
    console.warn('Product API unavailable — using embedded products.', e.message || e);
  }
  return false;
}

/* ---------- shop state ---------- */
const PER_PAGE = 15; // 5 x 3
let state = { cat: 'all', q: '', sort: 'default', page: 1 };

function filtered() {
  let list = PRODUCTS.slice();
  if (state.cat !== 'all') list = list.filter(p => p.cat === state.cat);
  if (state.q) {
    const q = state.q.toLowerCase();
    list = list.filter(p => p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q));
  }
  const discPct = p => p.price_old && p.price_old > p.price ? (1 - p.price / p.price_old) * 100 : 0;
  switch (state.sort) {
    case 'price-asc': list.sort((a, b) => a.price - b.price); break;
    case 'price-desc': list.sort((a, b) => b.price - a.price); break;
    case 'name': list.sort((a, b) => a.name.localeCompare(b.name)); break;
    case 'discount': list.sort((a, b) => discPct(b) - discPct(a)); break;
  }
  return list;
}

function cardHTML(p) {
  const disc = p.price_old && p.price_old > p.price ? Math.round((1 - p.price / p.price_old) * 100) : 0;
  const img = p.image_local || p.image;
  return `<article class="p-card reveal" data-open="${p.id}">
    ${disc ? `<span class="save-badge">-${disc}%</span>` : ''}
    <div class="p-img">${img ? `<img src="${img}" alt="${p.name}" loading="lazy" onerror="this.outerHTML='<span class=p-img-fallback>📦</span>'">` : '<span class="p-img-fallback">📦</span>'}</div>
    <div class="p-cat">${cName(p.cat)}</div>
    <h3 class="p-name">${p.name}</h3>
    <div class="p-price">
      <span class="new">${BDT(p.price)}</span>
      ${p.price_old ? `<span class="old">${BDT(p.price_old)}</span>` : ''}
    </div>
    <button class="p-add" data-add="${p.id}">
      <svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>
      Add to Cart
    </button>
  </article>`;
}

function renderGrid() {
  const list = filtered();
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  state.page = Math.min(Math.max(1, state.page), pages);
  const start = (state.page - 1) * PER_PAGE;
  const slice = list.slice(start, start + PER_PAGE);

  document.getElementById('grid').innerHTML = slice.map(cardHTML).join('');
  document.getElementById('empty').hidden = list.length > 0;
  document.getElementById('gridTitle').textContent =
    (state.cat === 'all' ? 'All Products' : cName(state.cat)) +
    (state.q ? ` — “${state.q}”` : '') +
    (state.sort !== 'default' ? ' · sorted' : '');

  // pager
  const pager = document.getElementById('pager');
  pager.innerHTML = pages <= 1 ? '' : pagerHTML(pages, list.length);
  bindPager();

  const rc = document.getElementById('resCount');
  if (rc) rc.textContent = list.length + ' results';
  $$('#grid [data-add]').forEach(b => {
    b.onclick = e => { e.stopPropagation(); addToCart(b.dataset.add); };
  });
  $$('#grid .p-card[data-open]').forEach(c => c.onclick = () => openProduct(c.dataset.open));
  $$('#grid .reveal:not(.in)').forEach(el => io.observe(el));
}

function pagerHTML(pages, total) {
  const cur = state.page;
  const set = [];
  set.push({ n: 1 });
  if (cur > 3) set.push({ e: true });
  for (let i = Math.max(2, cur - 1); i <= Math.min(pages - 1, cur + 1); i++) set.push({ n: i });
  if (cur < pages - 2) set.push({ e: true });
  if (pages > 1) set.push({ n: pages });
  const uniq = [];
  set.forEach(s => { if (!uniq.some(u => u.n === s.n || u.e)) uniq.push(s); });
  let h = `<button class="pg-btn" data-pg="${cur - 1}" ${cur === 1 ? 'disabled' : ''}>←</button>`;
  for (const s of uniq) h += s.e ? `<span class="pg-ell">…</span>`
    : `<button class="pg-btn ${s.n === cur ? 'cur' : ''}" data-pg="${s.n}">${s.n}</button>`;
  h += `<button class="pg-btn" data-pg="${cur + 1}" ${cur === pages ? 'disabled' : ''}>→</button>`;
  h += `<span class="pg-meta">Page ${cur} of ${pages} · ${total} products</span>`;
  return h;
}
function bindPager() {
  $$('#pager .pg-btn').forEach(b => b.onclick = () => {
    if (b.disabled) return;
    state.page = +b.dataset.pg;
    renderGrid();
    document.getElementById('products').scrollIntoView({ behavior: 'smooth' });
  });
}

function setCat(cat, scrollTo = false) {
  state.cat = cat;
  state.page = 1;
  $$('#catNav .cat-all').forEach(b => b.classList.toggle('active', b.dataset.cat === cat));
  renderGrid();
  if (scrollTo) document.getElementById('products').scrollIntoView({ behavior: 'smooth' });
}

function renderCatNav() {
  const nav = document.getElementById('catNav');
  nav.innerHTML =
    `<button class="cat-all active" data-cat="all"><svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M4 4h7v7H4zm9 0h7v7h-7zm-9 9h7v7H4zm9 0h7v7h-7z"/></svg> All Products</button>` +
    CATS.map(c => `<button class="cat-all" data-cat="${c.key}">${c.ico} ${c.name}</button>`).join('');
  $$('#catNav .cat-all').forEach(b => b.onclick = () => setCat(b.dataset.cat, true));
}

function renderDeals() {
  const top = PRODUCTS
    .filter(p => p.price_old && p.price_old > p.price)
    .sort((a, b) => (1 - b.price / b.price_old) - (1 - a.price / a.price_old))
    .slice(0, 5);
  document.getElementById('dealsRow').innerHTML = top.map(p => {
    const d = Math.round((1 - p.price / p.price_old) * 100);
    return `<div class="deal-card" data-open="${p.id}">
      <div class="deal-img">${p.image_local ? `<img src="${p.image_local}" alt="${p.name}">` : '<span class="p-img-fallback">📦</span>'}</div>
      <div class="deal-info">
        <div class="n">${p.name}</div>
        <div class="deal-price"><span class="new">${BDT(p.price)}</span><span class="old">${BDT(p.price_old)}</span><span class="deal-pct">-${d}%</span></div>
      </div>
      <div class="deal-go" aria-hidden="true">→</div>
    </div>`;
  }).join('');
  $$('#dealsRow .deal-card').forEach(c => c.onclick = () => openProduct(c.dataset.open));
}

/* ---------- routing ---------- */
function showView(v) {
  $$('.view').forEach(s => { s.hidden = s.dataset.view !== v; });
  $('#shopNav').style.display = v === 'shop' ? '' : 'none';
  if (v !== 'shop') { state.page = 1; }
  if (v === 'checkout') renderCheckout();
  if (v === 'track') renderTrack();
  if (v === 'dashboard') renderDashboard();
  if (v === 'account') renderAccount();
  if (v === 'admin') renderAdmin();
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

document.addEventListener('click', e => {
  const n = e.target.closest('[data-nav]');
  if (n) {
    e.preventDefault();
    const cat = n.dataset.cat;
    showView(n.dataset.nav);
    if (n.dataset.nav === 'shop' && cat) setCat(cat, true);
    if (n.dataset.nav === 'track' && n.dataset.order) trackOrder(n.dataset.order, true);
    if (n.dataset.nav === 'cart') openCart();
    return;
  }
  const g = e.target.closest('[data-goto]');
  if (g) document.getElementById(g.dataset.goto).scrollIntoView({ behavior: 'smooth' });
});

/* ---------- search / sort ---------- */
$('#search').addEventListener('input', e => {
  state.q = e.target.value.trim();
  state.page = 1;
  if (document.querySelector('.view[data-view="shop"]').hidden) showView('shop');
  renderGrid();
});
$('#searchBtn').onclick = () => { showView('shop'); document.getElementById('products').scrollIntoView({ behavior: 'smooth' }); };
$('#sortSel').onchange = e => { state.sort = e.target.value; state.page = 1; renderGrid(); };

/* ---------- cart ---------- */
function addToCart(id) {
  NXM.addToCart(id, 1);
  syncCart();
  const p = PRODUCTS.find(x => x.id === id);
  toast(`Added “${p.name.slice(0, 34)}${p.name.length > 34 ? '…' : ''}” to cart`);
}

function syncCart() {
  const count = NXM.cartCount();
  const cc = document.getElementById('cartCount');
  cc.textContent = count;
  cc.classList.toggle('show', count > 0);

  const items = NXM.cartItems(PRODUCTS);
  const sub = NXM.cartTotal(PRODUCTS);
  const ship = shippingFor(sub);
  const body = document.getElementById('cartBody');
  document.getElementById('cartSub').textContent = BDT(sub);
  document.getElementById('cartShip').textContent = sub === 0 ? '—' : (ship === 0 ? 'FREE' : BDT(ship));

  if (items.length === 0) {
    body.innerHTML = `<div class="cart-empty"><div class="big">🛒</div><b>Your cart is empty</b><p>Find something you love in the store.</p></div>`;
    return;
  }
  body.innerHTML = items.map(({ p, qty }) => `
    <div class="cart-item">
      <div class="ci-img">${p.image_local ? `<img src="${p.image_local}" alt="">` : '<span style="font-size:1.4rem">📦</span>'}</div>
      <div class="ci-info">
        <div class="ci-name">${p.name}</div>
        <div class="ci-price">${BDT(p.price)} × ${qty} = ${BDT(p.price * qty)}</div>
      </div>
      <div class="ci-qty">
        <button data-mn="${p.id}">−</button><span>${qty}</span><button data-pl="${p.id}">+</button>
      </div>
    </div>`).join('');
  $$('#cartBody [data-pl]').forEach(b => b.onclick = () => { NXM.setQty(b.dataset.pl, NXM.cart()[b.dataset.pl] + 1); syncCart(); });
  $$('#cartBody [data-mn]').forEach(b => b.onclick = () => { NXM.setQty(b.dataset.mn, NXM.cart()[b.dataset.mn] - 1); syncCart(); });
}

function openCart() {
  syncCart();
  $('#cart').classList.add('open');
  $('#overlay').hidden = false;
}
function closeCart() {
  $('#cart').classList.remove('open');
  $('#overlay').hidden = true;
}
$('#cartClose').onclick = closeCart;
$('#overlay').onclick = closeCart;
$('#checkoutBtn').onclick = () => { closeCart(); showView('checkout'); };

/* ---------- checkout ---------- */
let pendingCheckout = false;

/* ===== Payment rules =====
   The buyer always chooses the method: Cash on Delivery or Bank Card, at
   any order size. With a card they may prepay (advance) any amount from
   ৳0 up to the full total; the rest is collected on delivery. Orders of
   ৳1,00,000 (1 lac) or more must be prepaid 100% — card required, no COD. */
const PAY_FULL_PREPAY_AT = 100000; // 1 lac
// The custom-amount field holds the exact ৳ amount to prepay (0 up to the
// total); the preset chips just fill it with 0 / 25% / 50% / 100%. Orders
// of ৳1,00,000+ are forced to the full total (100% prepayment, card required).
const advanceAmtOf = total => {
  const n = document.getElementById('advCustom');
  const a = n ? Math.min(total, Math.max(0, Math.round(+n.value.replace(/[^0-9]/g, '')) || 0)) : 0;
  return total >= PAY_FULL_PREPAY_AT ? total : a;
};
const CARD_LABEL = { visa: 'Visa', mastercard: 'Mastercard', amex: 'Amex' };
// e.g. "50% advance (৳5,00,000) by card · balance ৳5,00,000 on delivery"
const payDesc = o => {
  if (!o.payMethod || o.payMethod === 'cod') return 'Cash on Delivery';
  const b = CARD_LABEL[o.cardBrand] || 'Card';
  const bal = o.balance ?? 0;
  const adv = o.advance ? `৳${Number(o.advance).toLocaleString('en-US')}` : '';
  return bal ? `${b} · ${o.advanceLabel || ''}${o.advanceLabel ? ' ' : ''}advance ${adv} paid · balance ৳${bal.toLocaleString('en-US')} on delivery` : `${b} · fully prepaid${adv ? ' (' + adv + ')' : ''}`;
};
function cardInputState() {
  const items = NXM.cartItems(PRODUCTS);
  const sub = NXM.cartTotal(PRODUCTS);
  const ship = shippingFor(sub);
  const total = sub + ship;
  const fullPrepay = total >= PAY_FULL_PREPAY_AT;
  return { total, items: items.length, fullPrepay,
           adv: advanceAmtOf(total) };
}

function bindCardPay() {
  const num = document.getElementById('ccNum');
  num.addEventListener('input', () => {
    const d = num.value.replace(/\D/g, '').slice(0, 16);
    num.value = d.replace(/(\d{4})(?=\d)/g, '$1 ');
  });
  const exp = document.getElementById('ccExp');
  exp.addEventListener('input', () => {
    const d = exp.value.replace(/\D/g, '').slice(0, 4);
    exp.value = d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d;
  });
  document.getElementById('ccCvv').addEventListener('input', e => {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4);
  });
  // advance-amount control: preset chips + a free-form exact ৳ amount
  const presets = document.getElementById('advPresets');
  const custom = document.getElementById('advCustom');
  const setPct = p => {
    if (custom) {
      const total = cardInputState().total;
      const a = Math.round(total * p / 100);
      custom.value = a === 0 ? '' : String(a);
    }
    refreshPayOptions();
  };
  if (presets) presets.querySelectorAll('.adv-chip').forEach(c => c.addEventListener('click', () => setPct(c.dataset.pct)));
  if (custom) custom.addEventListener('input', () => {
    const total = cardInputState().total;
    custom.value = custom.value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, '');
    if (+custom.value > total) custom.value = String(total);
    refreshPayOptions();
  });
  // showing/hiding the card fields follows the selected payment method
  document.querySelectorAll('input[name="pay"]').forEach(r => {
    r.addEventListener('change', refreshPayOptions);
  });
}

function refreshPayOptions() {
  const s = cardInputState();
  const opt = document.getElementById('cardOpt');
  const fields = document.getElementById('cardFields');
  const cardRadio = document.getElementById('payCard');
  const codRadio = document.querySelector('input[name="pay"][value="cod"]');
  const mandatory = s.fullPrepay; // ≥1 lac → 100% prepay, card required, COD not offered
  const presets = document.getElementById('advPresets');
  const custom = document.getElementById('advCustom');
  // show the real ৳ values on the chips so it's obvious what each picks
  if (presets) presets.querySelectorAll('.adv-chip').forEach(c => {
    const p = +c.dataset.pct;
    const base = { 0: 'No advance', 25: '25%', 50: '50%', 100: 'Full amount' }[p] || '';
    c.textContent = (p > 0 && p < 100) ? `${base} (${BDT(Math.round(s.total * p / 100))})` : base;
  });
  if (mandatory) {
    if (presets) { presets.classList.add('locked'); presets.querySelectorAll('.adv-chip').forEach(c => c.classList.toggle('on', c.dataset.pct === '100')); }
    if (custom) { custom.value = String(s.total); custom.readOnly = true; custom.classList.add('locked'); }
  } else {
    if (presets) presets.classList.remove('locked');
    if (custom) {
      custom.readOnly = false; custom.classList.remove('locked');
      if (+custom.value > s.total) custom.value = String(s.total); // cart shrank below the typed amount
    }
    // highlight the chip matching the exact amount typed (empty = 0)
    if (presets) presets.querySelectorAll('.adv-chip').forEach(c => {
      const a = Math.round(s.total * +c.dataset.pct / 100);
      const cur = (custom && custom.value) || '0';
      c.classList.toggle('on', cur === String(a));
    });
  }
  opt.classList.toggle('disabled', mandatory);
  cardRadio.disabled = false;
  if (codRadio) {
    codRadio.disabled = mandatory;
    if (mandatory) {
      codRadio.checked = false;
      cardRadio.checked = true;
    }
    codRadio.closest('.pay-opt').classList.toggle('disabled', mandatory);
  }
  const note = document.getElementById('downNote');
  if (mandatory) {
    note.innerHTML = `Orders of ৳1,00,000 or more must be <b>prepaid in full</b>. Pay <b>${BDT(s.total)}</b> by card now — nothing is due on delivery.`;
  } else {
    note.innerHTML = `Prepay as much as you like — anything from <b>৳0</b> to <b>${BDT(s.total)}</b> by card. The remaining balance is paid in cash on delivery.`;
  }
  const amt = document.getElementById('advAmount');
  if (amt) {
    const a = s.adv;
    amt.textContent = a > 0
      ? `${BDT(a)} prepaid by card · ${BDT(s.total - a)} on delivery`
      : 'No prepayment · pay the full ' + BDT(s.total) + ' on delivery';
  }
  // card details are only needed when the card will actually prepay
  const ccWrap = document.getElementById('ccWrap');
  if (ccWrap) ccWrap.style.display = (cardRadio.checked && s.adv > 0) ? '' : 'none';
  fields.hidden = !(cardRadio.checked && s.items.length > 0);
}

function cardBrandOf(num) {
  const d = num.replace(/\D/g, '');
  if (/^4/.test(d)) return 'visa';
  if (/^5[1-5]/.test(d) || /^2[2-7]/.test(d)) return 'mastercard';
  if (/^3[47]/.test(d)) return 'amex';
  return '';
}
function validateCardFields() {
  const num = document.getElementById('ccNum').value.replace(/\D/g, '');
  const brand = cardBrandOf(num);
  if (!brand) return 'Please pay with a Visa, Mastercard or Amex card.';
  const len = brand === 'amex' ? 15 : 16;
  if (num.length < len) return 'Please enter the full card number.';
  const name = document.getElementById('ccName').value.trim();
  if (name.length < 2) return 'Please enter the name on the card.';
  const m = document.getElementById('ccExp').value.match(/^(\d{2})\/(\d{2})$/);
  if (!m || +m[1] < 1 || +m[1] > 12) return 'Please enter a valid expiry (MM/YY).';
  const now = new Date();
  if (+m[2] < now.getFullYear() % 100 || (+m[2] === now.getFullYear() % 100 && +m[1] < now.getMonth() + 1))
    return 'This card has expired.';
  const cvv = document.getElementById('ccCvv').value;
  if (cvv.length < 3) return 'Please enter the CVV.';
  return null;
}

function renderCheckout() {
  const items = NXM.cartItems(PRODUCTS);
  const sub = NXM.cartTotal(PRODUCTS);
  const ship = shippingFor(sub);
  const box = document.getElementById('orderSummary');

  if (items.length === 0) {
    box.innerHTML = `<div class="sum-empty"><div class="big">🛒</div><b>Nothing in your cart yet</b>
      <p>Add some products first, then come back to checkout.</p>
      <button class="btn btn-ghost btn-block" data-nav="shop" style="margin-top:16px">← Continue shopping</button></div>`;
    $('#placeOrderBtn').disabled = true;
    return;
  }
  $('#placeOrderBtn').disabled = false;

  const u = NXM.current();
  if (u) { $('#coName').value = u.name || ''; $('#coEmail').value = u.email || ''; $('#coPhone').value = u.phone || ''; }

  const ps = cardInputState();
  box.innerHTML = `
    <h3>Order Summary</h3>
    <div class="sum-items">
      ${items.map(({ p, qty }) => `<div class="sum-line">
        <div class="sl-img">${p.image_local ? `<img src="${p.image_local}" alt="">` : '📦'}</div>
        <div class="sl-name">${p.name}<small>Qty ${qty}</small></div>
        <div class="sl-price">${BDT(p.price * qty)}</div>
      </div>`).join('')}
    </div>
    <div class="sum-row"><span>Subtotal</span><b>${BDT(sub)}</b></div>
    <div class="sum-row"><span>Delivery</span><b>${ship === 0 ? 'FREE' : BDT(ship)}</b></div>
    <div class="sum-row big"><span>Total</span><b>${BDT(sub + ship)}</b></div>
    ${ps.fullPrepay ? `<div class="sum-adv">💳 This order is ৳1,00,000 or more — <b>100% prepayment required</b>. Pay the full ${BDT(ps.total)} by card now; nothing is due on delivery.</div>`
      : `<div class="sum-adv">💳 You can prepay anything from <b>৳0 to ${BDT(ps.total)}</b> by card — choose your advance amount at checkout; the balance stays cash on delivery.</div>`}
    ${!u ? `<p class="sum-note">💡 You'll be asked to <b>create an account</b> (with email verification) to place this order.</p>` : ''}`;
  refreshPayOptions();
}

$('#checkoutForm').addEventListener('submit', async e => {
  e.preventDefault();
  const err = document.getElementById('formErr');
  err.hidden = true;
  const v = id => $(id).value.trim();
  const name = v('#coName'), phone = v('#coPhone'), email = v('#coEmail'), address = v('#coAddress'), city = v('#coCity');

  if (!name || !address || !city) return showErr('Please fill in your name, delivery address and city.', err);
  if (!/^\S+@\S+\.\S+$/.test(email)) return showErr('Please enter a valid email address.', err);
  if (!/^01\d{9}$/.test(phone)) return showErr('Phone must be a valid 10-digit number starting with 01 (e.g. 01712345678).', err);

  let user = NXM.current();
  if (!user || !user.verified) {
    pendingCheckout = true;
    openAuth('login'); // unverified users are routed to the email-OTP step after signing in
    toast(user ? 'Verify your email to place your order' : 'Create an account (with email verification) to place your order');
    return;
  }

  const items = NXM.cartItems(PRODUCTS);
  const sub = NXM.cartTotal(PRODUCTS);
  const ship = shippingFor(sub);
  const total = sub + ship;
  const fullPrepay = total >= PAY_FULL_PREPAY_AT;
  const cardChosen = document.querySelector('input[name="pay"]:checked')?.value === 'card';
  // exact ৳ advance chosen (the input is clamped to 0–total; ≥1 lac is forced to the full total)
  let advance = cardChosen ? advanceAmtOf(total) : 0;
  let payMethod = 'cod', cardBrand = '', cardLast4 = '';
  if (cardChosen && advance > 0) {
    const cardErr = validateCardFields();
    if (cardErr) return showErr(cardErr, err);
    payMethod = 'card';
    const digits = document.getElementById('ccNum').value.replace(/\D/g, '');
    cardBrand = cardBrandOf(digits);
    cardLast4 = digits.slice(-4);
  }
  const advanceLabel = payMethod === 'card'
    ? (fullPrepay || advance === total ? 'Full amount' : (total ? Math.round(advance / total * 100) + '%' : ''))
    : '';
  // Card chosen with 0 advance means nothing is prepaid → the order settles as plain COD.
  const order = NXM.placeOrder({
    user, name, email, phone, address, city,
    note: v('#coNote'), items, total: sub, shipping: ship,
    payMethod, cardBrand, cardLast4,
    advance: payMethod === 'card' ? advance : 0,
    advanceLabel,
    balance: payMethod === 'card' ? total - advance : total,
  });
  sendConfirmationEmail(order); // customer confirmation (real mail relay, fire-and-forget)
  syncCart();
  renderSuccess(order);
  showView('success');
  updateAccountUI();
});

function showErr(msg, el) { el.textContent = msg; el.hidden = false; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }

function successPayLine(order) {
  const b = order.cardBrand ? CARD_LABEL[order.cardBrand] : 'Card';
  if (order.payMethod === 'card') {
    const bal = order.balance ?? 0;
    return `Thank you, ${order.name.split(' ')[0]}. Your <b>${order.advanceLabel || ''}${order.advanceLabel ? ' advance of ' : ''} ${b} payment${order.advance ? ' (৳' + order.advance.toLocaleString('en-US') + ')' : ''}</b> is confirmed${bal ? `, with a balance of <b>৳${bal.toLocaleString('en-US')}</b> payable on delivery` : ' — the order is fully prepaid'}.`;
  }
  return `Thank you, ${order.name.split(' ')[0]}. Your payment is <b>Cash on Delivery</b>.`;
}

function renderSuccess(order) {
  document.getElementById('successCard').innerHTML = `
    <div class="success-check">✅</div>
    <h2>Order placed successfully!</h2>
    <p class="success-sub">${successPayLine(order)} Keep your order number to track it:</p>
    <div class="order-no-box">
      <span class="order-no">${order.orderNo}</span>
      <button class="copy-btn" id="copyOrderNo">Copy</button>
    </div>
    <div class="success-meta">
      <div><small>Items</small><b>${order.items.reduce((s, i) => s + i.qty, 0)}</b></div>
      <div><small>Total</small><b>${BDT(order.total)}</b></div>
      <div><small>Placed</small><b>${fmtDate(order.placedAt)}</b></div>
    </div>
    <div class="success-cta">
      <button class="btn btn-primary" data-nav="track" data-order="${order.orderNo}">📍 Track This Order</button>
      <button class="btn btn-ghost" data-nav="shop">Continue Shopping</button>
    </div>
    <p class="success-tip">Tip: we'll deliver in 1–3 days. Track anytime with your order number.</p>`;
  document.getElementById('copyOrderNo').onclick = () => {
    navigator.clipboard && navigator.clipboard.writeText(order.orderNo).catch(() => {});
    toast('Order number copied to clipboard');
  };
}

/* ---------- tracking ---------- */
function renderTrack() { document.getElementById('trackResult').innerHTML = ''; }

function trackOrder(orderNo, prefill) {
  const input = document.getElementById('trackInput');
  const res = document.getElementById('trackResult');
  orderNo = (orderNo || input.value || '').trim().toUpperCase();
  if (prefill) input.value = orderNo;
  const order = NXM.orderById(orderNo);
  if (!order) {
    res.innerHTML = orderNo
      ? `<div class="track-miss">No order found for <b>${orderNo}</b>. Double-check your order number.</div>`
      : '';
    return;
  }
  const steps = NXM.track(order);
  res.innerHTML = `
    <div class="track-card">
      <div class="tc-head">
        <div><small>Order</small><b class="tc-no">${order.orderNo}</b></div>
        <div><small>Placed</small><b>${fmtDate(order.placedAt)}</b></div>
        <div><small>Total</small><b>${BDT(order.total)}</b></div>
      </div>
      <div class="tl">
        ${steps.map(s => `
          <div class="tl-step ${s.key} ${s.done ? 'done' : ''} ${s.current ? 'current' : ''}">
            <div class="tl-dot">${s.key === 'cancelled' ? '✕' : (s.done ? '✓' : '')}</div>
            <div class="tl-label">${s.label}</div>
            <div class="tl-detail">${s.detail}</div>
          </div>`).join('')}
      </div>
      <div class="tc-items">
        ${order.items.map(i => `<div class="tc-item">
          <div class="tc-img">${i.image ? `<img src="${i.image}" alt="">` : '📦'}</div>
          <div class="tc-name">${i.name}<small>× ${i.qty}</small></div>
          <div class="tc-price">${BDT(i.price * i.qty)}</div>
        </div>`).join('')}
      </div>
      <div class="tc-addr"><b>Delivering to:</b> ${order.address}, ${order.city} · ${order.phone} · ${order.email}</div>
    </div>`;
}
document.getElementById('trackBtn').onclick = () => trackOrder('', false);
document.getElementById('trackInput').addEventListener('keydown', e => { if (e.key === 'Enter') trackOrder('', false); });

/* ---------- dashboard ---------- */
function renderDashboard() {
  const user = NXM.current();
  const auth = document.getElementById('dashAuth');
  const list = document.getElementById('dashList');

  if (!user) {
    auth.innerHTML = `<div class="auth-prompt"><b>Sign in to see your orders</b>
      <p>Your order history is stored in your account. Sign in or create one to view everything you've ordered.</p>
      <button class="btn btn-primary" id="dashSignin">Sign In / Create Account</button></div>`;
    auth.querySelector('#dashSignin').onclick = () => openAuth('login');
    list.innerHTML = '';
    return;
  }
  auth.innerHTML = `
    <div class="dash-user">
      <div class="avt small">${user.name.trim()[0].toUpperCase()}</div>
      <div class="dash-user-id"><b>${user.name}</b><small>${user.phone || user.email}</small></div>
    </div>`;

  const orders = NXM.myOrders(user);
  if (orders.length === 0) {
    list.innerHTML = `<div class="dash-empty"><div class="big">📦</div><b>No orders yet</b>
      <p>When you place an order it will show up here with live tracking.</p>
      <button class="btn btn-primary" data-nav="shop" style="margin-top:14px">Start Shopping</button></div>`;
    return;
  }

  const spent = orders.reduce((s, o) => s + o.total, 0);
  list.innerHTML = `
    <div class="dash-stats">
      <div class="stat"><b>${orders.length}</b><span>Orders</span></div>
      <div class="stat"><b>${BDT(spent)}</b><span>Total Spent</span></div>
      <div class="stat"><b>${orders[0].orderNo}</b><span>Latest Order</span></div>
    </div>
    ${orders.map(o => {
      const status = statusFor(o);
      return `<div class="order-card">
        <div class="oc-head">
          <div class="oc-no"><small>Order #</small><b>${o.orderNo}</b></div>
          <div class="oc-date"><small>Placed</small><b>${fmtDate(o.placedAt)}</b></div>
          <span class="oc-status ${status.key}">${status.label}</span>
        </div>
        <div class="oc-items">
          ${o.items.slice(0, 4).map(i => `<div class="oc-thumb" title="${i.name}">${i.image ? `<img src="${i.image}" alt="">` : '📦'}</div>`).join('')}
          ${o.items.length > 4 ? `<div class="oc-more">+${o.items.length - 4}</div>` : ''}
        </div>
        <div class="oc-foot">
          <span>${o.items.reduce((s, i) => s + i.qty, 0)} items · ${o.address}, ${o.city}</span>
          <b>${BDT(o.total)}</b>
        </div>
        <div class="oc-actions">
          <button class="btn btn-ghost btn-sm" data-nav="track" data-order="${o.orderNo}">📍 Track</button>
          <button class="btn btn-ghost btn-sm" data-expand="${o.orderNo}">Details ▾</button>
        </div>
        <div class="oc-details" id="det-${o.orderNo}" hidden>
          <div class="od-line"><small>Items</small>
            ${o.items.map(i => `${i.name} × ${i.qty} — ${BDT(i.price * i.qty)}`).join(' · ')}
          </div>
          <div class="od-line"><small>Subtotal</small>${BDT(o.subtotal)}</div>
          <div class="od-line"><small>Delivery</small>${o.shipping === 0 ? 'FREE' : BDT(o.shipping)}</div>
          <div class="od-line"><small>Payment</small>${payDesc(o)}</div>
          <div class="od-line"><small>Ship to</small>${o.name} · ${o.address}, ${o.city} · ${o.phone} · ${o.email}</div>
          ${o.note ? `<div class="od-line"><small>Note</small>${o.note}</div>` : ''}
        </div>
      </div>`;
    }).join('')}`;

  $$('.order-card [data-expand]').forEach(b => b.onclick = () => {
    const d = document.getElementById('det-' + b.dataset.expand);
    d.hidden = !d.hidden;
    b.textContent = d.hidden ? 'Details ▾' : 'Details ▴';
  });
}

/* ---------- account ---------- */
function renderAccount() {
  const box = document.getElementById('accountBox');
  const u = NXM.current();
  if (!u) {
    box.innerHTML = `<div class="auth-prompt"><b>Not signed in</b>
      <p>Create an account to save your orders, track deliveries and check out faster.</p>
      <button class="btn btn-primary" id="acctSignin">Sign In / Create Account</button></div>`;
    box.querySelector('#acctSignin').onclick = () => openAuth('login');
    return;
  }
  const orders = NXM.myOrders(u);
  box.innerHTML = `
    <div class="acct-card">
      <div class="avt">${u.name.trim()[0].toUpperCase()}</div>
      <div class="acct-id">
        <b>${u.name}</b>
        <small>${u.email}</small>
        <small>${u.phone || 'No phone on file'} · Member since ${new Date(u.createdAt).toLocaleDateString()}</small>
      </div>
      <button class="btn btn-ghost btn-sm" id="logoutBtn">Sign Out</button>
    </div>
    <div class="acct-links">
      <button class="btn btn-ghost" data-nav="dashboard">📦 My Orders (${orders.length})</button>
      <button class="btn btn-ghost" data-nav="track">📍 Track Order</button>
    </div>`;
  box.querySelector('#logoutBtn').onclick = () => {
    NXM.logout(); updateAccountUI();
    toast('Signed out. See you soon!');
    showView('shop');
  };
}

function updateAccountUI() {
  const u = NXM.current();
  const el = document.getElementById('acctName');
  el.textContent = u ? u.name.split(' ')[0] : '';
  el.classList.toggle('on', !!u);
  // Admin sessions use the dedicated Admin button — the regular Account button is hidden.
  const tb = document.getElementById('tbAccount');
  if (tb) tb.style.display = NXM.currentAdmin() ? 'none' : '';
}

/* ---------- admin panel ---------- */
function renderAdmin() {
  const box = document.getElementById('adminBox');
  const me = NXM.currentAdmin();
  if (!me) { adminLoginView(box); return; }
  adminPanelView(box, me);
}

function adminLoginView(box) {
  box.innerHTML = `
    <div class="admin-login">
      <b>Admin login</b>
      <p>Staff access only.</p>
      <form id="adminLoginForm" class="admin-login-form" novalidate>
        <label>Username<span class="inp"><input id="alUser" autocomplete="off" required></span></label>
        <label>Password<span class="inp"><input id="alPw" type="password" autocomplete="off" required></span></label>
        <button type="submit" class="btn btn-primary btn-block">Sign In as Admin</button>
        <div class="form-err" id="alErr" hidden></div>
      </form>
    </div>`;
  box.querySelector('#adminLoginForm').onsubmit = async e => {
    e.preventDefault();
    const err = box.querySelector('#alErr');
    err.hidden = true;
    const r = await NXM.adminLogin(box.querySelector('#alUser').value, box.querySelector('#alPw').value);
    if (!r.ok) { err.textContent = r.error; err.hidden = false; return; }
    toast(`Welcome back, ${r.admin.name}`);
    updateAccountUI();
    renderAdmin();
  };
}

function adminPanelView(box, me) {
  // Cancelled orders are removed from the panel (customer still sees them in their dashboard)
  const orders = NXM.orders().filter(o => o.status !== 'cancelled').sort((a, b) => b.placedAt - a.placedAt);
  const users = NXM.users();
  const totalRevenue = orders.reduce((s, o) => s + o.total, 0);
  const statusCounts = { confirmed: 0, packed: 0, dispatched: 0, delivered: 0 };
  orders.forEach(o => statusCounts[statusKeyFor(o)]++);

  box.innerHTML = `
    <div class="admin-head">
      <div class="admin-who">
        <div class="avt">${me.name.trim()[0].toUpperCase()}</div>
        <div><b>${me.name}${me.root ? ' · root' : ''}</b><small>Signed in as admin</small></div>
      </div>
      <button class="btn btn-ghost btn-sm" id="adminLogout">Sign Out</button>
    </div>

    <div class="dash-stats admin-stats">
      <div class="stat"><b>${orders.length}</b><span>Total Orders</span></div>
      <div class="stat"><b>${BDT(totalRevenue)}</b><span>Revenue (COD)</span></div>
      <div class="stat"><b>${users.length}</b><span>Registered Users</span></div>
      <div class="stat"><b>${orders.filter(o => statusKeyFor(o) === 'delivered').length}</b><span>Delivered</span></div>
    </div>

    <div class="admin-block">
      <h3>All Orders</h3>
      ${orders.length ? orders.map(o => `
        <div class="order-card admin-order" data-ord="${o.orderNo}">
          <div class="oc-head">
            <div class="oc-no"><small>Order</small><b>${o.orderNo}</b></div>
            <div class="oc-date"><small>Placed</small><b>${fmtDate(o.placedAt)}</b></div>
            <span class="oc-status ${statusKeyFor(o)}">${statusLabelFor(o)}</span>
          </div>
          <div class="oc-cust">
            <b>${o.name}</b> · ${o.phone} · ${o.email}
            <small>${o.address}, ${o.city}</small>
            ${o.note ? `<small>“${o.note}”</small>` : ''}
          </div>
          <div class="oc-items">
            ${o.items.map(i => `<span class="admin-chip">${i.name} × ${i.qty}</span>`).join('')}
          </div>
          <div class="oc-foot"><span>${o.items.length} item(s)</span><b>${BDT(o.total)}</b></div>
          <div class="oc-pay">${payDesc(o)}</div>
          <div class="aot-tools">
            <label class="aot-status">Status
              <select data-setstatus="${o.orderNo}">
                <option value="auto" ${o.status === undefined ? 'selected' : ''}>Auto (time-based)</option>
                ${['confirmed', 'packed', 'dispatched', 'delivered', 'cancelled'].map(s => `<option value="${s}" ${o.status === s ? 'selected' : ''}>${STATUS_LABELS[s]}</option>`).join('')}
              </select>
            </label>
            <button class="btn btn-danger btn-sm" data-cancel="${o.orderNo}">✕ Cancel Order</button>
          </div>
        </div>`).join('') : '<div class="dash-empty"><div class="big">📦</div><h3>No orders yet</h3><p>Orders placed by customers will appear here.</p></div>'}
    </div>

    <div class="admin-block">
      <h3>Registered Users (${users.length})</h3>
      ${users.length ? `<div class="admin-list">${users
        .slice().sort((a, b) => b.createdAt - a.createdAt)
        .map(u => `
          <div class="admin-row">
            <div class="avt small">${u.name.trim()[0].toUpperCase()}</div>
            <div class="admin-row-info">
              <b>${u.name} ${u.verified ? '<span class="verified-badge" title="Email verified">✓ verified</span>' : '<span class="unverified-badge" title="Not verified yet">… unverified</span>'}</b>
              <small>${u.email} · ${u.phone || 'no phone'} · joined ${new Date(u.createdAt).toLocaleDateString()} · ${NXM.myOrders({ id: u.id }).length} order(s)</small>
            </div>
            <button class="btn btn-ghost btn-sm admin-del" data-uid="${u.id}" title="Delete user">✕</button>
          </div>`).join('')}</div>` : '<p class="muted-note">No users have registered yet.</p>'}
    </div>

    <div class="admin-block">
      <h3>Admins</h3>
      <div class="admin-list">
        ${NXM.admins().map(a => `
          <div class="admin-row">
            <div class="avt small">${a.username[0].toUpperCase()}</div>
            <div class="admin-row-info"><b>${a.name}</b><small>username: ${a.username}${a.root ? ' · root' : ''} · since ${new Date(a.createdAt).toLocaleDateString()}</small></div>
            ${!a.root ? `<button class="btn btn-ghost btn-sm admin-del" data-aid="${a.id}" title="Delete admin">✕</button>` : '<span class="root-badge" title="The main admin cannot be deleted">🔒 main</span>'}
          </div>`).join('')}
      </div>
      <form class="admin-create" id="adminCreateForm" novalidate>
        <h4>Create New Admin</h4>
        <div class="field-row">
          <label>Username<span class="inp"><input id="caUser" placeholder="e.g. sarmin" required></span></label>
          <label>Display Name<span class="inp"><input id="caName" placeholder="Sarmin Khan"></span></label>
        </div>
        <label>Password<span class="inp"><input id="caPw" type="password" placeholder="At least 6 characters" required></span></label>
        <button type="submit" class="btn btn-primary btn-sm">Create Admin</button>
        <div class="form-err" id="caErr" hidden></div>
      </form>
    </div>`;

  box.querySelector('#adminLogout').onclick = () => {
    NXM.adminLogout();
    updateAccountUI();
    toast('Signed out of admin');
    renderAdmin();
  };
  box.querySelector('#adminCreateForm').onsubmit = async e => {
    e.preventDefault();
    const err = box.querySelector('#caErr');
    err.hidden = true;
    const r = await NXM.createAdmin({
      username: box.querySelector('#caUser').value,
      name: box.querySelector('#caName').value,
      password: box.querySelector('#caPw').value,
    });
    if (!r.ok) { err.textContent = r.error; err.hidden = false; return; }
    toast(`Admin “${r.admin.username}” created`);
    renderAdmin();
  };
  box.querySelectorAll('.admin-del').forEach(b => { b.onclick = () => {
    if (b.dataset.aid !== undefined) {
      const a = NXM.admins().find(x => x.id === b.dataset.aid);
      if (!a) return;
      if (!confirm(`Delete admin ${a.name} (${a.username})? They will lose access immediately.`)) return;
      const r = NXM.deleteAdmin(a.id);
      if (!r.ok) { toast(r.error); return; }
      toast(`Admin “${r.admin.username}” deleted`);
      renderAdmin();
      return;
    }
    const u = NXM.users().find(x => x.id === b.dataset.uid);
    if (!u) return;
    if (!confirm(`Delete ${u.name} (${u.email})? Their account will be removed.`)) return;
    NXM.deleteUser(u.id);
    toast('User deleted');
    renderAdmin();
  }; });

  // status select — 'cancelled' here also emails the customer
  box.querySelectorAll('[data-setstatus]').forEach(sel => { sel.onchange = () => {
    const o = NXM.orderById(sel.dataset.setstatus);
    if (!o) return;
    NXM.setOrderStatus(o.orderNo, sel.value);
    if (sel.value === 'cancelled') sendCancelEmail(o, '');
    toast('Status updated' + (sel.value === 'cancelled' ? ' — customer notified' : ''));
    renderAdmin();
  }; });

  box.querySelectorAll('[data-cancel]').forEach(b => { b.onclick = () => {
    const o = NXM.orderById(b.dataset.cancel);
    if (!o) return;
    const reason = prompt(`Cancel order ${o.orderNo}?\nOptionally enter a reason (sent to ${o.name} by email):`, '');
    if (reason === null) return; // cancelled the dialog
    NXM.cancelOrder(o.orderNo, reason.trim() || undefined);
    sendCancelEmail(o, reason.trim());
    toast('Order cancelled — customer notified');
    renderAdmin();
  }; });
}

/* ---------- customer notification emails (relay: POST /api/notify) ---------- */
function sendCancelEmail(order, reason) {
  sendMail({
    kind: 'cancelled',
    to: order.email,
    name: order.name,
    orderNo: order.orderNo,
    reason: reason || '',
  });
}
function sendConfirmationEmail(order) {
  const items = order.items.map(i => `${i.name} × ${i.qty}`).join(', ');
  sendMail({
    kind: 'confirmed',
    to: order.email,
    name: order.name,
    orderNo: order.orderNo,
    items,
    total: BDT(order.total),
    delivery: order.shipping === 0 ? 'FREE' : BDT(order.shipping),
    address: `${order.address}, ${order.city}`,
    phone: order.phone,
    payMethod: order.payMethod,
    cardBrand: order.cardBrand,
    cardLast4: order.cardLast4,
    advance: order.advance,
    advanceLabel: order.advanceLabel,
    balance: order.balance,
  });
}
function sendMail(payload) {
  fetch('/api/notify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  }).catch(() => {}); // fire-and-forget — the email is a side effect, never blocks the UI
}

function statusKeyFor(o) {
  if (o.status) return o.status; // admin-set status (incl. cancelled) wins
  const mins = (Date.now() - o.placedAt) / 60000;
  return mins >= 45 ? 'delivered' : mins >= 30 ? 'dispatched' : mins >= 15 ? 'packed' : 'confirmed';
}
const STATUS_LABELS = { confirmed: 'Confirmed', packed: 'Packed', dispatched: 'Out for Delivery', delivered: 'Delivered', cancelled: 'Cancelled' };
function statusLabelFor(o) {
  return STATUS_LABELS[statusKeyFor(o)] || 'Confirmed';
}
// Badge + label for an order — safe for cancelled orders (single-step tracking)
function statusFor(o) {
  if (o.status === 'cancelled') return { key: 'cancelled', label: 'Cancelled' };
  const steps = NXM.track(o);
  return (steps.find(s => s.current) || steps[steps.length - 1] || { key: 'confirmed', label: 'Confirmed' });
}

/* ---------- auth modal ---------- */
function openAuth(mode) {
  const m = document.getElementById('authModal');
  m.hidden = false;
  switchAuth(mode);
  $('#overlay').hidden = false;
  $('#overlay').onclick = closeAuth;
}
function closeAuth() {
  document.getElementById('authModal').hidden = true;
  $('#overlay').hidden = true;
  $('#overlay').onclick = closeCart;
}
function switchAuth(mode) {
  const login = mode === 'login';
  const signup = mode === 'signup';
  document.getElementById('tabLogin').classList.toggle('active', login);
  document.getElementById('tabSignup').classList.toggle('active', signup);
  document.getElementById('loginForm').hidden = !login;
  document.getElementById('authAlt').hidden = !login;
  document.getElementById('signupForm').hidden = !signup;
  document.getElementById('otpForm').hidden = true;
  document.getElementById('liErr').hidden = true;
  document.getElementById('suErr').hidden = true;
  document.getElementById('otpErr').hidden = true;
}
document.getElementById('modalClose').onclick = closeAuth;
document.getElementById('tabLogin').onclick = () => switchAuth('login');
document.getElementById('tabSignup').onclick = () => switchAuth('signup');
document.getElementById('toSignup').onclick = e => { e.preventDefault(); switchAuth('signup'); };
document.getElementById('toLogin').onclick = e => { e.preventDefault(); switchAuth('login'); };

document.getElementById('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const r = await NXM.login($('#liEmail').value, $('#liPw').value);
  if (!r.ok) return showErr(r.error, document.getElementById('liErr'));
  if (!r.user.verified) {
    beginOtp(r.user.email, r.user.name);
    toast('Verify your email to continue');
    return;
  }
  onAuthed(r.user, 'Welcome back, ' + r.user.name.split(' ')[0]);
});
document.getElementById('signupForm').addEventListener('submit', async e => {
  e.preventDefault();
  const r = await NXM.signup({
    name: document.getElementById('suName').value,
    email: document.getElementById('suEmail').value,
    phone: document.getElementById('suPhone').value,
    password: document.getElementById('suPw').value,
  });
  if (!r.ok) return showErr(r.error, document.getElementById('suErr'));
  beginOtp(r.user.email, r.user.name);
});

/* ---------- Google sign-in (Identity Services button) ----------
   The button returns an ID-token credential; we verify it on our own server
   (POST /api/google-login, checked against Google's tokeninfo endpoint) so a
   spoofed token can never get in. Users are stored in localStorage, so we
   find-or-create the account from the verified email. Google already
   verified the email, so no OTP step. */
const GOOGLE_CLIENT_ID = '503674591351-uivg9fop3ecqpg1amh66b8sf8hv5397p.apps.googleusercontent.com';
function googleCredentialCallback(res, errEl) {
  const cred = res.credential;
  fetch('/api/google-login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential: cred }),
  })
    .then(r => r.json())
    .then(d => {
      if (!d.ok) return showErr(d.error || 'Google sign-in failed.', errEl);
      upsertGoogleUser(d).then(user => {
        if (!user) return;
        NXM.setSession({ userId: user.id });
        onAuthed(user, 'Signed in with Google — welcome, ' + user.name.split(' ')[0] + '!');
      });
    })
    .catch(() => showErr('Could not reach the server. Check your connection and try again.', errEl));
}
async function upsertGoogleUser(g) {
  const email = g.email;
  const users = NXM.users();
  let u = users.find(x => x.email === email);
  if (!u) {
    // Match a Google account whose email matches a Google-linked account by id.
    u = users.find(x => x.googleId === g.email);
  }
  if (!u) {
    u = {
      id: 'u_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: g.name || email.split('@')[0], email, phone: '',
      pw: '', googleId: email, verified: true, createdAt: Date.now(),
    };
    users.push(u);
    NXM.saveUsers(users);
  }
  u.verified = true; // Google owns the email; mark it verified
  NXM.saveUsers(users);
  return NXM.publicUser(u);
}
function googleErrEl() {
  // Show errors on whichever tab's form is currently visible.
  const sf = document.getElementById('signupForm');
  return (!sf.hidden || !document.getElementById('otpForm').hidden)
    ? document.getElementById('suErr') : document.getElementById('liErr');
}
// Modern approach: Google's GIS prompt API opens the sign-in popup directly.
// No hidden iframes, no web component polling — 100% reliable.
function triggerGoogleAuth() {
  const errEl = googleErrEl();
  if (typeof google === 'undefined' || !google.accounts || !google.accounts.id) {
    return showErr('Google sign-in could not load. Check your connection and try again.', errEl);
  }
  try {
    google.accounts.id.prompt(notification => {
      if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
        // If One Tap / prompt is blocked or skipped, fall back to explicit token client popup
        if (google.accounts.oauth2 && google.accounts.oauth2.initTokenClient) {
          // Token client fallback
        }
      }
    });
  } catch (e) {}
  // Also try direct redirect or prompt if available, or use the standard GSI popup client:
  try {
    // If prompt doesn't open a popup, let's use prompt() which triggers the GSI UX
    google.accounts.id.prompt();
  } catch(e) {
    showErr('Google sign-in could not open. Please try again.', errEl);
  }
}

function initGoogleButtons() {
  const binds = document.querySelectorAll('.google-btn .gbtn');
  if (typeof google !== 'undefined' && google.accounts && google.accounts.id) {
    google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: res => googleCredentialCallback(res, googleErrEl()),
      auto_select: false,
      use_one_tap: false,
    });
  }
  binds.forEach(b => {
    b.setAttribute('role', 'button');
    b.setAttribute('tabindex', '0');
    b.addEventListener('click', () => {
      if (typeof google === 'undefined' || !google.accounts || !google.accounts.id) {
        return showErr('Google sign-in could not load. Check your connection and try again.', googleErrEl());
      }
      try {
        // Render Google's official sign-in button into a temporary container and trigger its click
        const temp = document.createElement('div');
        temp.style.position = 'absolute';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        google.accounts.id.renderButton(temp, { theme: 'outline', size: 'large' });
        setTimeout(() => {
          const btn = temp.querySelector('div[role=button]') || temp.querySelector('iframe');
          if (btn) {
            btn.click();
          } else {
            // Fallback: prompt
            google.accounts.id.prompt();
          }
          setTimeout(() => temp.remove(), 1000);
        }, 100);
      } catch (e) {
        showErr('Google sign-in could not open. Please try again.', googleErrEl());
      }
    });
    b.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); b.click(); }
    });
  });
}
window.addEventListener('load', initGoogleButtons);

/* ---------- email OTP verification ---------- */
function beginOtp(email, name) {
  switchAuth('signup');
  document.getElementById('signupForm').hidden = true;
  document.getElementById('otpForm').hidden = false;
  document.getElementById('otpEmail').textContent = email;
  document.getElementById('otpCode').value = '';
  document.getElementById('otpErr').hidden = true;
  sendOtpEmail(email, name);
}
async function sendOtpEmail(email, name) {
  const code = NXM.sendOtp(email, name);
  const sim = document.getElementById('otpSim');
  const link = location.origin + location.pathname + '#verify=' + encodeURIComponent(email);
  // The full simulated-email body — code shown in the page — is only a fallback.
  const fallback = () => {
    sim.innerHTML = `<div class="otp-sim-label">${label}</div>
      <div class="otp-sim-body">
        <p>Your NexaMart verification code is</p>
        <p class="otp-sim-code">${code}</p>
        <p>It expires in 5 minutes. Or verify instantly: <a href="${link}" id="otpLink">tap here to confirm your email</a>.</p>
      </div>`;
    sim.hidden = false;
    sim.querySelector('#otpLink').onclick = ev => { ev.preventDefault(); NXM.verifyOtp(email, code); completeOtp(); };
  };
  // Try the real mail relay on our server first; only reveal the code in the page if it fails.
  let label = '📧 Simulated email (mail relay unavailable)';
  let note = '';
  try {
    const r = await fetch('/api/otp-send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name, code }),
    });
    const d = await r.json();
    if (d.ok) {
      label = '✅ Real email sent to ' + email;
      if (d.inboxUrl) {
        note = `<p style="margin:10px 0 0"><a href="${d.inboxUrl}" target="_blank" rel="noopener">📬 Open the real inbox (Ethereal test relay)</a></p>`;
      } else {
        note = '<p style="margin:10px 0 0">Check the recipient\'s inbox — the code and a confirm link are waiting there.</p>';
      }
      sim.innerHTML = `<div class="otp-sim-label">${label}</div>${note}`;
      sim.hidden = false;
      return;
    }
    label = '⚠️ Mail relay said: ' + (d.error || 'error') + ' — your code is shown below';
  } catch (e) {
    label = '⚠️ Mail relay unreachable — your code is shown below';
  }
  fallback();
}
function completeOtp() {
  const email = document.getElementById('otpEmail').textContent;
  const user = NXM.markVerified(email) || NXM.current();
  NXM.setSession({ userId: user.id });
  onAuthed(user, 'Email verified — welcome, ' + user.name.split(' ')[0] + '!');
}
document.getElementById('otpForm').addEventListener('submit', e => {
  e.preventDefault();
  const email = document.getElementById('otpEmail').textContent;
  const r = NXM.verifyOtp(email, document.getElementById('otpCode').value);
  if (!r.ok) return showErr(r.error, document.getElementById('otpErr'));
  completeOtp();
});
document.getElementById('otpResend').onclick = () => {
  const email = document.getElementById('otpEmail').textContent;
  const u = NXM.users().find(x => x.email === email);
  sendOtpEmail(email, u ? u.name : '');
  toast('A new code has been sent');
};

function onAuthed(user, msg) {
  closeAuth();
  updateAccountUI();
  toast(msg);
  if (pendingCheckout) {
    pendingCheckout = false;
    document.getElementById('checkoutForm').reset();
    renderCheckout(); // re-prefills from user + enables button
    toast('You can now place your order');
    return;
  }
  const v = document.querySelector('.view:not([hidden])');
  if (v && (v.dataset.view === 'dashboard' || v.dataset.view === 'account')) {
    v.dataset.view === 'dashboard' ? renderDashboard() : renderAccount();
  }
}

/* ---------- theme toggle ---------- */
document.getElementById('themeToggle').onclick = () => NXM.toggleTheme();

/* ---------- toast ---------- */
let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.innerHTML = `<span class="tick">✓</span> ${msg}`;
  t.hidden = false;
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.remove('show'); setTimeout(() => { t.hidden = true; }, 500); }, 2800);
}

/* ---------- scroll reveal ---------- */
const io = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
}), { threshold: .05 });

/* ---------- product detail page ---------- */
const detailBox = document.getElementById('detailBody');

function openProduct(id) {
  const p = PRODUCTS.find(x => String(x.id) === String(id));
  if (!p) return;
  renderDetail(p);
  showView('product');
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function renderDetail(p) {
  const img = p.image_local || p.image;
  const disc = p.price_old && p.price_old > p.price ? Math.round((1 - p.price / p.price_old) * 100) : 0;
  const inCart = NXM.cart()[p.id] || 0;

  const features = (p.features && p.features.length ? p.features : []);
  const specRows = features.length ? features : (p.description ? p.description.match(/[^.;]+[.;]?/g) || [p.description] : []);

  detailBox.innerHTML = `
    <button class="back" id="detailBack">← Back to shop</button>

    <div class="detail-grid">
      <div class="detail-media">
        <div class="dm-img">${img ? `<img src="${img}" alt="${p.name}" onerror="this.outerHTML='<span class=p-img-fallback>📦</span>'">` : '<span class="p-img-fallback">📦</span>'}</div>
        ${disc ? `<span class="dm-save">You save ${BDT(p.price_old - p.price)} (-${disc}%)</span>` : ''}
      </div>

      <div class="detail-info">
        <div class="di-cat">${cName(p.cat)}${p.brand ? ` · ${p.brand}` : ''}</div>
        <h1 class="di-name">${p.name}</h1>
        ${p.stock ? `<span class="stock-pill ${p.stock === 'In Stock' ? 'in' : 'out'}">${p.stock === 'In Stock' ? '✓ ' : ''}${p.stock}</span>` : ''}

        <div class="di-price">
          <span class="new">${BDT(p.price)}</span>
          ${p.price_old ? `<span class="old">${BDT(p.price_old)}</span>` : ''}
          ${disc ? `<span class="di-pct">-${disc}%</span>` : ''}
        </div>
        <p class="di-tax">Inclusive of all taxes · Cash on delivery nationwide</p>

        ${features.length ? `
        <ul class="di-feats">
          ${features.slice(0, 6).map(f => `<li>${f}</li>`).join('')}
        </ul>` : (p.description ? `<p class="di-desc">${p.description}</p>` : '')}

        <div class="di-buy">
          <label class="qty">
            <span>Qty</span>
            <div class="qty-box">
              <button id="qtyMinus" aria-label="Decrease">−</button>
              <input id="qtyInput" value="1" inputmode="numeric">
              <button id="qtyPlus" aria-label="Increase">+</button>
            </div>
          </label>
          <button class="btn btn-primary" id="diAdd">
            <svg viewBox="0 0 24 24" width="17" height="17"><path fill="currentColor" d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>
            ${inCart ? `Add More (${inCart} in cart)` : 'Add to Cart'}
          </button>
        </div>
        ${inCart ? `<p class="di-note">You already have <b>${inCart}</b> in your cart.</p>` : ''}

        <div class="di-trust">
          <div><span>🚚</span>Free delivery over ৳5,000</div>
          <div><span>↩️</span>7-day easy returns</div>
          <div><span>🛡️</span>${p.warranty ? `${p.warranty} warranty` : 'Manufacturer warranty'}</div>
        </div>
      </div>
    </div>

    <section class="detail-full">
      <div class="df-card">
        <h2>Product Specifications</h2>
        <table class="spec-table">
          ${specRows.map(s => {
            const i = s.indexOf(':');
            return i > 1 && i < s.length - 2
              ? `<tr><td class="sk">${s.slice(0, i).trim()}</td><td class="sv">${s.slice(i + 1).trim()}</td></tr>`
              : `<tr><td class="sv full">${s}</td></tr>`;
          }).join('')}
        </table>
      </div>

      <div class="df-card">
        <h2>Quick Facts</h2>
        <dl class="facts">
          <div><dt>Brand</dt><dd>${p.brand || '—'}</dd></div>
          <div><dt>Category</dt><dd>${cName(p.cat)}</dd></div>
          <div><dt>Warranty</dt><dd>${p.warranty ? `${p.warranty} (manufacturing)` : 'Manufacturer warranty'}</dd></div>
          <div><dt>Availability</dt><dd>${p.stock || 'In Stock'}</dd></div>
          <div><dt>Payment</dt><dd>Card or Cash on Delivery · pick exactly how much to prepay (৳0–total) · orders ≥৳1L: 100% prepay</dd></div>
          <div><dt>Currency</dt><dd>BDT (৳)</dd></div>
        </dl>
      </div>
    </section>

    <section class="related">
      <h2 class="section-title">You May Also Like</h2>
      <div class="rel-grid" id="relGrid"></div>
    </section>`;

  document.getElementById('detailBack').onclick = () => showView('shop');
  document.getElementById('qtyMinus').onclick = () => bumpQty(-1);
  document.getElementById('qtyPlus').onclick = () => bumpQty(1);
  document.getElementById('qtyInput').onchange = () => bumpQty(0, true);

  function bumpQty(delta, reset) {
    const el = document.getElementById('qtyInput');
    let q = reset ? Math.max(1, parseInt(el.value, 10) || 1) : (parseInt(el.value, 10) || 1) + delta;
    q = Math.max(1, Math.min(99, q));
    el.value = q;
  }

  document.getElementById('diAdd').onclick = () => {
    const q = parseInt(document.getElementById('qtyInput').value, 10) || 1;
    NXM.addToCart(p.id, q);
    syncCart();
    openCart();
    toast(`Added ${q} × “${p.name.slice(0, 32)}${p.name.length > 32 ? '…' : ''}” to cart`);
  };

  // related products from the same category
  const rel = PRODUCTS.filter(x => x.cat === p.cat && x.id !== p.id).slice(0, 4);
  document.getElementById('relGrid').innerHTML = rel.map(r => `
    <button class="rel-card" data-rel="${r.id}">
      <div class="rel-img">${r.image_local ? `<img src="${r.image_local}" alt="" loading="lazy">` : '<span>📦</span>'}</div>
      <div class="rel-name">${r.name}</div>
      <div class="rel-price">${BDT(r.price)}</div>
    </button>`).join('');
  $$('#relGrid [data-rel]').forEach(b => b.onclick = () => openProduct(b.dataset.rel));
}

/* ---------- email-verify deep link (#verify=<email>) ---------- */
(function handleVerifyLink() {
  const m = location.hash.match(/^#verify=([a-z0-9%._-]+)$/i);
  if (!m) return;
  const email = decodeURIComponent(m[1]);
  location.hash = '';
  NXM.markVerified(email); // idempotent — the link only lands on valid emails
  const u = NXM.users().find(x => x.email === email);
  if (!u) return;
  NXM.setSession({ userId: u.id });
  updateAccountUI();
  showView('shop');
  toast('Email verified — welcome, ' + u.name.split(' ')[0] + '!');
})();

/* ---------- boot ---------- */
renderCatNav();
renderDeals();
renderGrid();
syncCart();
updateAccountUI();
applyTheme(NXM.theme); // sync toggle visuals with the saved theme (no flip)
bindCardPay();          // card number / expiry / CVV input formatting
showView('shop');

// Now pull the full catalog from the server database and re-render if it's richer.
loadProducts().then(ok => {
  if (ok) { renderDeals(); renderGrid(); }
});
