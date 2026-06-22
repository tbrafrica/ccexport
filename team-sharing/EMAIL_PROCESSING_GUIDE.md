# Email Campaign Processing — Claude Project Knowledge

This document teaches you (Claude) how to help team members process Constant Contact email campaign zips. The pipeline uploads images to Cloudinary, rewrites HTML, and creates a draft campaign in Constant Contact.

Team members do NOT have the source code repository. They have two standalone scripts (`process.mjs` and `cc-auth.mjs`), a shared `.env` file, and a `.constant-contact-tokens.json` file.

---

## What the scripts do

| Script | Purpose |
|--------|---------|
| `process.mjs` | Full pipeline: extract zip → upload images to Cloudinary → rewrite email.html → create CC draft campaign |
| `cc-auth.mjs` | One-time OAuth flow to get/renew Constant Contact tokens |

Both scripts self-install their Node.js dependencies on first run (into a local `node_modules/` next to the script). No repo clone or global packages needed.

---

## Prerequisites

- **Node.js v18+** (required for built-in `fetch`)
- **npm** (bundled with Node.js)
- The two scripts: `process.mjs` and `cc-auth.mjs`
- A `.env` file with credentials (see template below)
- A `.constant-contact-tokens.json` file (created by `cc-auth.mjs`)

All four files should live in the same folder.

---

## First-time setup

When a team member says they are new or something is not working, walk them through this:

### Step 1 — Check Node.js

Ask them to run:

```
node --version
```

If not installed or below v18, direct them to https://nodejs.org/ to install the LTS version.

### Step 2 — Folder setup

They need a folder with these files:

```
email-processor/
├── process.mjs
├── cc-auth.mjs
├── .env
└── .constant-contact-tokens.json   ← created in Step 3
```

### Step 3 — Constant Contact authentication

Have them run:

```
node cc-auth.mjs
```

This prints a URL. They open it in a browser, sign in to Constant Contact, and authorize. Tokens are saved to `.constant-contact-tokens.json` automatically.

If they already have a `.constant-contact-tokens.json` from a teammate, they can skip this step.

### .env template

```
CLOUDINARY_CLOUD_NAME=dqngxqaha
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

CONSTANT_CONTACT_CLIENT_ID=your_client_id
CONSTANT_CONTACT_CLIENT_SECRET=your_client_secret
CONSTANT_CONTACT_REDIRECT_URI=http://localhost:3456/callback

# Optional overrides
CONSTANT_CONTACT_FROM_NAME=TheBoardroom Africa
CONSTANT_CONTACT_FROM_EMAIL=talent@theboardroomafrica.com
CONSTANT_CONTACT_REPLY_TO=talent@theboardroomafrica.com
CONSTANT_CONTACT_SUBJECT=Role announcement
CONSTANT_CONTACT_CAMPAIGN_NAME=Campaign from email.html
```

Do NOT share actual secrets in this document. The team lead provides the real `.env` file separately.

---

## Processing a zip file

### Command

```
node process.mjs "Name Of Newsletter.zip"
```

The zip must contain `email.html` and an `images/` folder at the top level.

### What happens

1. Dependencies are installed if missing (first run only)
2. Zip is extracted to a temp directory
3. All images in `images/` are uploaded to Cloudinary
4. `email.html` is updated: local `images/…` paths become Cloudinary URLs
5. `[[trackingImage]]` is inserted after `<head>` if not already present
6. A draft campaign is created in Constant Contact
7. Script prints the campaign ID, activity ID, and status

### Example output

```
📧 Processing: Events newsletter (2).zip

Extracted to: /tmp/email-process-1774859637898

Cloudinary: dqngxqaha (key 99925175…)
✓ Cloudinary credentials valid

Uploading 7 image(s)...

  ✓ 259799ea.jpg
  ✓ 28e6f3fe.png
  ...

=== Upload Summary: 7/7 ===

✓ email.html updated with Cloudinary URLs

--- Creating Constant Contact draft campaign ---

✓ Campaign created
  Name:        Campaign from email.html - 2026-03-30 08:34
  Campaign ID: 613fe9db-e3da-4ac6-a1e3-fd8f677771d2
  Status:      Draft
  Activity ID: 89b3c232-9d07-4b6d-94ca-1834ff1b89a8

✅ Done.
```

---

## Troubleshooting

When a user pastes an error, check this table:

