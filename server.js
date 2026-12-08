// NexaMart server — static files + real email OTP relay. Run: node server.js → http://localhost:8899
const http = require('http');
const fs = require('fs');
const path = require('path');
let nodemailer = null;
try { nodemailer = require('nodemailer'); } catch (e) { /* mail API degrades to error, client falls back */ }

const ROOT = path.join(__dirname, 'site');

/* ===== Product database (SQLite, built into Node 22.5+) =====
   All products live in products.db next to server.js. The table is seeded
   automatically on first boot from scrape/products.json + scrape/products2.json.
   The client pulls the full list from GET /api/products and falls back to the
   embedded products.js if the API is unavailable. */
const { DatabaseSync } = require('node:sqlite');
const DB_PATH = path.join(__dirname, 'products.db');
const db = new DatabaseSync(DB_PATH);
db.exec(`CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY, name TEXT, url TEXT, slug TEXT, image TEXT,
  price INTEGER, price_old INTEGER, save TEXT, description TEXT,
  category TEXT, image_local TEXT, brand TEXT, features TEXT,
  warranty TEXT, stock TEXT, model TEXT
)`);
(function seedProducts() {
  const { c } = db.prepare('SELECT COUNT(*) c FROM products').get();
  if (c > 0) { console.log(`[db] products table has ${c} products (seed skipped)`); return; }
  let rows = [];
  for (const rel of ['scrape/products.json', 'scrape/products2.json']) {
    try { rows = rows.concat(JSON.parse(fs.readFileSync(path.join(__dirname, rel), 'utf8'))); }
    catch (e) { console.log(`[db] seed: could not read ${rel}: ${e.message}`); }
  }
  const ins = db.prepare(`INSERT OR REPLACE INTO products
    (id,name,url,slug,image,price,price_old,save,description,category,image_local,brand,features,warranty,stock,model)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  db.exec('BEGIN');
  for (const p of rows) {
    ins.run(
      String(p.id || p.slug || p.name || ''), p.name ?? '', p.url ?? '', p.slug ?? '', p.image ?? '',
      p.price ?? null, p.price_old ?? null, p.save ?? '', p.description ?? '',
      p.category ?? '', p.image_local ?? '', p.brand ?? '',
      p.features ? JSON.stringify(p.features) : '', p.warranty ?? '', p.stock ?? '', p.model ?? ''
    );
  }
  db.exec('COMMIT');
  console.log(`[db] seeded ${rows.length} products into products.db`);
})();

function handleProducts(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  try {
    const list = db.prepare('SELECT * FROM products').all().map(r => {
      const o = {
        id: r.id, name: r.name, url: r.url, slug: r.slug, image: r.image,
        price: r.price, price_old: r.price_old, save: r.save,
        description: r.description, category: r.category, image_local: r.image_local,
      };
      if (r.brand) o.brand = r.brand;
      let feats = []; try { feats = JSON.parse(r.features || '[]'); } catch {}
      if (feats.length) o.features = feats;
      if (r.warranty) o.warranty = r.warranty;
      if (r.stock) o.stock = r.stock;
      if (r.model) o.model = r.model;
      return o;
    });
    res.end(JSON.stringify(list));
  } catch (e) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: e.message }));
  }
}
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

/* ===== Real mail relay =====
   Optional config: put a `mail-config.json` in the project root (next to server.js):
   {
     "mode": "smtp",
     "from": "NexaMart <you@gmail.com>",
     "publicUrl": "http://localhost:8899",
     "smtp": { "host": "smtp.gmail.com", "port": 465, "secure": true,
                "auth": { "user": "you@gmail.com", "pass": "your-16-char-app-password" } }
   }
   Without that file it uses Ethereal (a free throwaway test relay) — real SMTP,
   real inbox, zero setup. A "view inbox" URL is returned in the API response. */
const CONFIG_PATH = path.join(__dirname, 'mail-config.json');
let envCfgCache = undefined; // undefined = not checked yet
function loadMailCfg() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch (e) {
    // Deploy fallback (e.g. Render): the mail config can live in the
    // MAIL_CONFIG env var instead of a file on disk.
    if (process.env.MAIL_CONFIG) {
      if (envCfgCache === undefined) {
        try { envCfgCache = JSON.parse(process.env.MAIL_CONFIG); }
        catch (e2) {
          envCfgCache = {};
          console.warn('[mail] WARNING: MAIL_CONFIG env var is not valid JSON — ' + e2.message + ' → falling back to Ethereal test relay.');
        }
      }
      return envCfgCache;
    }
    console.warn('[mail] WARNING: mail-config.json missing or invalid JSON — ' + e.message +
      ' → falling back to Ethereal test relay (emails will NOT land in your real inbox). ' +
      'On Render, set the MAIL_CONFIG environment variable.');
    return {};
  }
}

/* ===== Gmail API relay (HTTPS) =====
   Render blocks outbound raw SMTP (ports 465 AND 587 time out), but HTTPS to
   Google's REST APIs works. This sends mail through the Gmail API using a
   one-time OAuth refresh token (scope: gmail.send). Configure with MAIL_CONFIG:
   {"mode":"gmail","clientId":"...","clientSecret":"...","refreshToken":"...","from":"NexaMart <you@gmail.com>"}
   clientId/clientSecret can also come from GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET env vars. */
let gmailTokenCache = null; // { access_token, expires_at }
async function getGmailAccessToken(cfg) {
  const clientId = cfg.clientId || process.env.GOOGLE_CLIENT_ID;
  const clientSecret = cfg.clientSecret || process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = cfg.refreshToken || process.env.GOOGLE_REFRESH_TOKEN;
  if (!refreshToken || !clientId || !clientSecret) throw new Error('Gmail mode needs clientId, clientSecret and refreshToken (set in MAIL_CONFIG or GOOGLE_* env vars)');
  const now = Date.now();
  if (gmailTokenCache && gmailTokenCache.expires_at > now + 60000) return gmailTokenCache.access_token;
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token', refresh_token: refreshToken,
      client_id: clientId, client_secret: clientSecret,
    }),
  });
  if (!r.ok) {
    const t = await r.text();
    let msg; try { const j = JSON.parse(t); msg = j.error_description || j.error; } catch { msg = t.slice(0, 200); }
    throw new Error('Gmail token refresh failed: ' + msg);
  }
  const d = await r.json();
  gmailTokenCache = { access_token: d.access_token, expires_at: now + (d.expires_in || 3600) * 1000 };
  return d.access_token;
}
function gmailTransport(cfg) {
  return {
    via: 'gmail',
    from: cfg.from || (cfg.fromEmail ? 'NexaMart <' + cfg.fromEmail + '>' : 'NexaMart <no-reply@render.com>'),
    async sendMail({ to, subject, html, text }) {
      const token = await getGmailAccessToken(cfg);
      const boundary = 'nxmbound' + Math.random().toString(36).slice(2);
      const raw =
        'From: ' + this.from + '\r\n' +
        'To: ' + to + '\r\n' +
        'Subject: ' + String(subject || '').replace(/\r?\n/g, ' ') + '\r\n' +
        'MIME-Version: 1.0\r\n' +
        'Content-Type: multipart/alternative; boundary="' + boundary + '"\r\n' +
        '\r\n' +
        '--' + boundary + '\r\n' + 'Content-Type: text/plain; charset="utf-8"\r\n\r\n' + (text || '') + '\r\n' +
        '--' + boundary + '\r\n' + 'Content-Type: text/html; charset="utf-8"\r\n\r\n' + (html || '') + '\r\n' +
        '--' + boundary + '--\r\n';
      const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw: Buffer.from(raw, 'utf8').toString('base64url') }),
      });
      if (!r.ok) {
        const t = await r.text();
        let msg; try { const j = JSON.parse(t); msg = (j.error && j.error.message) || t.slice(0, 200); } catch { msg = t.slice(0, 200); }
        throw new Error('Gmail send failed (' + r.status + '): ' + msg);
      }
      const d = await r.json();
      return { messageId: d.id };
    },
  };
}

let cachedTransport = null;
async function getTransport() {
  const cfg = loadMailCfg();
  /* Gmail API relay — HTTPS, works on Render where raw SMTP is blocked. */
  if (cfg.mode === 'gmail' && cachedTransport === null) {
    cachedTransport = gmailTransport(cfg);
    return cachedTransport;
  }
  if (!nodemailer) throw new Error('nodemailer is not installed (run: npm install nodemailer)');
  /* Brevo (ex-Sendinblue) relay — HTTPS API, no outbound SMTP needed.
     Works on Render (raw SMTP is blocked, port 465 AND 587). Free tier:
     300 emails/day, no domain verification required.
     Set MAIL_CONFIG mode to "brevo" with "apiKey", e.g.:
     {"mode":"brevo","apiKey":"xsmtp…key","from":"NexaMart <rapoo2026@gmail.com>"} */
  if (cfg.mode === 'brevo' && (cfg.apiKey || process.env.BREVO_API_KEY) && cachedTransport === null) {
    cachedTransport = nodemailer.createTransport({
      api_url: 'https://api.brevo.com',
      api_key: cfg.apiKey || process.env.BREVO_API_KEY,
      secure: true,
    });
    cachedTransport.via = 'brevo';
    cachedTransport.from = cfg.from || 'NexaMart <no-reply@brevo.com>';
    return cachedTransport;
  }
  if (cfg.mode === 'smtp' && cfg.smtp && cachedTransport === null) {
    cachedTransport = nodemailer.createTransport({
      host: cfg.smtp.host, port: cfg.smtp.port, secure: !!cfg.smtp.secure,
      auth: cfg.smtp.auth || { user: cfg.smtp.user, pass: cfg.smtp.pass },
    });
    cachedTransport.via = 'smtp';
    cachedTransport.from = cfg.from || cfg.smtp.user;
    return cachedTransport;
  }
  // Ethereal throwaway relay — one account for the server's lifetime
  if (cachedTransport === null) {
    const acct = await nodemailer.createTestAccount();
    cachedTransport = nodemailer.createTransport({
      host: 'smtp.ethereal.email', port: 587, secure: false,
      auth: { user: acct.user, pass: acct.pass },
    });
    cachedTransport.via = 'ethereal';
    cachedTransport.from = 'NexaMart <' + acct.user + '>';
  }
  return cachedTransport;
}

const otpEmailHTML = (name, code, link) => `
<!doctype html><html><body style="margin:0;background:#0e0f1a;font-family:Arial,Helvetica,sans-serif">
  <div style="max-width:480px;margin:24px auto;background:#161826;border-radius:16px;padding:32px;color:#e8e9f3">
    <div style="width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,#00d4b4,#7c6cff);display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:22px;color:#fff;margin-bottom:18px">N</div>
    <h2 style="margin:0 0 8px;font-size:18px">Hi ${name || 'there'},</h2>
    <p style="font-size:14px;line-height:1.6;color:#9ea0b8">Your NexaMart email verification code is</p>
    <div style="font-size:34px;font-weight:bold;letter-spacing:10px;text-align:center;background:#0e0f1a;border-radius:12px;padding:14px;margin:16px 0;color:#37e6a5">${code}</div>
    <p style="font-size:13px;line-height:1.6;color:#9ea0b8">It expires in <b>5 minutes</b>. If you didn't create a NexaMart account, you can ignore this message.</p>
    <div style="margin-top:22px"><a href="${link}" style="display:inline-block;background:linear-gradient(135deg,#00d4b4,#7c6cff);color:#fff;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:10px;font-size:14px">Confirm my email →</a></div>
  </div>
</body></html>`;

// light per-IP rate limit on the mail relay
const mailLog = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const hits = (mailLog.get(ip) || []).filter(t => now - t < 60000);
  hits.push(now);
  mailLog.set(ip, hits);
  return hits.length > 5;
}

async function handleOtpSend(req, res) {
  res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  if (!nodemailer) return res.end(JSON.stringify({ ok: false, error: 'Mail relay not available on server — showing simulated email.' }));
  let body = '';
  req.on('data', c => { body += c; if (body.length > 1e4) req.destroy(); });
  req.on('end', async () => {
    let d;
    try { d = JSON.parse(body || '{}'); } catch { return res.end(JSON.stringify({ ok: false, error: 'Bad request.' })); }
    const email = String(d.email || '').trim().toLowerCase();
    const code = String(d.code || '');
    if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) return res.end(JSON.stringify({ ok: false, error: 'Invalid email address.' }));
    if (!/^\d{6}$/.test(code)) return res.end(JSON.stringify({ ok: false, error: 'Invalid code.' }));
    const ip = req.socket.remoteAddress || 'unknown';
    if (rateLimited(ip)) return res.end(JSON.stringify({ ok: false, error: 'Too many emails requested. Try again in a minute.' }));
    try {
      const t = await getTransport();
      const cfg = loadMailCfg();
      // In production, set the PUBLIC_URL env var to the live site (e.g. https://nexamart.onrender.com)
      // so the "Confirm my email" link points at the real deployment, not localhost.
      const base = String(process.env.PUBLIC_URL || cfg.publicUrl || 'http://localhost:8899').replace(/\/$/, '');
      const link = base + '/#verify=' + encodeURIComponent(email);
      const info = await t.sendMail({
        from: t.from,
        to: email,
        subject: `Your NexaMart code: ${code}`,
        html: otpEmailHTML(String(d.name || '').replace(/</g, '&lt;'), code, link),
        text: `Your NexaMart email verification code is ${code}. It expires in 5 minutes.\nConfirm instantly: ${link}`,
      });
      console.log(`[mail] OTP → ${email} via ${t.via} (${info.response || info.messageId})`);
      const out = { ok: true, via: t.via, messageId: info.messageId };
      if (t.via === 'ethereal') out.inboxUrl = nodemailer.getTestMessageUrl(info);
      res.end(JSON.stringify(out));
    } catch (e) {
      console.log(`[mail] OTP → ${email} FAILED: ${e.message}`);
      res.end(JSON.stringify({ ok: false, error: 'Mail relay error: ' + e.message }));
    }
  });
}

/* ===== Customer notifications (order confirmation / cancellation) =====
   POST /api/notify { kind: 'confirmed'|'cancelled', to, name, orderNo, items?, total?, delivery?, address?, phone?, reason? } */
const mailCard = (title, body) => `
<!doctype html><html><body style="margin:0;background:#0e0f1a;font-family:Arial,Helvetica,sans-serif">
  <div style="max-width:480px;margin:24px auto;background:#161826;border-radius:16px;padding:32px;color:#e8e9f3">
    <div style="width:44px;height:44px;border-radius:12px;background:linear-gradient(135deg,#00d4b4,#7c6cff);display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:22px;color:#fff;margin-bottom:18px">N</div>
    <h2 style="margin:0 0 10px;font-size:18px">${title}</h2>
    ${body}
  </div>
</body></html>`;
const esc = s => String(s == null ? '' : s).replace(/</g, '&lt;').replace(/&(?![a-z]+;)/g, '&amp;');
const row = (k, v) => `<p style="margin:8px 0;font-size:14px"><span style="color:#9ea0b8">${k}</span> &nbsp; <b>${v}</b></p>`;

async function handleNotify(req, res) {
  res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  if (!nodemailer) return res.end(JSON.stringify({ ok: false, error: 'Mail relay not available.' }));
  let body = '';
  req.on('data', c => { body += c; if (body.length > 1e4) req.destroy(); });
  req.on('end', async () => {
    let d;
    try { d = JSON.parse(body || '{}'); } catch { return res.end(JSON.stringify({ ok: false, error: 'Bad request.' })); }
    const to = String(d.to || '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(to) || to.length > 254) return res.end(JSON.stringify({ ok: false, error: 'Invalid email address.' }));
    const ip = req.socket.remoteAddress || 'unknown';
    if (rateLimited(ip)) return res.end(JSON.stringify({ ok: false, error: 'Too many emails requested. Try again in a minute.' }));
    try {
      const t = await getTransport();
      let subject, html;
      if (d.kind === 'cancelled') {
        subject = `NexaMart: your order ${esc(d.orderNo)} has been cancelled`;
        html = mailCard(
          `Order ${esc(d.orderNo)} was cancelled`,
          `<p style="font-size:14px;line-height:1.6;color:#9ea0b8">Hi ${esc(d.name || 'there')},</p>
           ${row('Order', esc(d.orderNo))}
           ${d.reason ? row('Reason', esc(d.reason)) : ''}
           <p style="font-size:14px;line-height:1.6;color:#9ea0b8">No payment has been collected — your order was <b style="color:#ff5d7a">cancelled</b>${d.reason ? '' : ' by the store'}. If you placed this order in error or need help, just reply to this message.</p>`
        );
      } else { // confirmed (default)
        const b = esc(d.cardBrand ? d.cardBrand.charAt(0).toUpperCase() + d.cardBrand.slice(1) : 'Card');
        let payLine, payNote;
        if (d.payMethod === 'card') {
          const bal = Number(d.balance || 0);
          payLine = bal > 0
            ? `${b} · ${esc(d.advanceLabel || '')} advance ${esc(d.advance ? '৳' + Number(d.advance).toLocaleString('en-US') : '')} paid · balance ৳${bal.toLocaleString('en-US')} payable on delivery`
            : `${b} · fully prepaid (৳${Number(d.advance || 0).toLocaleString('en-US')})`;
          payNote = bal > 0
            ? `You selected a ${esc(d.advanceLabel || '')} card prepayment (${esc(d.advance ? '৳' + Number(d.advance).toLocaleString('en-US') : '')}) with your ${b} card${d.cardLast4 ? ' (•••• ' + esc(d.cardLast4) + ')' : ''}. We'll confirm the prepayment, and the courier will collect the remaining <b>৳${bal.toLocaleString('en-US')}</b> at delivery.`
            : `You prepaid your order in full with your ${b} card${d.cardLast4 ? ' (•••• ' + esc(d.cardLast4) + ')' : ''} — no balance is due at delivery.`;
        } else {
          payLine = 'Cash on Delivery';
          payNote = 'Pay the courier in cash when your order arrives.';
        }
        subject = `NexaMart: order ${esc(d.orderNo)} confirmed ✓`;
        html = mailCard(
          `Order ${esc(d.orderNo)} confirmed!`,
          `<p style="font-size:14px;line-height:1.6;color:#9ea0b8">Hi ${esc(d.name || 'there')}, thanks for your order. It's been placed and is being prepared.</p>
           ${d.items ? row('Items', esc(d.items)) : ''}
           ${row('Total', esc(d.total || ''))}${d.delivery ? ` &nbsp; <span style="color:#9ea0b8">(delivery ${esc(d.delivery)})</span>` : ''}
           ${row('Payment', payLine)}
           ${row('Delivering to', esc(d.address || ''))}
           ${d.phone ? row('Phone', esc(d.phone)) : ''}
           <p style="font-size:13px;line-height:1.6;color:#9ea0b8;margin-top:16px">${payNote} Track anytime from the NexaMart site with your order number.</p>`
        );
      }
      const info = await t.sendMail({ from: t.from, to, subject, html, text: subject });
      console.log(`[mail] notify (${d.kind}) → ${to} via ${t.via} (${info.messageId || 'ok'})`);
      res.end(JSON.stringify({ ok: true, via: t.via, messageId: info.messageId }));
    } catch (e) {
      console.log(`[mail] notify → ${to} FAILED: ${e.message}`);
      res.end(JSON.stringify({ ok: false, error: 'Mail relay error: ' + e.message }));
    }
  });
}

