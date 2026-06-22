#!/usr/bin/env node

/**
 * Export Constant Contact campaign tracking data to CSV.
 *
 * Quick export (opens, clicks, engaged):
 *   npm run cc-export-engagement -- <campaign_id>
 *   npm run cc-export-engagement -- --list
 *
 * Full migration export for one campaign:
 *   npm run cc-export-engagement -- <campaign_id> --migration
 *
 * Export all sent campaigns (migration pack + summary):
 *   npm run cc-export-engagement -- --all-campaigns
 */

import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

dotenv.config();

const rootDir = process.cwd();
const TOKENS_FILE = path.join(rootDir, '.constant-contact-tokens.json');
const TOKEN_URL = 'https://authz.constantcontact.com/oauth2/default/v1/token';
const API_BASE = 'https://api.cc.email/v3';

const clientId = process.env.CONSTANT_CONTACT_CLIENT_ID?.trim();
const clientSecret = process.env.CONSTANT_CONTACT_CLIENT_SECRET?.trim();

const MIGRATION_METRICS = [
  { key: 'sends', endpoint: 'sends', file: 'sends.csv' },
  { key: 'unique_opens', endpoint: 'unique_opens', file: 'unique-opens.csv' },
  { key: 'clicks', endpoint: 'clicks', file: 'clicks.csv' },
  { key: 'didnotopens', endpoint: 'didnotopens', file: 'did-not-open.csv' },
  { key: 'bounces', endpoint: 'bounces', file: 'bounces.csv' },
  { key: 'optouts', endpoint: 'optouts', file: 'optouts.csv' },
];

function fail(msg) {
  console.error('✗', msg);
  process.exit(1);
}

function parseArgs(argv) {
  const args = argv.slice(2);
  const flags = new Set();
  let campaignId = null;
  let outputDir = null;
  let statusFilter = 'Done';

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--list') flags.add('list');
    else if (arg === '--migration') flags.add('migration');
    else if (arg === '--all-campaigns') flags.add('all-campaigns');
    else if (arg === '--combined') flags.add('combined');
    else if (arg === '--all-opens') flags.add('all-opens');
    else if (arg === '--opens-only') flags.add('opens-only');
    else if (arg === '--clicks-only') flags.add('clicks-only');
    else if (arg === '--include-drafts') flags.add('include-drafts');
    else if (arg === '--skip-existing') flags.add('skip-existing');
    else if (arg === '--help' || arg === '-h') flags.add('help');
    else if (arg === '--output-dir') outputDir = path.resolve(args[++i] || '');
    else if (arg === '--status') statusFilter = args[++i] || 'Done';
    else if (!arg.startsWith('-') && !campaignId) campaignId = arg;
    else fail(`Unknown argument: ${arg}`);
  }

  if (!outputDir) {
    outputDir = flags.has('all-campaigns') || flags.has('migration')
      ? path.join(rootDir, 'cc-migration-export')
      : path.join(rootDir, 'exports');
  }

  if (flags.has('include-drafts')) statusFilter = null;

  return { campaignId, outputDir, statusFilter, flags };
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
  fail('No tokens. Run: npm run cc-auth');
}

async function refreshAccessToken(refreshToken) {
  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await fetch(
    `${TOKEN_URL}?refresh_token=${encodeURIComponent(refreshToken)}&grant_type=refresh_token`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        Authorization: 'Basic ' + basicAuth,
      },
    }
  );
  if (!res.ok) throw new Error('Refresh failed: ' + (await res.text()));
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
  const bufferMs = 5 * 60 * 1000;
  if (tokens.expires_at && tokens.expires_at > Date.now() + bufferMs && tokens.access_token) {
    return tokens.access_token;
  }
  if (!tokens.refresh_token) fail('No refresh token. Run: npm run cc-auth');
  console.log('Refreshing access token...');
  return refreshAccessToken(tokens.refresh_token);
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function apiGet(accessToken, urlPath, { retries = 6 } = {}) {
  const url = urlPath.startsWith('http') ? urlPath : API_BASE + urlPath;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', Authorization: 'Bearer ' + accessToken },
    });
    if (res.ok) return res.json();
    const body = await res.text();
    if ((res.status === 429 || res.status === 503) && attempt < retries) {
      const waitMs = Math.min(120000, 5000 * 2 ** attempt);
      console.warn(`\n  Rate limited (${res.status}), waiting ${waitMs / 1000}s...`);
      await sleep(waitMs);
      continue;
    }
    throw new Error(`API ${res.status} ${url}: ${body}`);
  }
}

