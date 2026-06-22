# Constant Contact integration

Create and send email campaigns from `email.html` using the Constant Contact API.

## 1. Add credentials to `.env`

Copy from `env.example` or add:

```env
CONSTANT_CONTACT_CLIENT_ID=your_api_key_from_developer_portal
CONSTANT_CONTACT_CLIENT_SECRET=your_client_secret
CONSTANT_CONTACT_REDIRECT_URI=http://localhost:3456/callback
```

- Get **API Key** and **Client Secret** from [My Applications](https://app.constantcontact.com/pages/dma/portal/).
- In your app settings, add **Redirect URI**: `http://localhost:3456/callback`.

Optional (used when creating the campaign):

```env
CONSTANT_CONTACT_FROM_NAME=TheBoardroom Africa
CONSTANT_CONTACT_FROM_EMAIL=talent@theboardroomafrica.com
CONSTANT_CONTACT_REPLY_TO=talent@theboardroomafrica.com
CONSTANT_CONTACT_SUBJECT=Your subject line
CONSTANT_CONTACT_CAMPAIGN_NAME=Role announcement
```

## 2. Authorize once (get tokens)

```bash
npm run cc-auth
```

- A URL is printed. Open it in your browser, sign in to Constant Contact, and approve the app.
- The script saves tokens to `.constant-contact-tokens.json` (gitignored). You don’t need to run auth again until the refresh token expires (e.g. after 180 days of no use).

## 3. Create a campaign from `email.html`

```bash
npm run cc-campaign
```

This creates a **draft** campaign in Constant Contact using the current `email.html` (with Cloudinary image URLs and `[[trackingImage]]`). You can then open the campaign in Constant Contact to choose lists and send or schedule.

## Files

- `constant-contact-auth.js` – OAuth flow; writes `.constant-contact-tokens.json`.
- `constant-contact-campaign.js` – Creates one campaign from `email.html` using stored tokens.
- `.constant-contact-tokens.json` – Stored tokens (do not commit).
