#!/usr/bin/env node

/**
 * Create a Constant Contact email campaign from email.html.
 * Uses tokens from constant-contact-auth.js (or refreshes if expired).
 *
 * Optional .env overrides for campaign:
 *   CONSTANT_CONTACT_FROM_NAME
 *   CONSTANT_CONTACT_FROM_EMAIL
 *   CONSTANT_CONTACT_REPLY_TO
 *   CONSTANT_CONTACT_CAMPAIGN_NAME
 *   CONSTANT_CONTACT_SUBJECT
 */

import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

dotenv.config();

const rootDir = process.cwd();
const TOKENS_FILE = path.join(rootDir, '.constant-contact-tokens.json');
const EMAIL_HTML_PATH = path.join(rootDir, 'email.html');
const TOKEN_URL = 'https://authz.constantcontact.com/oauth2/default/v1/token';
const API_BASE = 'https://api.cc.email/v3';

const clientId = process.env.CONSTANT_CONTACT_CLIENT_ID?.trim();
const clientSecret = process.env.CONSTANT_CONTACT_CLIENT_SECRET?.trim();

function fail(msg) {
  console.error('✗', msg);
  process.exit(1);
}

function getTokens() {
  if (fs.existsSync(TOKENS_FILE)) {
    return JSON.parse(fs.readFileSync(TOKENS_FILE, 'utf8'));
  }
  const access = process.env.CONSTANT_CONTACT_ACCESS_TOKEN?.trim();
  const refresh = process.env.CONSTANT_CONTACT_REFRESH_TOKEN?.trim();
  if (access && refresh) {
    return { access_token: access, refresh_token: refresh, expires_at: 0 };
  }
  fail('No tokens. Run: node constant-contact-auth.js or set CONSTANT_CONTACT_ACCESS_TOKEN and CONSTANT_CONTACT_REFRESH_TOKEN');
}

async function refreshAccessToken(refreshToken) {
  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await fetch(
    TOKEN_URL + '?refresh_token=' + encodeURIComponent(refreshToken) + '&grant_type=refresh_token',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        Authorization: 'Basic ' + basicAuth,
      },
    }
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error('Refresh failed: ' + text);
  }
  const data = await res.json();
  const tokens = {
    access_token: data.access_token,
    refresh_token: data.refresh_token || refreshToken,
    expires_at: Date.now() + (data.expires_in || 86400) * 1000,
  };
  try {
    fs.writeFileSync(TOKENS_FILE, JSON.stringify(tokens, null, 2));
  } catch (_) {}
  return tokens.access_token;
}

async function getAccessToken() {
  if (!clientId || !clientSecret) {
    fail('Missing .env: CONSTANT_CONTACT_CLIENT_ID, CONSTANT_CONTACT_CLIENT_SECRET');
  }
  const tokens = getTokens();
  const now = Date.now();
  const bufferMs = 5 * 60 * 1000; // refresh 5 min before expiry
  if (tokens.expires_at && tokens.expires_at > now + bufferMs && tokens.access_token) {
    return tokens.access_token;
  }
  if (!tokens.refresh_token) {
    fail('No refresh token. Run: node constant-contact-auth.js');
  }
  console.log('Refreshing access token...');
  return refreshAccessToken(tokens.refresh_token);
}

async function createCampaign(accessToken, htmlContent, options = {}) {
  const baseName = options.name || process.env.CONSTANT_CONTACT_CAMPAIGN_NAME || 'Campaign from email.html';
  const timestamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const name = `${baseName} - ${timestamp}`;
  const fromName = options.from_name || process.env.CONSTANT_CONTACT_FROM_NAME || 'TheBoardroom Africa';
  const fromEmail = options.from_email || process.env.CONSTANT_CONTACT_FROM_EMAIL || 'talent@theboardroomafrica.com';
  const replyTo = options.reply_to_email || process.env.CONSTANT_CONTACT_REPLY_TO || fromEmail;
  const subject = options.subject || process.env.CONSTANT_CONTACT_SUBJECT || 'Role announcement';

  const body = {
    name,
    email_campaign_activities: [
      {
        format_type: 5,
        from_email: fromEmail,
        reply_to_email: replyTo,
        from_name: fromName,
        subject,
        html_content: htmlContent,
      },
    ],
  };

  const res = await fetch(API_BASE + '/emails', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + accessToken,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error('Create campaign failed: ' + res.status + ' ' + text);
  }
  return res.json();
}

async function main() {
  if (!fs.existsSync(EMAIL_HTML_PATH)) {
    fail('email.html not found');
  }

  // Use full file contents verbatim — no trimming, reformatting, or other changes.
  // JSON.stringify on the overall body will handle the necessary escaping for the API.
  const htmlContent = fs.readFileSync(EMAIL_HTML_PATH, 'utf8');

  const accessToken = await getAccessToken();
  const campaign = await createCampaign(accessToken, htmlContent);

  console.log('✓ Campaign created');
  console.log('  Name:', campaign.name);
  console.log('  Campaign ID:', campaign.campaign_id);
  console.log('  Status:', campaign.current_status);
  if (campaign.campaign_activities && campaign.campaign_activities.length) {
    const primary = campaign.campaign_activities.find((a) => a.role === 'primary_email');
    if (primary) {
      console.log('  Activity ID (for sending):', primary.campaign_activity_id);
    }
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