function resolveNextUrl(href) {
  if (!href) return null;
  if (href.startsWith('http')) return href;
  if (href.startsWith('/v3')) return href.replace('/v3', '');
  return href;
}

async function fetchAllPages(accessToken, initialPath, collectionKey) {
  const items = [];
  let nextUrl = initialPath;

  while (nextUrl) {
    const page = await apiGet(accessToken, nextUrl);
    if (collectionKey && Array.isArray(page[collectionKey])) {
      items.push(...page[collectionKey]);
    } else if (Array.isArray(page)) {
      items.push(...page);
    }
    nextUrl = resolveNextUrl(page._links?.next?.href);
  }

  return items;
}

async function fetchAllTracking(accessToken, activityId, trackingType) {
  return fetchAllPages(
    accessToken,
    `/reports/email_reports/${activityId}/tracking/${trackingType}?limit=500`,
    'tracking_activities'
  );
}

async function fetchAllCampaigns(accessToken) {
  return fetchAllPages(accessToken, '/emails?limit=50', 'campaigns');
}

function csvEscape(value) {
  if (value == null) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function writeCsv(filePath, headers, rows) {
  const lines = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => csvEscape(row[h])).join(',')),
  ];
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, lines.join('\n') + '\n', 'utf8');
}

function safeDirName(campaign) {
  const slug = (campaign.name || campaign.campaign_id)
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 50);
  const date = (campaign.updated_at || campaign.created_at || '').slice(0, 10);
  return `${date}_${slug || campaign.campaign_id}`.slice(0, 80);
}

function mapContactRow(row, extra = {}) {
  return {
    contact_id: row.contact_id || '',
    email_address: row.email_address || '',
    first_name: row.first_name || '',
    last_name: row.last_name || '',
    activity_time: row.created_time || '',
    ...extra,
  };
}

function mapMetricRows(metricKey, rows) {
  switch (metricKey) {
    case 'clicks':
      return rows.map((row) =>
        mapContactRow(row, {
          device_type: row.device_type || '',
          url_id: row.url_id || '',
          link_url: row.link_url || '',
        })
      );
    case 'unique_opens':
      return rows.map((row) =>
        mapContactRow(row, { device_type: row.device_type || '' })
      );
    case 'bounces':
      return rows.map((row) =>
        mapContactRow(row, {
          bounce_code: row.bounce_code || '',
          current_email_address: row.current_email_address || '',
        })
      );
    case 'optouts':
      return rows.map((row) =>
        mapContactRow(row, { opt_out_reason: row.opt_out_reason || '' })
      );
    default:
      return rows.map((row) => mapContactRow(row));
  }
}

function metricHeaders(metricKey) {
  const base = ['contact_id', 'email_address', 'first_name', 'last_name', 'activity_time'];
  switch (metricKey) {
    case 'unique_opens':
    case 'clicks':
      return [...base, 'device_type', ...(metricKey === 'clicks' ? ['url_id', 'link_url'] : [])];
    case 'bounces':
      return [...base, 'bounce_code', 'current_email_address'];
    case 'optouts':
      return [...base, 'opt_out_reason'];
    default:
      return base;
  }
}

function buildEngagedRows(openRows, clickRows) {
  const byContact = new Map();

  for (const row of openRows) {
    const key = row.contact_id || row.email_address;
    const existing = byContact.get(key) || {
      contact_id: row.contact_id || '',
      email_address: row.email_address || '',
      first_name: row.first_name || '',
      last_name: row.last_name || '',
      opened: 'no',
      last_open_time: '',
      clicked: 'no',
      last_click_time: '',
      click_count: 0,
    };
    existing.opened = 'yes';
    if (!existing.last_open_time || row.created_time > existing.last_open_time) {
      existing.last_open_time = row.created_time || '';
    }
    byContact.set(key, existing);
  }

  for (const row of clickRows) {
    const key = row.contact_id || row.email_address;
    const existing = byContact.get(key) || {
      contact_id: row.contact_id || '',
      email_address: row.email_address || '',
      first_name: row.first_name || '',
      last_name: row.last_name || '',
      opened: 'no',
      last_open_time: '',
      clicked: 'no',
      last_click_time: '',
      click_count: 0,
    };
    existing.clicked = 'yes';
    existing.click_count += 1;
    if (!existing.last_click_time || row.created_time > existing.last_click_time) {
      existing.last_click_time = row.created_time || '';
    }
    byContact.set(key, existing);
  }

  return [...byContact.values()].sort((a, b) =>
    (a.email_address || '').localeCompare(b.email_address || '')
  );
}