/* ===== Google sign-in (Identity Services "credential") verification =====
   The client's Google button hands us an ID token. We verify it with
   Google's tokeninfo endpoint (HTTPS — allowed on Render), confirm the
   audience is OUR client id, and return the verified profile. User records
   live in the client's localStorage, so the client find-or-creates the
   account from this response (email is authoritative, already verified by
   Google). */
// The client ID is public (embedded in the page anyway) — only the refresh
// token / client secret are secrets and come from env vars.
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '503674591351-uivg9fop3ecqpg1amh66b8sf8hv5397p.apps.googleusercontent.com';
async function handleGoogleLogin(req, res) {
  res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  if (!GOOGLE_CLIENT_ID) return res.end(JSON.stringify({ ok: false, error: 'Google sign-in is not configured on this server.' }));
  let body = '';
  req.on('data', c => { body += c; if (body.length > 2e4) req.destroy(); });
  req.on('end', async () => {
    let d; try { d = JSON.parse(body || '{}'); } catch { return res.end(JSON.stringify({ ok: false, error: 'Bad request.' })); }
    const idToken = String(d.credential || d.id_token || '');
    if (!idToken || idToken.split('.').length !== 3) return res.end(JSON.stringify({ ok: false, error: 'No valid Google credential was received.' }));
    try {
      const info = await (await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken))).json();
      if (info.error || info.aud !== GOOGLE_CLIENT_ID) return res.end(JSON.stringify({ ok: false, error: 'This Google sign-in is not valid for this site. Please try again.' }));
      if (!info.email_verified || !info.email) return res.end(JSON.stringify({ ok: false, error: 'That Google account does not have a verified email.' }));
      // Claims were just proven genuine via tokeninfo; safe to decode for display fields.
      let name = '', picture = '';
      try {
        const claims = JSON.parse(Buffer.from(idToken.split('.')[1], 'base64url').toString('utf8'));
        name = claims.name || ''; picture = claims.picture || '';
      } catch { /* optional */ }
      console.log(`[google] sign-in → ${info.email} (verified)`);
      res.end(JSON.stringify({ ok: true, email: info.email, name, picture, verified: true }));
    } catch (e) {
      console.log('[google] sign-in FAILED: ' + e.message);
      res.end(JSON.stringify({ ok: false, error: 'Google sign-in could not be verified right now. Please try again.' }));
    }
  });
}

