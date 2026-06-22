---
name: process-email-campaign
description: >-
  Process email campaigns from zip files: upload images to Cloudinary, update
  HTML, and create draft campaigns in Brevo (default). Use Constant Contact only
  when the user explicitly asks. Re-authenticate CC when tokens expire. Use when
  the user asks to process a zip, work on an email, or check campaign stats.
---

# Process Email Campaign

End-to-end workflow for turning an email export (zip) into a draft campaign
with Cloudinary-hosted images.

**Default platform: Brevo.** Use Constant Contact only when the user explicitly
requests it (e.g. "Constant Contact", "CC", `--constant-contact`).

## Project layout

```
Role Announcement Email/
├── scripts/
│   ├── process-email.js              # Main pipeline (Brevo by default)
│   ├── brevo-campaign.js             # Brevo draft creation
│   ├── constant-contact-campaign.js  # CC draft creation (opt-in)
│   └── constant-contact-auth.js      # CC OAuth flow
├── .env                              # Cloudinary + Brevo + CC credentials
├── .constant-contact-tokens.json     # CC OAuth tokens (gitignored)
├── package.json                      # npm scripts
└── *.zip                             # Email exports to process
```

## 1. Processing a zip file (Brevo — default)

Run from the project root:

```bash
npm run process -- "Name Of Email.zip"
```

Pipeline steps:
1. Extract zip to temp dir
2. Upload all `images/` to Cloudinary (`role-announcement-email/` folder)
3. Replace `images/…` paths in `email.html` with Cloudinary URLs
4. Create a draft campaign in **Brevo** (no `[[trackingImage]]`)

Campaign name is derived from the zip filename plus a timestamp.

### Per-campaign overrides

Pass sender/subject via env vars when the user specifies them:

```bash
BREVO_FROM_NAME="EMERGE" \
BREVO_FROM_EMAIL="info@emergeleaders.com" \
BREVO_REPLY_TO="info@emergeleaders.com" \
BREVO_SUBJECT="Pulse: The Week in EMERGE." \
npm run process -- "EMERGE Pulse - Newsletters (8).zip"
```

Default Brevo sender (when not explicitly provided per run):

- Campaign name contains **EMERGE** → `EMERGE` / `info@emergeleaders.com`
- Otherwise → `TheBoardroom Africa` / `community@theboardroomafrica.com`

If a sender email is provided but not verified in Brevo, the same auto-selection applies.

### Constant Contact (explicit opt-in only)

```bash
npm run process -- "Name Of Email.zip" --constant-contact
# or
npm run process -- "Name Of Email.zip" --cc
```

CC pipeline inserts `[[trackingImage]]` after `<head>` if missing.

**Important:** The updated `email.html` lives only in the temp extract dir
and is not saved back next to the zip. Cloudinary URLs and the draft campaign
are the persistent outputs.

### Expected output

On success the script prints:
- Upload count and Cloudinary URLs for each image
- Campaign name, campaign ID, and status (`Draft`)

### Quoting filenames

Zip names with spaces or parentheses must be quoted:

```bash
npm run process -- "Events newsletter (2).zip"
```

## 2. Brevo sender auto-selection

When `BREVO_FROM_EMAIL` is not set for a run, or the requested email is not
verified in Brevo, the sender is chosen from the campaign/zip name:

| Condition | Sender |
|-----------|--------|
| Name contains `EMERGE` (case-insensitive) | EMERGE \<info@emergeleaders.com\> |
| Otherwise | TheBoardroom Africa \<community@theboardroomafrica.com\> |

Override per run when needed:

```bash
BREVO_FROM_EMAIL="info@emergeleaders.com" BREVO_FROM_NAME="EMERGE" npm run process -- "file.zip"
```

### Verified senders

If campaign creation fails with `Sender is invalid / inactive`, list senders:

```bash
node --input-type=module - <<'JS'
import dotenv from 'dotenv';
dotenv.config();
const res = await fetch('https://api.brevo.com/v3/senders', {
  headers: { 'api-key': process.env.BREVO_API_KEY.trim(), Accept: 'application/json' },
});
console.log(await res.json());
JS
```

Use a verified sender email in `BREVO_FROM_EMAIL` for that run.

