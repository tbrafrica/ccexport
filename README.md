# Email template processor

One command: upload images, update `email.html`, and create a draft campaign in **Brevo** (default).

## Main flow

**Option A – From a folder** that has `images/` and `email.html`:

```bash
npm run process
```

**Option B – From a zip file** that contains `email.html` and `images/` at the top level:

```bash
npm run process -- "path/to/your.zip"
```

Example:

```bash
npm run process -- "EMERGE Pulse - Newsletters .zip"
```

The zip is extracted to a temp directory, then the same pipeline runs (upload → update HTML → create Brevo draft). Your project’s `.env` is copied into the extracted folder so the Brevo step works.

This will:

1. Upload all images in `images/` to Cloudinary  
2. Replace every `images/...` reference in `email.html` with the Cloudinary URLs  
3. Create a draft email campaign in **Brevo** from the updated `email.html` (campaign name includes a timestamp to avoid conflicts)  

For **Constant Contact** instead, pass `--constant-contact` or `--cc` (adds `[[trackingImage]]` and uses CC OAuth tokens).

## Setup

1. **Dependencies**

   ```bash
   npm install
   ```

2. **Cloudinary credentials** (for `npm run process`)

   In this folder, create a `.env` file (see `env.example`):

   ```
   CLOUDINARY_CLOUD_NAME=your_cloud_name
   CLOUDINARY_API_KEY=your_api_key
   CLOUDINARY_API_SECRET=your_api_secret
   ```

   Get these from the [Cloudinary console](https://cloudinary.com/console).

3. **Brevo (default for step 3 of the pipeline)**

   Add `BREVO_API_KEY` to `.env` (Brevo → Settings → SMTP & API → API Keys).  
   Optional: `BREVO_FROM_NAME`, `BREVO_FROM_EMAIL`, `BREVO_REPLY_TO`, `BREVO_SUBJECT`.  
   After that, `npm run process` creates a Brevo draft automatically.

4. **Constant Contact (optional — use `--cc` flag)**

   - Add Constant Contact keys to `.env`: `CONSTANT_CONTACT_CLIENT_ID`, `CONSTANT_CONTACT_CLIENT_SECRET`, `CONSTANT_CONTACT_REDIRECT_URI`, and optional from/reply/subject/campaign name.  
   - One-time OAuth: run `npm run cc-auth`, open the URL, sign in, and authorize. Tokens are saved in `.constant-contact-tokens.json`.  
   - After that, `npm run process -- "file.zip" --cc` will create the CC campaign. If credentials or tokens are missing, the pipeline still completes Cloudinary + email.html and skips CC.

5. **Optional – use from any folder**

   - Install globally: `npm install -g .`  
   - Configure once: `npm run setup` (or `process-email-setup`), then use `process-email` in any folder that has `images/` and `email.html`.  
   - Cloudinary credentials are stored in `~/.cloudinary-email-processor/config.json`. Constant Contact uses `.env` and `.constant-contact-tokens.json` in each folder (or the folder where you run the command).

## Deploy on Netlify

You can host the **web UI** on Netlify so you can process zips from the browser without running the server locally.

1. **Connect the repo** to Netlify (GitHub/GitLab/Bitbucket or drag-and-drop).
2. **Build settings** are in `netlify.toml`:
   - Publish: `public`
   - Functions: `netlify/functions`
   - No build command needed unless you add one.
3. **Environment variables** (Site settings → Environment variables): set the same as in `.env`:
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
   - `CONSTANT_CONTACT_CLIENT_ID`, `CONSTANT_CONTACT_CLIENT_SECRET`, and optional from/reply/subject/campaign name
   - For Constant Contact campaign creation you also need tokens: run `npm run cc-auth` once locally, then add `CONSTANT_CONTACT_ACCESS_TOKEN` and `CONSTANT_CONTACT_REFRESH_TOKEN` in Netlify (copy from `.constant-contact-tokens.json`). If these are not set, the pipeline still runs but skips creating the campaign.
4. **Limits**: The serverless function has a **60s timeout**. Small zips usually finish in time; very large zips may hit the limit. Request body size is 6MB by default (configurable on paid plans).

After deploy, open your site URL and use the “Process email zip” form as usual.

## Web UI (local)

Run a local server and process a zip from the browser:

```bash
npm run serve
```

Open **http://localhost:3333**, upload a zip that contains `email.html` and `images/`, and click **Process**. The same pipeline runs (Cloudinary → email.html → Brevo).

## Other commands

| Command            | Purpose                                      |
|--------------------|----------------------------------------------|
| `npm run process`  | Upload images, update HTML, create Brevo draft |
| `npm run serve`    | Start web UI for zip upload                  |
| `npm run setup`    | Save Cloudinary credentials globally         |
| `npm run brevo-campaign` | Brevo: create campaign from `email.html` |
| `npm run cc-auth`  | Constant Contact: one-time OAuth             |
| `npm run cc-campaign` | Constant Contact: create campaign from `email.html` |

Constant Contact usage: see [CONSTANT_CONTACT.md](CONSTANT_CONTACT.md).

## Project layout

- **scripts/** — `process-email.js`, `brevo-campaign.js`, `setup.js`, `constant-contact-auth.js`, `constant-contact-campaign.js`
- **email.html** — Your template (lives in the folder you run the pipeline from; use `images/` there too)
- **.env**, **env.example** — Credentials (see Setup)
- **.constant-contact-tokens.json** — Created after `npm run cc-auth` (gitignored)

## Requirements

- Node.js (with `npm`)  
- **Folder** must contain `images/` and `email.html`, **or**  
- **Zip file** must contain `email.html` and `images/` at the top level (e.g. `email.html`, `images/photo.jpg`, …)  

No Python or other runtime required.