const srv = http.createServer((req, res) => {
  if (req.method === 'OPTIONS' && req.url.startsWith('/api/')) {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    return res.end();
  }
  if (req.url === '/api/products') return handleProducts(req, res);
  if (req.url === '/api/otp-send') return handleOtpSend(req, res);
  if (req.url === '/api/notify') return handleNotify(req, res);
  if (req.url === '/api/google-login') return handleGoogleLogin(req, res);

  const p = decodeURIComponent(req.url.split('?')[0]);
  let f = p === '/' ? path.join(ROOT, 'index.html') : path.join(ROOT, p);
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404); return res.end('404 not found: ' + p); }
    const ct = MIME[path.extname(f)] || 'application/octet-stream';
    const noCache = ['.html', '.js'].includes(path.extname(f))
      ? { 'Cache-Control': 'no-store, max-age=0' } : {};
    res.writeHead(200, { 'Content-Type': ct, ...noCache });
    res.end(data);
  });
});

srv.listen(process.env.PORT || 8899, () => {
  console.log('NexaMart serving at http://localhost:' + (process.env.PORT || 8899));
  console.log('product API ready (GET /api/products)');
  console.log(nodemailer ? 'mail relay ready (POST /api/otp-send, /api/notify)' : 'WARNING: nodemailer missing — OTP falls back to simulated email');
});