## 3. Handling Constant Contact auth failures

If the user explicitly requested CC and the pipeline fails with `invalid_grant`
or `Refresh failed`, the refresh token has expired. Fix it by re-running OAuth:

```bash
npm run cc-auth
```

This starts a local server on port 3456. The user must open the printed URL
in a browser, sign in, and authorize. Tokens are saved to
`.constant-contact-tokens.json`. Then re-run the pipeline with `--cc`.

**Do not attempt to fix token errors programmatically.** Tell the user to run
`npm run cc-auth` and complete the browser flow, then retry.

## 4. Fetching campaign statistics (Constant Contact)

Use the Constant Contact V3 reporting API with the stored access token.

### Refresh the token first (if needed)

```js
import fs from 'fs';
import dotenv from 'dotenv';
dotenv.config();

const TOKENS_FILE = '.constant-contact-tokens.json';
const TOKEN_URL = 'https://authz.constantcontact.com/oauth2/default/v1/token';
const clientId = process.env.CONSTANT_CONTACT_CLIENT_ID.trim();
const clientSecret = process.env.CONSTANT_CONTACT_CLIENT_SECRET.trim();

const t = JSON.parse(fs.readFileSync(TOKENS_FILE, 'utf8'));
if (t.expires_at < Date.now() + 300000) {
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const r = await fetch(
    `${TOKEN_URL}?refresh_token=${encodeURIComponent(t.refresh_token)}&grant_type=refresh_token`,
    { method: 'POST', headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      Authorization: 'Basic ' + basic,
    }}
  );
  const d = await r.json();
  const next = {
    access_token: d.access_token,
    refresh_token: d.refresh_token || t.refresh_token,
    expires_at: Date.now() + (d.expires_in || 86400) * 1000,
  };
  fs.writeFileSync(TOKENS_FILE, JSON.stringify(next, null, 2));
}
```

### List campaigns

```
GET https://api.cc.email/v3/emails?limit=50
Authorization: Bearer {access_token}
```

### Get stats for a campaign

```
GET https://api.cc.email/v3/reports/stats/email_campaigns/{campaign_id}
Authorization: Bearer {access_token}
```

## 5. Environment variables

Required in `.env`:

| Variable | Purpose |
|----------|---------|
| `CLOUDINARY_CLOUD_NAME` | Cloudinary account |
| `CLOUDINARY_API_KEY` | Cloudinary key |
| `CLOUDINARY_API_SECRET` | Cloudinary secret |
| `BREVO_API_KEY` | Brevo API key (default pipeline) |

Optional Brevo overrides: `BREVO_FROM_NAME`, `BREVO_FROM_EMAIL`,
`BREVO_REPLY_TO`, `BREVO_SUBJECT`, `BREVO_CAMPAIGN_NAME`.

Constant Contact (only when using `--cc`): `CONSTANT_CONTACT_CLIENT_ID`,
`CONSTANT_CONTACT_CLIENT_SECRET`, `CONSTANT_CONTACT_REDIRECT_URI`, plus optional
from/reply/subject/campaign name overrides.

## 6. Troubleshooting

| Symptom | Fix |
|---------|-----|
| `Sender is invalid / inactive` (Brevo) | Use a verified sender from `/v3/senders` |
| `invalid_grant` / refresh failed (CC) | Run `npm run cc-auth`, complete browser flow, retry with `--cc` |
| `email.html not found` | Zip must contain `email.html` at top level |
| `Images directory not found` | Zip must contain `images/` folder at top level |
| `Credential validation failed` | Check `.env` Cloudinary values |

## 7. npm scripts reference

| Script | Command |
|--------|---------|
| `npm run process -- "file.zip"` | Full pipeline → **Brevo** (default) |
| `npm run process -- "file.zip" --cc` | Full pipeline → Constant Contact |
| `npm run brevo-campaign` | Create Brevo campaign from local `email.html` |
| `npm run cc-auth` | One-time Constant Contact OAuth |
| `npm run cc-campaign` | Create CC campaign from local `email.html` |
| `npm run serve` | Local web UI on port 3333 |
| `npm run setup` | Save Cloudinary creds globally |
