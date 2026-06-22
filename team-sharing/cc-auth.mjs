#!/usr/bin/env node

/**
 * Standalone Constant Contact OAuth2 helper.
 * Run once to get tokens; they are saved to .constant-contact-tokens.json.
 *
 * Usage:  node cc-auth.mjs
 *
 * Requires in .env (same directory or cwd):
 *   CONSTANT_CONTACT_CLIENT_ID
 *   CONSTANT_CONTACT_CLIENT_SECRET
 *   CONSTANT_CONTACT_REDIRECT_URI   (default: http://localhost:3456/callback)
 */

import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Minimal .env loader (avoids needing dotenv for this small script)
function loadEnv() {
  const candidates = [path.join(__dirname, '.env'), path.join(process.cwd(), '.env')];
  for (const p of candidates) {
    if (!fs.existsSync(p)) continue;
    for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
      const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = (m[2] || '').replace(/^["']|["']$/g, '');
    }
  }
}

loadEnv();

const TOKENS_FILE = path.join(__dirname, '.constant-contact-tokens.json');
const AUTH_URL = 'https://authz.constantcontact.com/oauth2/default/v1/authorize';
const TOKEN_URL = 'https://authz.constantcontact.com/oauth2/default/v1/token';

const clientId = process.env.CONSTANT_CONTACT_CLIENT_ID?.trim();
const clientSecret = process.env.CONSTANT_CONTACT_CLIENT_SECRET?.trim();
const redirectUri = process.env.CONSTANT_CONTACT_REDIRECT_URI?.trim() || 'http://localhost:3456/callback';

const PORT = 3456;
const SCOPE = 'contact_data campaign_data offline_access';

function fail(msg) { console.error('✗', msg); process.exit(1); }

if (!clientId || !clientSecret) {
  fail('Missing .env keys: CONSTANT_CONTACT_CLIENT_ID, CONSTANT_CONTACT_CLIENT_SECRET');
}

const state = `state-${Date.now()}`;
const authLink =
  AUTH_URL +
  '?client_id=' + encodeURIComponent(clientId) +
  '&redirect_uri=' + encodeURIComponent(redirectUri) +
  '&response_type=code' +
  '&scope=' + encodeURIComponent(SCOPE) +
  '&state=' + encodeURIComponent(state);

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname !== '/callback') { res.writeHead(404); res.end('Not found'); return; }

  const code = url.searchParams.get('code');
  const stateReturned = url.searchParams.get('state');
  const error = url.searchParams.get('error');

  if (error) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<p>Authorization failed: ${error}. ${url.searchParams.get('error_description') || ''}</p>`);
    server.close(); return;
  }
  if (stateReturned !== state) { res.writeHead(400); res.end('Invalid state'); server.close(); return; }
  if (!code) { res.writeHead(400); res.end('No code'); server.close(); return; }

  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const tokenRes = await fetch(
    TOKEN_URL +
      '?code=' + encodeURIComponent(code) +
      '&redirect_uri=' + encodeURIComponent(redirectUri) +
      '&grant_type=authorization_code',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        Authorization: 'Basic ' + basicAuth,
      },
    },
  );

  if (!tokenRes.ok) {
    const text = await tokenRes.text();
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<p>Token exchange failed (${tokenRes.status}): ${text}</p>`);
    server.close(); return;
  }

  const data = await tokenRes.json();
  const tokens = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + (data.expires_in || 86400) * 1000,
  };
  fs.writeFileSync(TOKENS_FILE, JSON.stringify(tokens, null, 2));

  console.log('\n✓ Tokens saved to .constant-contact-tokens.json');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<p>Authorization successful! You can close this tab and return to the terminal.</p>');
  server.close();
});

server.listen(PORT, () => {
  console.log('Constant Contact OAuth\n');
  console.log('Open this URL in your browser, sign in, and authorize the app:\n');
  console.log(authLink);
  console.log(`\nWaiting for callback on http://localhost:${PORT}/callback ...`);
});