async function fetchCampaignStats(accessToken, campaignId) {
  try {
    const data = await apiGet(accessToken, `/reports/stats/email_campaigns/${campaignId}`);
    return data.results?.[0] || null;
  } catch {
    return null;
  }
}

function statsSummaryRow(campaign, activityId, activityRole, counts, statsResult) {
  const stats = statsResult?.stats || {};
  const percents = statsResult?.percents || {};
  const sends = counts.sends ?? stats.em_sends ?? '';
  const uniqueOpens = counts.unique_opens ?? stats.em_opens ?? '';
  const clicks = counts.clicks ?? stats.em_clicks ?? '';
  const bounces = counts.bounces ?? stats.em_bounces ?? '';
  const optouts = counts.optouts ?? stats.em_optouts ?? '';
  const didNotOpen = counts.didnotopens ?? stats.em_not_opened ?? '';

  return {
    campaign_id: campaign.campaign_id,
    campaign_name: campaign.name || '',
    status: campaign.current_status || '',
    updated_at: campaign.updated_at || campaign.created_at || '',
    campaign_activity_id: activityId,
    activity_role: activityRole,
    sends,
    unique_opens: uniqueOpens,
    clicks,
    did_not_open: didNotOpen,
    bounces,
    optouts,
    open_rate_pct: percents.open ?? '',
    click_rate_pct: percents.click ?? '',
    bounce_rate_pct: percents.bounce ?? '',
    unsubscribe_rate_pct: percents.unsubscribe ?? '',
  };
}

async function resolveActivity(accessToken, campaignId) {
  const campaign = await apiGet(accessToken, `/emails/${campaignId}`);
  const activities = campaign.campaign_activities || [];
  const primary =
    activities.find((a) => a.role === 'primary_email') ||
    activities.find((a) => a.role === 'resend') ||
    activities[0];

  if (!primary?.campaign_activity_id) {
    throw new Error(`No campaign activity found for campaign ${campaignId}`);
  }

  return {
    campaign,
    activityId: primary.campaign_activity_id,
    activityRole: primary.role,
  };
}

async function exportMigrationCampaign(accessToken, campaignId, campaignsDir, { quiet = false } = {}) {
  const { campaign, activityId, activityRole } = await resolveActivity(accessToken, campaignId);
  const folder = path.join(campaignsDir, safeDirName(campaign));
  const counts = {};
  const written = [];

  if (!quiet) {
    console.log(`\n${campaign.name}`);
    console.log(`  ${campaignId} → ${folder}`);
  }

  const metricData = {};

  for (const metric of MIGRATION_METRICS) {
    const rows = await fetchAllTracking(accessToken, activityId, metric.endpoint);
    metricData[metric.key] = rows;
    counts[metric.key] = rows.length;

    if (!quiet) console.log(`  ${metric.file}: ${rows.length}`);

    if (rows.length) {
      const filePath = path.join(folder, metric.file);
      writeCsv(filePath, metricHeaders(metric.key), mapMetricRows(metric.key, rows));
      written.push(filePath);
    }
  }

  const engaged = buildEngagedRows(metricData.unique_opens, metricData.clicks);
  if (engaged.length) {
    const engagedPath = path.join(folder, 'engaged.csv');
    writeCsv(engagedPath, [
      'contact_id',
      'email_address',
      'first_name',
      'last_name',
      'opened',
      'last_open_time',
      'clicked',
      'last_click_time',
      'click_count',
    ], engaged);
    written.push(engagedPath);
    if (!quiet) console.log(`  engaged.csv: ${engaged.length}`);
  }

  const statsResult = await fetchCampaignStats(accessToken, campaignId);
  const metaPath = path.join(folder, 'campaign-meta.json');
  fs.writeFileSync(
    metaPath,
    JSON.stringify(
      {
        campaign_id: campaign.campaign_id,
        campaign_name: campaign.name,
        status: campaign.current_status,
        created_at: campaign.created_at,
        updated_at: campaign.updated_at,
        campaign_activity_id: activityId,
        activity_role: activityRole,
        export_counts: counts,
        api_stats: statsResult,
      },
      null,
      2
    ) + '\n',
    'utf8'
  );
  written.push(metaPath);

  return {
    campaign,
    activityId,
    activityRole,
    counts,
    statsResult,
    written,
    summaryRow: statsSummaryRow(campaign, activityId, activityRole, counts, statsResult),
  };
}

