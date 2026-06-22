#!/usr/bin/env node

/**
 * Standalone email-campaign processor.
 * No repo required — self-installs dependencies on first run.
 *
 * Usage:  node process.mjs "My Newsletter.zip"
 *
 * Reads .env and .constant-contact-tokens.json from the directory
 * where the script lives (or the current working directory).
 */

import { execSync } from 'child_process';
import fs from 'fs';
import http from 'http';
import https from 'https';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ---------------------------------------------------------------------------
// 1. Self-install dependencies
// ---------------------------------------------------------------------------

const DEPS = ['cloudinary', 'extract-zip', 'dotenv'];
const localModules = path.join(__dirname, 'node_modules');

function ensureDeps() {
  const missing = DEPS.filter((d) => {
    try { return !fs.existsSync(path.join(localModules, d)); } catch { return true; }
  });
  if (missing.length === 0) return;

  console.log(`Installing dependencies (${missing.join(', ')})...\n`);

  const pkgPath = path.join(__dirname, 'package.json');
  const hadPkg = fs.existsSync(pkgPath);
  if (!hadPkg) fs.writeFileSync(pkgPath, '{"private":true,"type":"module"}');

  execSync(`npm install --save ${missing.join(' ')}`, {
    cwd: __dirname,
    stdio: 'inherit',
  });

  if (!hadPkg && fs.existsSync(pkgPath)) {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    pkg.private = true;
    pkg.type = 'module';
    fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2));
  }
}

ensureDeps();

// Now we can import them
const { v2: cloudinary } = await import('cloudinary');
const { default: extractZip } = await import('extract-zip');
const { default: dotenv } = await import('dotenv');

// ---------------------------------------------------------------------------
// 2. Load configuration
// ---------------------------------------------------------------------------

const envPath = fs.existsSync(path.join(__dirname, '.env'))
  ? path.join(__dirname, '.env')
  : path.join(process.cwd(), '.env');

dotenv.config({ path: envPath });

const TOKENS_FILE = fs.existsSync(path.join(__dirname, '.constant-contact-tokens.json'))
  ? path.join(__dirname, '.constant-contact-tokens.json')
  : path.join(process.cwd(), '.constant-contact-tokens.json');

const TOKEN_URL = 'https://authz.constantcontact.com/oauth2/default/v1/token';
const CC_API = 'https://api.cc.email/v3';

function fail(msg) {
  console.error('✗', msg);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 3. Cloudinary helpers
// ---------------------------------------------------------------------------

function configureCloudinary() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) {
    fail('Missing Cloudinary credentials in .env (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET)');
  }
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
  console.log(`Cloudinary: ${cloudName} (key ${apiKey.substring(0, 8)}…)`);
  return { cloudName, apiKey, apiSecret };
}

async function uploadImage(filePath, fileName) {
  try {
    console.log(`  Uploading ${fileName}...`);
    const result = await cloudinary.uploader.upload(filePath, {
      folder: 'role-announcement-email',
      use_filename: true,
      unique_filename: false,
      overwrite: false,
      resource_type: 'auto',
    });
    console.log(`  ✓ ${fileName}`);
    return { fileName, url: result.secure_url, publicId: result.public_id };
  } catch (err) {
    console.error(`  ✗ ${fileName}: ${err.message}`);
    return null;
  }
}

// ---------------------------------------------------------------------------
// 4. HTML rewriting
// ---------------------------------------------------------------------------

function rewriteHtml(imageMap, htmlPath) {
  if (!fs.existsSync(htmlPath)) {
    console.error('✗ email.html not found');
    return false;
  }
  let html = fs.readFileSync(htmlPath, 'utf8');

  if (!html.includes('[[trackingImage]]')) {
    html = html.replace(/<head>(\s*)<meta/, '<head>$1[[trackingImage]]<meta');
  }

  for (const [fileName, url] of Object.entries(imageMap)) {
    const esc = fileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    html = html.replace(new RegExp(`href="images/${esc}"`, 'g'), `href="${url}"`);
    html = html.replace(new RegExp(`src="images/${esc}"`, 'g'), `src="${url}"`);
  }

  fs.writeFileSync(htmlPath, html, 'utf8');
  console.log('✓ email.html updated with Cloudinary URLs');
  return true;
}

// ---------------------------------------------------------------------------
// 5. Constant Contact helpers
// ---------------------------------------------------------------------------

function getTokens() {
  if (fs.existsSync(TOKENS_FILE)) {
    return JSON.parse(fs.readFileSync(TOKENS_FILE, 'utf8'));
  }
  const access = process.env.CONSTANT_CONTACT_ACCESS_TOKEN?.trim();
  const refresh = process.env.CONSTANT_CONTACT_REFRESH_TOKEN?.trim();
  if (access && refresh) return { access_token: access, refresh_token: refresh, expires_at: 0 };
  return null;
}

