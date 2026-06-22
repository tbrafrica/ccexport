#!/usr/bin/env node

/**
 * Constant Contact OAuth2 (Authorization Code) - get tokens and save to file.
 * Run once; then use constant-contact-campaign.js with stored tokens.
 *
 * Requires in .env:
 *   CONSTANT_CONTACT_CLIENT_ID (API Key)
 *   CONSTANT_CONTACT_CLIENT_SECRET
 *   CONSTANT_CONTACT_REDIRECT_URI (e.g. http://localhost:3456/callback)
 *
 * Add CONSTANT_CONTACT_REDIRECT_URI to your app's Redirect URIs in the Developer Portal.
 */

import dotenv from 'dotenv';
import fs from 'fs';
import http from 'http';
import path from 'path';

dotenv.config();

const rootDir = process.cwd();
const TOKENS_FILE = path.join(rootDir, '.constant-contact-tokens.json');

const AUTH_URL = 'https://authz.constantcontact.com/oauth2/default/v1/authorize';
const TOKEN_URL = 'https://authz.constantcontact.com/oauth2/default/v1/token';

const clientId = process.env.CONSTANT_CONTACT_CLIENT_ID?.trim();
const clientSecret = process.env.CONSTANT_CONTACT_CLIENT_SECRET?.trim();
const redirectUri = process.env.CONSTANT_CONTACT_REDIRECT_URI?.trim();

const PORT = 3456;
const SCOPE = 'contact_data campaign_data offline_access';

function fail(msg) {
  console.error('✗', msg);
  process.exit(1);
}

if (!clientId || !clientSecret || !redirectUri) {
  fail('Missing .env: set CONSTANT_CONTACT_CLIENT_ID, CONSTANT_CONTACT_CLIENT_SECRET, CONSTANT_CONTACT_REDIRECT_URI');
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
  if (url.pathname !== '/callback') {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  const code = url.searchParams.get('code');
  const stateReturned = url.searchParams.get('state');
  const error = url.searchParams.get('error');

  if (error) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<p>Authorization failed: ${error}. ${url.searchParams.get('error_description') || ''}</p>`);
    server.close();
    return;
  }

  if (stateReturned !== state) {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    res.end('Invalid state');
    server.close();
    return;
  }

  if (!code) {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    res.end('No code in callback');
    server.close();
    return;
  }

  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const tokenRes = await fetch(
    TOKEN_URL + '?code=' + encodeURIComponent(code) + '&redirect_uri=' + encodeURIComponent(redirectUri) + '&grant_type=authorization_code',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        Authorization: 'Basic ' + basicAuth,
      },
    }
  );

  if (!tokenRes.ok) {
    const text = await tokenRes.text();
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<p>Token exchange failed (${tokenRes.status}): ${text}</p>`);
    server.close();
    return;
  }

  const data = await tokenRes.json();
  const tokens = {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + (data.expires_in || 86400) * 1000,
  };
  fs.writeFileSync(TOKENS_FILE, JSON.stringify(tokens, null, 2));
  console.log('✓ Tokens saved to .constant-contact-tokens.json');

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<p>Authorization successful. You can close this tab and return to the terminal.</p>');
  server.close();
});

server.listen(PORT, () => {
  console.log('Constant Contact OAuth');
  console.log('Open this URL in your browser, sign in, and authorize the app:\n');
  console.log(authLink);
  console.log('\nWaiting for callback on http://localhost:' + PORT + '/callback ...');
});
