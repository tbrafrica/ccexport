#!/usr/bin/env node

/**
 * Create a Brevo email campaign draft from email.html.
 *
 * Sender resolution:
 * - Use BREVO_FROM_EMAIL when set and verified in Brevo
 * - Otherwise, if the campaign name looks EMERGE-related → info@emergeleaders.com
 * - Otherwise → community@theboardroomafrica.com
 *
 * Optional .env overrides:
 *   BREVO_FROM_NAME
 *   BREVO_FROM_EMAIL
 *   BREVO_REPLY_TO
 *   BREVO_CAMPAIGN_NAME
 *   BREVO_SUBJECT
 */

import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

dotenv.config();

const rootDir = process.cwd();
const EMAIL_HTML_PATH = path.join(rootDir, 'email.html');
const API_BASE = 'https://api.brevo.com/v3';

const EMERGE_SENDER = {
  name: 'EMERGE',
  email: 'info@emergeleaders.com',
};
const DEFAULT_SENDER = {
  name: 'TheBoardroom Africa',
  email: 'community@theboardroomafrica.com',
};

const apiKey = process.env.BREVO_API_KEY?.trim();

function fail(msg) {
  console.error('✗', msg);
  process.exit(1);
}

function prepareHtml(html) {
  return html.replace(/\[\[trackingImage\]\]/g, '');
}

function isEmergeRelated(campaignName) {
  return /emerge/i.test(campaignName || '');
}

async function fetchVerifiedSenders() {
  const res = await fetch(`${API_BASE}/senders`, {
    headers: { Accept: 'application/json', 'api-key': apiKey },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error('Failed to list Brevo senders: ' + res.status + ' ' + text);
  }
  const data = await res.json();
  return (data.senders || []).filter((s) => s.active);
}

function findVerifiedSender(senders, email) {
  if (!email) return null;
  const normalized = email.trim().toLowerCase();
  return senders.find((s) => s.email?.toLowerCase() === normalized) || null;
}

function resolveSender(senders, { campaignName, requestedEmail, requestedName }) {
  const verified = findVerifiedSender(senders, requestedEmail);
  if (verified) {
    return {
      name: requestedName || verified.name,
      email: verified.email,
      source: 'explicit',
    };
  }

  const fallback = isEmergeRelated(campaignName) ? EMERGE_SENDER : DEFAULT_SENDER;
  return {
    name: requestedName || fallback.name,
    email: fallback.email,
    source: isEmergeRelated(campaignName) ? 'auto-emerge' : 'auto-default',
    requestedEmail: requestedEmail || null,
  };
}

async function createCampaign(htmlContent, options = {}) {
  const baseName = options.name || process.env.BREVO_CAMPAIGN_NAME || 'Campaign from email.html';
  const timestamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const name = `${baseName} - ${timestamp}`;

  const requestedEmail =
    options.from_email ||
    process.env.BREVO_FROM_EMAIL?.trim() ||
    null;
  const requestedName =
    options.from_name ||
    process.env.BREVO_FROM_NAME?.trim() ||
    null;

  const senders = await fetchVerifiedSenders();
  const sender = resolveSender(senders, {
    campaignName: baseName,
    requestedEmail,
    requestedName,
  });

  if (sender.source !== 'explicit') {
    if (sender.requestedEmail) {
      console.log(
        `⚠ Sender "${sender.requestedEmail}" is not verified in Brevo; using auto-selected sender instead.`
      );
    }
    console.log(
      `→ Sender auto-selected (${sender.source}): ${sender.name} <${sender.email}>`
    );
  }

  const replyTo =
    options.reply_to_email ||
    process.env.BREVO_REPLY_TO?.trim() ||
    sender.email;
  const subject =
    options.subject ||
    process.env.BREVO_SUBJECT ||
    process.env.CONSTANT_CONTACT_SUBJECT ||
    'Role announcement';

  const body = {
    name,
    sender: { name: sender.name, email: sender.email },
    replyTo,
    subject,
    htmlContent: prepareHtml(htmlContent),
  };

  const res = await fetch(`${API_BASE}/emailCampaigns`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'api-key': apiKey,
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
  if (!apiKey) {
    fail('Missing .env: BREVO_API_KEY');
  }
  if (!fs.existsSync(EMAIL_HTML_PATH)) {
    fail('email.html not found');
  }

  const htmlContent = fs.readFileSync(EMAIL_HTML_PATH, 'utf8');
  const campaign = await createCampaign(htmlContent);

  console.log('✓ Campaign created');
  console.log('  Name:', campaign.name || '(see Brevo dashboard)');
  console.log('  Campaign ID:', campaign.id);
  console.log('  Status: Draft');
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
