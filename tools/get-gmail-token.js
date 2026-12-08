// One-time helper: obtain a Gmail OAuth refresh token to paste into MAIL_CONFIG.
//
// Why this exists: Render blocks outbound raw SMTP (ports 465 and 587 both
// time out), so the server can't use plain Gmail SMTP. Instead it sends mail
// through the Gmail REST API (HTTPS), which Render does allow. That needs a
// refresh token, which you mint once, right here, on your own machine.
//
// SETUP in Google Cloud Console (once):
//   OAuth consent screen
//     - Add scope "Gmail API" (or leave it; the script requests it via the URL)
//   Credentials → your OAuth client → Authorized redirect URIs:
//     - Add: http://localhost:8787/callback
//   (The client must be a "Web application" or "Desktop app".)
//
// RUN:
//   node tools/get-gmail-token.js
//   It prints the URL to open. Open it in a browser, sign in, authorize,
//   and come back here — it exchanges the code for a refresh token and
//   prints the ready-to-paste MAIL_CONFIG value.
//
// The refresh token is long-lived. Keep it only in the MAIL_CONFIG env var
// on Render — never commit it.

const http = require('http');

// Client ID is not a secret (it's public). The secret is, so we require it
// from the environment rather than committing it to the repo:
//   Windows:  set GOOGLE_CLIENT_SECRET=GOCSPX-... && node tools/get-gmail-token.js
//   macOS/Linux: GOOGLE_CLIENT_SECRET=GOCSPX-... node tools/get-gmail-token.js
const CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '503674591351-uivg9fop3ecqpg1amh66b8sf8hv5397p.apps.googleusercontent.com';
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const REDIRECT = 'http://localhost:8787/callback';
if (!CLIENT_SECRET) {
  console.error('Set GOOGLE_CLIENT_SECRET first, e.g.\n  set GOOGLE_CLIENT_SECRET=GOCSPX-your-secret && node tools/get-gmail-token.js');
  process.exit(1);
}
const SCOPES = ['https://www.googleapis.com/auth/gmail.send',
                 'https://www.googleapis.com/auth/userinfo.email',
                 'https://www.googleapis.com/auth/userinfo.profile'].join(' ');

const consentUrl =
  'https://accounts.google.com/o/oauth2/v2/auth' +
  `?client_id=${encodeURIComponent(CLIENT_ID)}` +
  `&redirect_uri=${encodeURIComponent(REDIRECT)}` +
  `&response_type=code&scope=${encodeURIComponent(SCOPES)}` +
  '&access_type=offline&prompt=consent';

console.log('Open this URL in your browser:\n\n' + consentUrl + '\n');

const srv = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname !== '/callback') { res.writeHead(404); return res.end('nope'); }
  const code = u.searchParams.get('code');
  const err = u.searchParams.get('error');
  if (err) {
    console.log('Google returned an error:', err, u.searchParams.get('error_description'));
    res.end('<h1>Sign-in failed.</h1><p>' + err + '</p>');
    srv.close();
    process.exit(1);
  }
  const body = new URLSearchParams({
    code, client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
    redirect_uri: REDIRECT, grant_type: 'authorization_code',
  });
  fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  }).then(r => r.json()).then(d => {
    if (!d.refresh_token) {
      console.log('No refresh_token returned. Google sometimes only gives one on the very first consent per account.');
      console.log('Access token received: ' + (d.access_token ? 'yes' : 'no'));
      process.exit(1);
    }
    const mailCfg = JSON.stringify({
      mode: 'gmail',
      clientId: CLIENT_ID,
      clientSecret: CLIENT_SECRET,
      refreshToken: d.refresh_token,
      from: 'NexaMart <rapoo2026@gmail.com>',
    });
    console.log('\n=== Copy this into your MAIL_CONFIG env var (Render) ===\n');
    console.log(mailCfg);
    console.log('\nAlso set: PUBLIC_URL=https://nexamart-vrmn.onrender.com');
    res.end('<h1>Done.</h1><p>Paste the printed MAIL_CONFIG into Render, then close this tab.</p>');
    srv.close();
    process.exit(0);
  }).catch(e => {
    console.error('Token exchange failed:', e.message);
    process.exit(1);
  });
});

srv.listen(8787, () => console.log('Waiting on ' + REDIRECT + ' ...'));