async function refreshAccessToken(refreshToken) {
  const clientId = process.env.CONSTANT_CONTACT_CLIENT_ID?.trim();
  const clientSecret = process.env.CONSTANT_CONTACT_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) fail('Missing CONSTANT_CONTACT_CLIENT_ID / CONSTANT_CONTACT_CLIENT_SECRET in .env');

  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await fetch(
    `${TOKEN_URL}?refresh_token=${encodeURIComponent(refreshToken)}&grant_type=refresh_token`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        Authorization: 'Basic ' + basic,
      },
    },
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Token refresh failed (${res.status}): ${text}`);
  }
  const d = await res.json();
  const tokens = {
    access_token: d.access_token,
    refresh_token: d.refresh_token || refreshToken,
    expires_at: Date.now() + (d.expires_in || 86400) * 1000,
  };
  try { fs.writeFileSync(TOKENS_FILE, JSON.stringify(tokens, null, 2)); } catch {}
  return tokens.access_token;
}

async function getAccessToken() {
  const tokens = getTokens();
  if (!tokens) {
    console.log('\n⚠  No Constant Contact tokens found. Skipping campaign creation.');
    console.log('   Run: node cc-auth.mjs   to authenticate, then retry.\n');
    return null;
  }
  const buffer = 5 * 60 * 1000;
  if (tokens.expires_at && tokens.expires_at > Date.now() + buffer && tokens.access_token) {
    return tokens.access_token;
  }
  if (!tokens.refresh_token) {
    console.log('\n⚠  No refresh token. Run: node cc-auth.mjs\n');
    return null;
  }
  console.log('Refreshing Constant Contact access token...');
  try {
    return await refreshAccessToken(tokens.refresh_token);
  } catch (err) {
    console.log(`\n⚠  ${err.message}`);
    console.log('   Run: node cc-auth.mjs   to re-authenticate, then retry.\n');
    return null;
  }
}

async function createCampaign(accessToken, htmlContent) {
  const baseName = process.env.CONSTANT_CONTACT_CAMPAIGN_NAME || 'Campaign from email.html';
  const timestamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const name = `${baseName} - ${timestamp}`;
  const fromName = process.env.CONSTANT_CONTACT_FROM_NAME || 'TheBoardroom Africa';
  const fromEmail = process.env.CONSTANT_CONTACT_FROM_EMAIL || 'talent@theboardroomafrica.com';
  const replyTo = process.env.CONSTANT_CONTACT_REPLY_TO || fromEmail;
  const subject = process.env.CONSTANT_CONTACT_SUBJECT || 'Role announcement';

  const body = {
    name,
    email_campaign_activities: [{
      format_type: 5,
      from_email: fromEmail,
      reply_to_email: replyTo,
      from_name: fromName,
      subject,
      html_content: htmlContent,
    }],
  };

  const res = await fetch(`${CC_API}/emails`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    fail(`Campaign creation failed (${res.status}): ${text}`);
  }
  return res.json();
}

// ---------------------------------------------------------------------------
// 6. Main pipeline
// ---------------------------------------------------------------------------

async function main() {
  const zipArg = process.argv.slice(2).find((a) => !a.startsWith('-'));
  if (!zipArg) fail('Usage: node process.mjs "My Newsletter.zip"');

  const absZip = path.isAbsolute(zipArg) ? zipArg : path.join(process.cwd(), zipArg);
  if (!fs.existsSync(absZip)) fail(`Zip not found: ${absZip}`);

  console.log(`\n📧 Processing: ${path.basename(absZip)}\n`);

  // Extract zip
  const extractDir = path.join(os.tmpdir(), `email-process-${Date.now()}`);
  fs.mkdirSync(extractDir, { recursive: true });
  await extractZip(absZip, { dir: extractDir });
  console.log(`Extracted to: ${extractDir}\n`);

  const imagesDir = path.join(extractDir, 'images');
  const emailHtmlPath = path.join(extractDir, 'email.html');

  if (!fs.existsSync(emailHtmlPath)) fail('email.html not found in zip');
  if (!fs.existsSync(imagesDir)) fail('images/ folder not found in zip');

  // Configure & validate Cloudinary
  configureCloudinary();
  try {
    await cloudinary.api.ping();
    console.log('✓ Cloudinary credentials valid\n');
  } catch (err) {
    fail(`Cloudinary credential check failed: ${err.message}`);
  }

  // Upload images
  const files = fs.readdirSync(imagesDir).filter((f) => {
    const ext = path.extname(f).toLowerCase();
    return ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg'].includes(ext);
  });
  if (files.length === 0) fail('No images found in images/ folder');

  console.log(`Uploading ${files.length} image(s)...\n`);
  const imageMap = {};
  const results = [];
  for (const file of files) {
    const r = await uploadImage(path.join(imagesDir, file), file);
    if (r) { results.push(r); imageMap[r.fileName] = r.url; }
  }
  console.log(`\n=== Upload Summary: ${results.length}/${files.length} ===\n`);

  // Rewrite HTML
  if (!rewriteHtml(imageMap, emailHtmlPath)) fail('Could not update email.html');
  console.log('');
  results.forEach((r) => console.log(`  ${r.fileName}\n    → ${r.url}`));

  // Constant Contact campaign
  const accessToken = await getAccessToken();
  if (accessToken) {
    console.log('\n--- Creating Constant Contact draft campaign ---\n');
    const htmlContent = fs.readFileSync(emailHtmlPath, 'utf8');
    const campaign = await createCampaign(accessToken, htmlContent);
    console.log('✓ Campaign created');
    console.log(`  Name:        ${campaign.name}`);
    console.log(`  Campaign ID: ${campaign.campaign_id}`);
    console.log(`  Status:      ${campaign.current_status}`);
    const primary = campaign.campaign_activities?.find((a) => a.role === 'primary_email');
    if (primary) console.log(`  Activity ID: ${primary.campaign_activity_id}`);
  }

  console.log('\n✅ Done.\n');
}

main().catch((err) => { console.error('Fatal:', err.message || err); process.exit(1); });