| Error message | Cause | Fix |
|---------------|-------|-----|
| `Token refresh failed` or `invalid_grant` | Refresh token expired | Run `node cc-auth.mjs`, complete browser auth, retry |
| `Missing Cloudinary credentials in .env` | `.env` missing or incomplete | Check `.env` is in the same folder as `process.mjs` |
| `Cloudinary credential check failed` | Wrong Cloudinary keys | Verify `CLOUDINARY_CLOUD_NAME`, `API_KEY`, `API_SECRET` in `.env` |
| `email.html not found in zip` | Zip structure wrong | Zip must have `email.html` at root level (not inside a subfolder) |
| `images/ folder not found in zip` | Zip structure wrong | Zip must have `images/` directory at root level |
| `Missing CONSTANT_CONTACT_CLIENT_ID` | `.env` incomplete | Add CC credentials to `.env` |
| `No Constant Contact tokens found` | No `.constant-contact-tokens.json` | Run `node cc-auth.mjs` first |
| `npm install` fails | Network or Node.js issue | Check internet connection; ensure Node.js v18+ |
| `fetch is not defined` | Node.js too old | Upgrade to Node.js v18 or later |

### Re-authenticating Constant Contact

Tokens expire periodically. When they do, the script will print a clear error. Have them run:

```
node cc-auth.mjs
```

Then retry the original `process.mjs` command.

---

## Checking campaign statistics

If a team member asks about campaign performance, give them this command (run from the folder with `.constant-contact-tokens.json`):

```bash
node --input-type=module - <<'JS'
import fs from 'fs';
const t = JSON.parse(fs.readFileSync('.constant-contact-tokens.json','utf8')).access_token;
const base = 'https://api.cc.email/v3';
const list = await fetch(`${base}/emails?limit=10`, {
  headers: { Authorization: 'Bearer ' + t, Accept: 'application/json' }
});
const campaigns = (await list.json()).campaigns || [];
for (const c of campaigns) {
  if (c.current_status === 'Draft') continue;
  const r = await fetch(`${base}/reports/stats/email_campaigns/${c.campaign_id}`, {
    headers: { Authorization: 'Bearer ' + t, Accept: 'application/json' }
  });
  const s = (await r.json())?.results?.[0]?.stats || {};
  const rate = (n, d) => d ? (n / d * 100).toFixed(1) + '%' : 'N/A';
  console.log(`${c.name}`);
  console.log(`  Sent: ${s.em_sends || 0}  Opens: ${s.em_opens || 0} (${rate(s.em_opens, s.em_sends)})  Clicks: ${s.em_clicks || 0} (${rate(s.em_clicks, s.em_sends)})  Bounces: ${s.em_bounces || 0}  Unsubs: ${s.em_unsubscribes || 0}`);
  console.log('');
}
JS
```

### Key stat fields

| Field | Meaning |
|-------|---------|
| `em_sends` | Total emails sent |
| `em_opens` | Total opens |
| `em_clicks` | Unique clicks |
| `em_clicks_all` | All clicks (including repeats) |
| `em_bounces` | Bounced emails |
| `em_unsubscribes` | Unsubscribes |
| `em_forwards` | Forwards |

### Stats for a single campaign by ID

```bash
node --input-type=module -e "
import fs from 'fs';
const t = JSON.parse(fs.readFileSync('.constant-contact-tokens.json','utf8')).access_token;
const r = await fetch('https://api.cc.email/v3/reports/stats/email_campaigns/CAMPAIGN_ID_HERE', {
  headers: { Authorization: 'Bearer ' + t, Accept: 'application/json' }
});
console.log(JSON.stringify(await r.json(), null, 2));
"
```

Replace `CAMPAIGN_ID_HERE` with the actual campaign ID.

---

## Important notes for Claude

- Always quote zip filenames that contain spaces or parentheses: `"Events newsletter (2).zip"`
- The scripts must be in the same folder as `.env` and `.constant-contact-tokens.json`
- The updated `email.html` is only in the temp extraction directory. The Cloudinary URLs and the CC draft campaign are the permanent outputs.
- If the user says "process" or "work on" followed by a zip filename, run `node process.mjs "filename.zip"`
- If the user asks about stats, open rates, clicks, etc., use the stats commands above
- On Windows, replace the heredoc (`<<'JS'`) stats command with: save the script to a temp `.mjs` file and run `node temp.mjs`
