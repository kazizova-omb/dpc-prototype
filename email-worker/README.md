# DPC form emails via Resend (Cloudflare Worker)

The website is a **static** site (GitHub Pages), so it can't hold a secret API
key or call Resend directly. This tiny Cloudflare Worker sits in between: the
forms POST to it, and it sends the emails through Resend with the key kept
server-side.

On each submission it sends **two** emails:

1. **Internal** → `sales@doubleportionusa.com` ("New quote request / contact message"), with `reply_to` set to the customer so you can reply directly.
2. **Confirmation** → the customer ("We received your request").

---

## One-time setup

### 1. Resend (you do this — needs your login)

1. Sign up at <https://resend.com>.
2. **Add & verify the domain** `doubleportionusa.com`: Resend shows DNS records
   (SPF, DKIM, and ideally DMARC) — add them wherever the domain's DNS is
   managed. This is required to send *from* `sales@doubleportionusa.com` and to
   stay out of spam.
   - Want to test before DNS is ready? Use `onboarding@resend.dev` as
     `FROM_EMAIL` — but Resend will only deliver to your own account email.
3. Create an **API key** (API Keys → Create). Copy it.

### 2. Cloudflare Worker (you do this — needs your login)

1. Sign up / log in at <https://dash.cloudflare.com> → **Workers & Pages** →
   **Create** → **Worker**. Give it a name (e.g. `dpc-email`) → Deploy.
2. Open the Worker → **Edit code**, paste the contents of [`worker.js`](worker.js),
   and **Deploy**.
3. Worker → **Settings → Variables and Secrets** → add:
   | Name | Type | Value |
   |------|------|-------|
   | `RESEND_API_KEY` | Secret | *(the key from Resend)* |
   | `FROM_EMAIL` | Text | `Double Portion Commerce <sales@doubleportionusa.com>` |
   | `TO_EMAIL` | Text | `sales@doubleportionusa.com` |
   | `ALLOW_ORIGIN` | Text | `https://kazizova-omb.github.io` |
4. Copy the Worker's URL (looks like `https://dpc-email.<subdomain>.workers.dev`).

### 3. Turn it on in the site (I can do this once you have the URL)

In [`assets/quote-cart.js`](../assets/quote-cart.js), set:

```js
const FORM_ENDPOINT = 'https://dpc-email.<subdomain>.workers.dev';
```

Leave it as `''` and the forms stay in prototype/demo mode (an alert, no email).
Once the URL is set and pushed, the live forms send real emails.

---

## Test

1. Set `FORM_ENDPOINT`, push to `main`, wait ~1 min for GitHub Pages.
2. Submit the contact form with **your own** email.
3. Check: internal email at `sales@…` and a confirmation in your inbox.
4. If nothing arrives → Cloudflare → Worker → **Logs** shows the Resend error
   (usually an unverified domain or a bad key).

## Later (proper version)

When you move to a database, swap this Worker for a **Supabase Edge Function**
that stores the submission (and uploaded artwork) *and* sends the email, or
handle it in WordPress server-side. The form payload stays the same, so only the
endpoint changes.