async function exportQuickCampaign(accessToken, campaignId, outputDir, flags) {
  const { campaign, activityId, activityRole } = await resolveActivity(accessToken, campaignId);
  console.log(`Campaign: ${campaign.name}`);
  console.log(`Activity: ${activityId} (${activityRole})`);

  const wantOpens = !flags.has('clicks-only');
  const wantClicks = !flags.has('opens-only');
  const openEndpoint = flags.has('all-opens') ? 'opens' : 'unique_opens';

  let openRows = [];
  let clickRows = [];

  if (wantOpens) {
    console.log(`Fetching ${openEndpoint.replace('_', ' ')}...`);
    openRows = await fetchAllTracking(accessToken, activityId, openEndpoint);
    console.log(`  ${openRows.length} open record(s)`);
  }

  if (wantClicks) {
    console.log('Fetching clicks...');
    clickRows = await fetchAllTracking(accessToken, activityId, 'clicks');
    console.log(`  ${clickRows.length} click record(s)`);
  }

  fs.mkdirSync(outputDir, { recursive: true });
  const prefix = path.join(outputDir, safeDirName(campaign));
  const written = [];

  if (wantOpens && openRows.length) {
    const file = `${prefix}-opens.csv`;
    writeCsv(file, metricHeaders('unique_opens'), mapMetricRows('unique_opens', openRows));
    written.push(file);
  }

  if (wantClicks && clickRows.length) {
    const file = `${prefix}-clicks.csv`;
    writeCsv(file, metricHeaders('clicks'), mapMetricRows('clicks', clickRows));
    written.push(file);
  }

  if (flags.has('combined') || (wantOpens && wantClicks)) {
    const combined = buildEngagedRows(openRows, clickRows);
    if (combined.length) {
      const file = `${prefix}-engaged.csv`;
      writeCsv(file, [
        'contact_id',
        'email_address',
        'first_name',
        'last_name',
        'opened',
        'last_open_time',
        'clicked',
        'last_click_time',
        'click_count',
      ], combined);
      written.push(file);
    }
  }

  return written;
}

function printHelp() {
  console.log(`Usage:
  npm run cc-export-engagement -- --list
  npm run cc-export-engagement -- <campaign_id>
  npm run cc-export-engagement -- <campaign_id> --migration
  npm run cc-export-engagement -- --all-campaigns

Quick export (default for single campaign):
  opens, clicks, and engaged CSVs in ./exports/

Migration export (--migration or --all-campaigns):
  Per campaign folder with sends, unique-opens, clicks, engaged,
  did-not-open, bounces, optouts, plus campaign-meta.json
  Summary: campaigns-summary.csv

Options:
  --list              List recent campaigns
  --all-campaigns     Export all sent (Done) campaigns
  --include-drafts    With --all-campaigns, include non-Done campaigns
  --skip-existing     Skip campaigns already exported (safe to re-run)
  --status <value>    Filter by status (default: Done)
  --output-dir <dir>  Output directory
  --all-opens         Every open event instead of unique openers
  --opens-only        Quick export: opens only
  --clicks-only       Quick export: clicks only
`);
}

async function listCampaigns(accessToken) {
  const campaigns = await fetchAllCampaigns(accessToken);
  if (!campaigns.length) {
    console.log('No campaigns found.');
    return;
  }
  console.log(`Campaigns (${campaigns.length}):\n`);
  for (const c of campaigns) {
    console.log(`  ${c.name}`);
    console.log(`    campaign_id: ${c.campaign_id}`);
    console.log(`    status:      ${c.current_status}`);
    console.log(`    updated:     ${c.updated_at || c.created_at || ''}`);
    console.log('');
  }
}

function isCampaignExported(campaignsDir, campaign) {
  const folder = path.join(campaignsDir, safeDirName(campaign));
  return fs.existsSync(path.join(folder, 'campaign-meta.json'));
}

