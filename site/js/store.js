/* ===== NexaMart shared store (theme, auth, cart, orders) =====
   All persistence is localStorage. Demo-grade, not real security. */
'use strict';

const NXM = {
  /* ---------- theme ---------- */
  get theme() { return localStorage.getItem('nxm_theme') || 'dark'; },
  setTheme(t) {
    localStorage.setItem('nxm_theme', t);
    applyTheme(t);
  },
  toggleTheme() { this.setTheme(this.theme === 'dark' ? 'light' : 'dark'); },

  /* ---------- users / auth ---------- */
  users() { return JSON.parse(localStorage.getItem('nxm_users') || '[]'); },
  saveUsers(u) { localStorage.setItem('nxm_users', JSON.stringify(u)); },
  session() { return JSON.parse(localStorage.getItem('nxm_session') || 'null'); },
  setSession(s) { s ? localStorage.setItem('nxm_session', JSON.stringify(s)) : localStorage.removeItem('nxm_session'); },
  logout() { this.setSession(null); },
  async hashPw(pw) {
    // SHA-256 when available (secure context), else simple fallback hash
    try {
      if (crypto && crypto.subtle) {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('nxm:' + pw));
        return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (e) { /* fall through */ }
    let h = 5381;
    for (const ch of 'nxm:' + pw) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0;
    return 'x' + h.toString(16);
  },
  async signup({ name, email, phone, password }) {
    email = email.trim().toLowerCase();
    const users = this.users();
    if (users.some(u => u.email === email)) return { ok: false, error: 'An account with this email already exists.' };
    if (!name.trim()) return { ok: false, error: 'Please enter your name.' };
    if (!/^\S+@\S+\.\S+$/.test(email)) return { ok: false, error: 'Please enter a valid email address.' };
    if (password.length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };
    const user = {
      id: 'u_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: name.trim(), email, phone: (phone || '').trim(),
      pw: await this.hashPw(password),
      createdAt: Date.now(),
    };
    users.push(user);
    this.saveUsers(users);
    this.setSession({ userId: user.id });
    return { ok: true, user: this.publicUser(user) };
  },
  async login(email, password) {
    email = email.trim().toLowerCase();
    const user = this.users().find(u => u.email === email);
    if (!user) return { ok: false, error: 'No account found with this email.' };
    const pw = await this.hashPw(password);
    if (user.pw !== pw) return { ok: false, error: 'Incorrect password. Try again.' };
    this.setSession({ userId: user.id });
    return { ok: true, user: this.publicUser(user) };
  },
  current() {
    const s = this.session();
    if (!s) return null;
    const u = this.users().find(x => x.id === s.userId);
    return u ? this.publicUser(u) : null;
  },
  publicUser(u) {
    return { id: u.id, name: u.name, email: u.email, phone: u.phone, createdAt: u.createdAt, verified: !!u.verified };
  },
  markVerified(email) {
    const users = this.users();
    const u = users.find(x => x.email === String(email).trim().toLowerCase());
    if (u) { u.verified = true; this.saveUsers(users); return this.publicUser(u); }
    return null;
  },

  /* ---------- email OTP (simulated — no real mail server in this demo) ---------- */
  otps() { return JSON.parse(localStorage.getItem('nxm_otps') || '{}'); },
  _saveOtps(o) { localStorage.setItem('nxm_otps', JSON.stringify(o)); },
  sendOtp(email, name) {
    email = String(email || '').trim().toLowerCase();
    const o = this.otps();
    const code = String(Math.floor(100000 + Math.random() * 900000));
    o[email] = { code, name: name || '', expires: Date.now() + 5 * 60000 };
    this._saveOtps(o);
    return code; // returned so the UI can display the simulated email
  },
  verifyOtp(email, code) {
    email = String(email || '').trim().toLowerCase();
    const o = this.otps();
    const rec = o[email];
    if (!rec) return { ok: false, error: 'No code was sent to this email yet. Tap resend.' };
    if (Date.now() > rec.expires) { delete o[email]; this._saveOtps(o); return { ok: false, error: 'That code expired. Tap resend for a new one.' }; }
    if (String(code).trim() !== rec.code) return { ok: false, error: 'Incorrect code. Enter the 6 digits from your email.' };
    delete o[email]; this._saveOtps(o);
    const user = this.markVerified(email);
    return { ok: true, user };
  },

  deleteUser(id) {
    const users = this.users().filter(u => u.id !== id);
    this.saveUsers(users);
    const s = this.session();
    if (s && s.userId === id) this.setSession(null);
    return true;
  },


  /* ---------- cart ---------- */
  cart() { return JSON.parse(localStorage.getItem('nxm_cart') || '{}'); },
  setCart(c) { localStorage.setItem('nxm_cart', JSON.stringify(c)); },
  addToCart(id, qty = 1) {
    const c = this.cart();
    c[id] = (c[id] || 0) + qty;
    this.setCart(c);
  },
  setQty(id, qty) {
    const c = this.cart();
    if (qty <= 0) delete c[id]; else c[id] = qty;
    this.setCart(c);
  },
  cartItems(PRODUCTS) {
    const c = this.cart();
    return Object.entries(c).map(([id, qty]) => {
      const p = PRODUCTS.find(x => x.id === id);
      return p ? { p, qty } : null;
    }).filter(Boolean);
  },
  cartCount() { return Object.values(this.cart()).reduce((s, q) => s + q, 0); },
  cartTotal(PRODUCTS) { return this.cartItems(PRODUCTS).reduce((s, { p, qty }) => s + p.price * qty, 0); },

  /* ---------- orders ---------- */
  orders() { return JSON.parse(localStorage.getItem('nxm_orders') || '[]'); },
  myOrders(user) {
    return this.orders().filter(o => o.userId === user.id).sort((a, b) => b.placedAt - a.placedAt);
  },
  orderById(orderNo) { return this.orders().find(o => o.orderNo === orderNo) || null; },
  newOrderNo() {
    const existing = new Set(this.orders().map(o => o.orderNo));
    let no;
    do {
      const rand = Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]).join('');
      no = 'NXM-' + rand + Date.now().toString(36).slice(-3).toUpperCase();
    } while (existing.has(no));
    return no;
  },
  placeOrder({ user, email, phone, name, address, city, note, items, total, shipping,
               payMethod = 'cod', cardBrand = '', cardLast4 = '', advance = 0, advanceLabel = '', balance }) {
    const order = {
      orderNo: this.newOrderNo(),
      userId: user.id,
      name, email: email.trim(), phone, address, city, note: note || '',
      items: items.map(({ p, qty }) => ({ id: p.id, slug: p.slug, name: p.name, price: p.price, qty, image: p.image_local || '' })),
      subtotal: total, shipping, total: total + shipping,
      placedAt: Date.now(),
      payMethod, cardBrand, cardLast4,
      advance, advanceLabel,
      balance: balance === undefined ? total : balance, // remaining amount due on delivery
    };
    const all = this.orders();
    all.push(order);
    localStorage.setItem('nxm_orders', JSON.stringify(all));
    this.setCart({});
    return order;
  },
  // Admins can override the auto-progressing status for any order.
  // 'auto' (or omitted) restores time-based tracking.
  setOrderStatus(orderNo, status) {
    const orders = this.orders();
    const o = orders.find(x => x.orderNo === orderNo);
    if (!o) return null;
    o.status = status === 'auto' ? undefined : status;
    o.statusAt = status === 'auto' ? undefined : Date.now();
    localStorage.setItem('nxm_orders', JSON.stringify(orders));
    return o;
  },
  cancelOrder(orderNo, reason) {
    const o = this.setOrderStatus(orderNo, 'cancelled');
    if (o && reason) o.cancelReason = reason;
    return o;
  },

  /* ---------- admin (no public register — admins only created inside the panel) ---------- */
  admins() { return JSON.parse(localStorage.getItem('nxm_admins') || '[]'); },
  saveAdmins(a) { localStorage.setItem('nxm_admins', JSON.stringify(a)); },
  adminSession() { return JSON.parse(localStorage.getItem('nxm_admin_session') || 'null'); },
  setAdminSession(s) { s ? localStorage.setItem('nxm_admin_session', JSON.stringify(s)) : localStorage.removeItem('nxm_admin_session'); },
  adminLogout() { this.setAdminSession(null); },
  async ensureSeedAdmins() {
    // Root admin, created automatically on first run — never exposed on the public site.
    const a = this.admins();
    if (!a.some(x => x.username === 'rapoo')) {
      a.push({
        id: 'a_rapoo', name: 'rapoo', username: 'rapoo',
        pw: await this.hashPw('rapoo2029'), createdAt: Date.now(), root: true,
      });
      this.saveAdmins(a);
    }
  },
  publicAdmin(a) { return { id: a.id, name: a.name, username: a.username, createdAt: a.createdAt, root: !!a.root }; },
  async adminLogin(username, password) {
    await this.ensureSeedAdmins();
    username = String(username || '').trim();
    const admin = this.admins().find(a => a.username === username);
    if (!admin) return { ok: false, error: 'No admin found with that username.' };
    const pw = await this.hashPw(password);
    if (admin.pw !== pw) return { ok: false, error: 'Incorrect password. Try again.' };
    this.setAdminSession({ adminId: admin.id });
    return { ok: true, admin: this.publicAdmin(admin) };
  },
  currentAdmin() {
    const s = this.adminSession();
    if (!s) return null;
    const a = this.admins().find(x => x.id === s.adminId);
    return a ? this.publicAdmin(a) : null;
  },
  async createAdmin({ username, name, password }) {
    if (!this.currentAdmin()) return { ok: false, error: 'You must be signed in as an admin.' };
    username = String(username || '').trim().toLowerCase();
    if (username.length < 3) return { ok: false, error: 'Username must be at least 3 characters.' };
    if (String(password || '').length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };
    const admins = this.admins();
    if (admins.some(x => x.username === username)) return { ok: false, error: 'That username is already taken.' };
    const adm = {
      id: 'a_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: (name || username).trim(), username,
      pw: await this.hashPw(password), createdAt: Date.now(),
    };
    admins.push(adm);
    this.saveAdmins(admins);
    return { ok: true, admin: this.publicAdmin(adm) };
  },
  // Main (root) admin can remove other admins — never themselves.
  deleteAdmin(id) {
    const me = this.currentAdmin();
    if (!me) return { ok: false, error: 'Not signed in as admin.' };
    if (!me.root) return { ok: false, error: 'Only the main admin can delete admins.' };
    const target = this.admins().find(a => a.id === id);
    if (!target) return { ok: false, error: 'Admin not found.' };
    if (target.root || target.id === me.id) return { ok: false, error: 'The main admin account cannot be deleted.' };
    const admins = this.admins().filter(a => a.id !== id);
    this.saveAdmins(admins);
    const s = this.adminSession();
    if (s && s.adminId === id) this.setAdminSession(null);
    return { ok: true, admin: this.publicAdmin(target) };
  },

  /* ---------- tracking (simulated progress by elapsed time; admin-set status wins) ---------- */
  track(order) {
    if (order.status === 'cancelled') {
      const note = order.cancelReason ? 'Reason: ' + order.cancelReason : '';
      return [{ key: 'cancelled', label: 'Order Cancelled', detail: 'This order was cancelled by the store. ' + note + ' No payment was collected (Cash on Delivery).', done: true, current: false }];
    }
    const steps = [
      { key: 'confirmed', label: 'Order Confirmed', detail: 'We received your order and payment (COD).' },
      { key: 'packed', label: 'Packed at Warehouse', detail: 'Your items were quality-checked and packed.' },
      { key: 'dispatched', label: 'Out for Delivery', detail: 'Courier picked up the parcel. On the way to you.' },
      { key: 'delivered', label: 'Delivered', detail: 'Handed over at your address. Enjoy! 🎉' },
    ];
    let reached;
    if (order.status && order.status !== 'auto') {
      // Admin overrode the status — show the timeline up to that step.
      const idx = steps.findIndex(s => s.key === order.status);
      reached = idx >= 0 ? idx : 0;
    } else {
      const mins = (Date.now() - order.placedAt) / 60000;
      reached = mins >= 45 ? 3 : mins >= 30 ? 2 : mins >= 15 ? 1 : 0;
    }
    return steps.map((s, i) => ({ ...s, done: i <= reached, current: i === reached && reached < 3 }));
  },
};

function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  document.querySelectorAll('.theme-toggle .knob').forEach(k => k.classList.toggle('on', t === 'light'));
  document.querySelectorAll('.theme-toggle .icon-sun').forEach(i => i.classList.toggle('on', t === 'light'));
  document.querySelectorAll('.theme-toggle .icon-moon').forEach(i => i.classList.toggle('on', t === 'dark'));
}

/* Format helpers */
const BDT = n => '৳' + (n || 0).toLocaleString('en-US');
const fmtDate = ts => new Date(ts).toLocaleString('en-US', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

// Shipping rule: free over 5000, else 150
function shippingFor(subtotal) { return subtotal >= 5000 || subtotal === 0 ? 0 : 150; }

// Boot theme as early as possible (no flash)
applyTheme(NXM.theme);
NXM.ensureSeedAdmins(); // guarantee the root admin exists on first run