async function exportAllCampaigns(accessToken, outputDir, statusFilter, flags) {
  const campaigns = await fetchAllCampaigns(accessToken);
  const normalizedStatus = statusFilter?.toLowerCase();
  const filtered = normalizedStatus
    ? campaigns.filter((c) => (c.current_status || '').toLowerCase() === normalizedStatus)
    : campaigns;

  if (!filtered.length) {
    console.log(`No campaigns with status "${statusFilter || 'any'}".`);
    return;
  }

  const campaignsDir = path.join(outputDir, 'campaigns');
  const summaryRows = [];
  const errors = [];
  let skipped = 0;

  console.log(`Exporting ${filtered.length} campaign(s) to ${outputDir}\n`);

  for (let i = 0; i < filtered.length; i++) {
    const c = filtered[i];
    if (flags.has('skip-existing') && isCampaignExported(campaignsDir, c)) {
      skipped++;
      continue;
    }
    process.stdout.write(`[${i + 1}/${filtered.length}] ${c.name}...`);
    try {
      const result = await exportMigrationCampaign(accessToken, c.campaign_id, campaignsDir, {
        quiet: true,
      });
      summaryRows.push(result.summaryRow);
      console.log(` ✓ (${result.counts.sends ?? 0} sends)`);
      await sleep(300);
    } catch (err) {
      errors.push({ campaign: c.name, id: c.campaign_id, error: err.message });
      console.log(` ✗ ${err.message}`);
    }
  }

  if (skipped) console.log(`\nSkipped ${skipped} already-exported campaign(s).`);

  rebuildSummaryFromDisk(outputDir, campaignsDir);

  console.log(`\n✓ Summary: ${path.join(outputDir, 'campaigns-summary.csv')}`);
  console.log(`✓ Campaign folders: ${campaignsDir}/`);
  if (errors.length) {
    console.log(`\n⚠ ${errors.length} campaign(s) failed:`);
    for (const e of errors) console.log(`  ${e.campaign}: ${e.error}`);
  }
}

function rebuildSummaryFromDisk(outputDir, campaignsDir) {
  const summaryRows = [];
  if (!fs.existsSync(campaignsDir)) return;

  for (const dir of fs.readdirSync(campaignsDir)) {
    const metaPath = path.join(campaignsDir, dir, 'campaign-meta.json');
    if (!fs.existsSync(metaPath)) continue;
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    const counts = meta.export_counts || {};
    const stats = meta.api_stats || {};
    summaryRows.push(
      statsSummaryRow(
        {
          campaign_id: meta.campaign_id,
          name: meta.campaign_name,
          current_status: meta.status,
          updated_at: meta.updated_at,
          created_at: meta.created_at,
        },
        meta.campaign_activity_id,
        meta.activity_role,
        {
          sends: counts.sends,
          unique_opens: counts.unique_opens,
          clicks: counts.clicks,
          didnotopens: counts.didnotopens,
          bounces: counts.bounces,
          optouts: counts.optouts,
        },
        stats
      )
    );
  }

  summaryRows.sort((a, b) => (b.updated_at || '').localeCompare(a.updated_at || ''));

  writeCsv(path.join(outputDir, 'campaigns-summary.csv'), [
    'campaign_id',
    'campaign_name',
    'status',
    'updated_at',
    'campaign_activity_id',
    'activity_role',
    'sends',
    'unique_opens',
    'clicks',
    'did_not_open',
    'bounces',
    'optouts',
    'open_rate_pct',
    'click_rate_pct',
    'bounce_rate_pct',
    'unsubscribe_rate_pct',
  ], summaryRows);
}

async function main() {
  const { campaignId, outputDir, statusFilter, flags } = parseArgs(process.argv);

  if (flags.has('help')) {
    printHelp();
    return;
  }

  const accessToken = await getAccessToken();

  if (flags.has('list')) {
    await listCampaigns(accessToken);
    return;
  }

  if (flags.has('all-campaigns')) {
    await exportAllCampaigns(accessToken, outputDir, statusFilter, flags);
    return;
  }

  if (!campaignId) {
    printHelp();
    fail('Provide a campaign_id, --list, or --all-campaigns');
  }

  if (flags.has('migration')) {
    const campaignsDir = path.join(outputDir, 'campaigns');
    const result = await exportMigrationCampaign(accessToken, campaignId, campaignsDir);
    const summaryPath = path.join(outputDir, 'campaigns-summary.csv');
    writeCsv(summaryPath, [
      'campaign_id',
      'campaign_name',
      'status',
      'updated_at',
      'campaign_activity_id',
      'activity_role',
      'sends',
      'unique_opens',
      'clicks',
      'did_not_open',
      'bounces',
      'optouts',
      'open_rate_pct',
      'click_rate_pct',
      'bounce_rate_pct',
      'unsubscribe_rate_pct',
    ], [result.summaryRow]);

    console.log('\n✓ Exported:');
    for (const file of result.written) console.log(`  ${file}`);
    console.log(`  ${summaryPath}`);
    return;
  }

  const written = await exportQuickCampaign(accessToken, campaignId, outputDir, flags);
  if (!written.length) {
    console.log('\nNo engagement data to export for this campaign.');
    return;
  }
  console.log('\n✓ Exported:');
  for (const file of written) console.log(`  ${file}`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
