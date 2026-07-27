/*
 * Double Portion Commerce - form email Worker (Cloudflare Workers)
 * ---------------------------------------------------------------
 * Receives a POST from the website's quote/contact forms and sends email
 * through Resend. The Resend API key stays here on the server (never in the
 * browser). See README.md in this folder for the full setup.
 *
 * Environment variables (Cloudflare dashboard -> Worker -> Settings -> Variables):
 *   RESEND_API_KEY  (secret)  - from resend.com -> API Keys
 *   FROM_EMAIL                - e.g. "Double Portion Commerce <sales@doubleportionusa.com>"
 *                               (the domain must be verified in Resend)
 *   TO_EMAIL                  - internal inbox, e.g. "sales@doubleportionusa.com"
 *   ALLOW_ORIGIN              - your site origin, e.g. "https://kazizova-omb.github.io"
 *                               (comma-separated for several; "*" only while testing)
 *
 * EMAIL MARKUP NOTE: mail clients are not browsers. Everything below uses
 * table layout + inline styles + web-safe fonts on purpose. Do not "modernise"
 * it with flexbox/grid - Outlook and Gmail will break it. The one <style> block
 * in the head is progressive enhancement only (mobile widths + dark mode);
 * every rule there has an inline fallback, so stripping it changes nothing.
 */

/* ---------- brand tokens (mirrors assets/styles.css) ---------- */
const C = {
  green: '#2D5F3F',
  greenSoft: '#E8EFE9',
  gold: '#C9A961',
  ink: '#1A1A1A',
  body: '#4A4A4A',
  muted: '#6B6B6B',
  faint: '#9A9A9A',
  border: '#E4E2DC',
  pageBg: '#F1F0EC',
  white: '#FFFFFF',
};
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const SERIF = "Georgia,'Times New Roman',Times,serif";

/* The logo mark, served by this Worker at /logo.png so the emails never depend
 * on where the website happens to be hosted. Mail clients cannot render data:
 * URIs (Gmail strips them), so the image needs a real URL - and this one stays
 * valid even after the site moves to its own domain. The wordmark beside it is
 * live text, so the branding still reads if a client blocks images. */
const LOGO_PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAHgAAAB4BAMAAADLSivhAAAAMFBMVEUBAQEMFzoJDiUPECAAAGANGUCqqlV2dixlBQX//39sY2MAAP+qVVX//////wD/AABHfrRCAAAAEHRSTlMC+6RZAv4DAwMCBAEDAQEB8bxfuAAABJBJREFUeNqlWb1u3EYQ/nbJQIKDk3hSlcI6XuA6pqXKTcDCD+BHUICUCeA3sB4gD+Emb2EgLNKHcS+JUlJavJXkJE7AnxS7Qy55u0uuNI0IkR/n55uZHc4xaHKCLalz2IVp12thfGK5sL2Aa08lxifa8uogmdRsVizl4NwNfrIDl3tHudNsp7RXiQv8d+SGX8UuzRNg3MaOgPH9KdtXuVVzs54CXzuSxCwnZU8h//HMDwzg+JKu9gtvMII9o9vzeK43RMV1MdD8yvBwlX3582sAwKv3o+TVDWeYK4TeaGAeu5KSAYxqYqn+1wc/bJ9nEyqXqiiuj8a2MhbNMFlWpHq0Vz0v2uUhALTRSHXAdmdV5JN/ANzLkt/97FvPh2+AWgxVz/O5c3U54NqiOTQ0ohiAVH3vNrsyNQMArSzegdnDYhnWxKpLKX5DdCm2JgNWX2woB5uEVPP50T6/VRd/kNdtooNTF/iuUegmThWg8OCZ0HcZ6qiHzUySRvrdJkpp65Vhv0XktcTFPmBcdQzHXZ7MBivDI+B1lycD8Hp5aEd/IDffAgCSEZgJfJvYsyWmkEVElg5+BvxaTKkuVLyDEfgjUAWORCWGGZE1DljriBkx3NjAznZADEcqYj5gCbpXJhSeYLKbeTbA/mECc0/wF9LptFYv8QJ/jgFAZDT7eIGRq/RQ4eYzmu620zkAiJRbmq75HbUeMZHZzK4cTCfElQ184gALaUFgA68vDuwR67LVDGYJWuO48U5q3nGZ/SzrT7OBfCf/vIwcmj8CaEPbbB8giyaSpP3JxpX3pG9qGMlDwF3UuX0weGO4sTNIP27Pr1PDjX8HR+pDzKaRUfiCw954f83VY6nCX9Pgd5Od2AE2RTt4dIYxecDCs4eNjjJPzW9VdQgAyPnM5qXkbDC2mc222q4Gh0wAwBn36Z3AJ+1bmZ05zD61tBhExJhftAO9hTI4NBs2DI2iuZVBd2jOLfFiHd0OzZFlNKjVSyI/nwP10lRYwL0Is8soFM25X3rGyuVAZRufGJwGVgulvpU54qW5oXe2ygLuO8OhUObXXmDeHXUq2BaejXytyPbu68jMc2WgiguKOLnsEW25dmJ5z5jL7KHmF13EJWO1uyQHmrn8fkgF0KSUMOG89KTl0C8A4oxqztGGIsNiKSar+UTrDcM0BJBih+9Ru8wpzxbal3ucqW0Cu6tor0Bf7MGR0BZau1+J7mZobwZygmw3osO2OfBfb/U2OOzQFxgutWQInxf9SDWd2+8HaRIUGhMexw0vAHzjXDhYiWc3veKF5ynJSgCQKzH86QeWWFlZYVt5gXkJAIGsrEo4D/eR42x1E2pGc+tkUI1DzparMkcF4IXS+NQZ3HCjT1Snw6oEz50zyYDr78cb7Kf2gcaW7Mf7WoJ7TkPry36lAXfAxnK8/ESXezPnsEWOxQ/AydfLy+6dXN+FjJuBUVIaz8O69J4As86no0eMj/v5Q8Hh1pLSA1xtLTjngsOUrQq/8VpT+6EsH/KrUZgCbHU+byO8pfT3g3OUU2W/sfBzgenf6Gxyi0eA7fI/3ZhCDa+7DU0AAAAASUVORK5CYII=';

function logoResponse() {
  const bin = atob(LOGO_PNG_B64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Response(bytes, {
    headers: {
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const nl2br = (s) => esc(s).replace(/\n/g, '<br>');
const has = (v) => v !== undefined && v !== null && String(v).trim() !== '';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

function fmtDate(d) {
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/* "2026-10-15" -> "October 15, 2026" (falls back to the raw value). */
function fmtDateStr(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim());
  if (!m) return s;
  return `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
}

function fmtBytes(n) {
  const b = Number(n);
  if (!isFinite(b) || b <= 0) return '';
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

/* Attachments arrive as [{ filename, size, content }] where content is base64
 * (no data: prefix). Anything without content is listed but not attached. */
function cleanAttachments(d) {
  const list = Array.isArray(d.attachments) ? d.attachments : [];
  return list.filter((a) => a && a.filename).slice(0, 5);
}

function fmtMoney(v) {
  const s = String(v ?? '').replace(/[^0-9.]/g, '');
  if (!s) return '';
  const n = Number(s);
  if (!isFinite(n)) return String(v);
  return '$' + n.toLocaleString('en-US');
}

/* Human-friendly reference shown in both emails. Derived from the timestamp -
 * not a sequential database id; that arrives when submissions are stored. */
function requestId(now) {
  const n = String(Math.floor(now.getTime() / 1000) % 10000).padStart(4, '0');
  return `DPC-${now.getUTCFullYear()}-${n}`;
}

/* ---------- small markup helpers ---------- */

function button(href, label) {
  return `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;">
    <tr><td align="center" bgcolor="${C.green}" style="border-radius:6px;">
      <a href="${href}" style="display:inline-block;padding:14px 30px;font-family:${SANS};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:6px;">${label} &nbsp;&rarr;</a>
    </td></tr>
  </table>`;
}

/* Section heading: small green uppercase label above a block. */
function heading(text) {
  return `<p style="margin:0 0 14px;font-family:${SANS};font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${C.green};">${esc(text)}</p>`;
}

/* One label/value line inside a bordered panel. */
function row(label, value, opts) {
  opts = opts || {};
  if (!has(value) && !opts.always) return '';
  const v = opts.raw ? value : esc(value);
  return `
  <tr>
    <td style="padding:9px 16px 9px 0;border-bottom:1px solid ${C.border};font-family:${SANS};font-size:13px;color:${C.muted};width:42%;vertical-align:top;">${esc(label)}</td>
    <td style="padding:9px 0;border-bottom:1px solid ${C.border};font-family:${SANS};font-size:14px;color:${C.ink};font-weight:600;vertical-align:top;">${v}</td>
  </tr>`;
}

function panel(inner, bg) {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
         style="background:${bg || C.white};border:1px solid ${C.border};border-radius:10px;margin:0 0 26px;">
    <tr><td style="padding:20px 22px;">${inner}</td></tr>
  </table>`;
}

function paragraph(text, opts) {
  opts = opts || {};
  return `<p style="margin:0 0 14px;font-family:${SANS};font-size:${opts.size || 15}px;line-height:1.6;color:${opts.color || C.body};${opts.align ? `text-align:${opts.align};` : ''}">${opts.raw ? text : esc(text)}</p>`;
}

/* ---------- page shell ---------- */

function layout({ preheader, centerLogo, content, logoUrl }) {
  // translate="no" + .notranslate keep Gmail's auto-translate from turning the
  // company name into "Double Serving" and friends. A brand name is a proper
  // noun, not copy.
  const wordmark = `
    <div translate="no" class="notranslate" style="font-family:${SERIF};font-size:19px;font-weight:700;letter-spacing:0.09em;color:${C.ink};line-height:1.2;white-space:nowrap;">DOUBLE PORTION</div>
    <div translate="no" class="notranslate" style="font-family:${SANS};font-size:10px;font-weight:600;letter-spacing:0.28em;color:${C.muted};margin-top:3px;">COMMERCE</div>`;

  // alt="" on purpose: the wordmark next to it already carries the name, so a
  // blocked image leaves no gap in the branding and no duplicated text.
  const logo = `
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="${centerLogo ? 'margin:0 auto;' : ''}">
      <tr>
        ${logoUrl ? `<td style="padding-right:13px;vertical-align:middle;line-height:0;">
          <img src="${logoUrl}" width="42" height="42" alt="" style="display:block;border:0;outline:none;text-decoration:none;width:42px;height:42px;">
        </td>` : ''}
        <td style="vertical-align:middle;">${wordmark}</td>
      </tr>
    </table>`;

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<style>
  /* Progressive enhancement only - every rule here has an inline fallback, so
     clients that strip <style> (Outlook, some webmail) still render correctly. */
  .dpc-card { width: 600px; }
  @media only screen and (max-width: 620px) {
    .dpc-card, .dpc-sheet { width: 100% !important; }
    .dpc-pad { padding-left: 20px !important; padding-right: 20px !important; }
    .dpc-h1 { font-size: 24px !important; }
  }
  /* Dark mode: the page darkens, but the card stays light on purpose. The logo
     mark and brand green are dark-on-light artwork - inverting them turns the
     mark invisible and the green muddy, so we keep the card as designed and let
     it read as a sheet of paper on a dark desk. */
  @media (prefers-color-scheme: dark) {
    .dpc-body, .dpc-bg { background: #14150F !important; }
    .dpc-footer-text, .dpc-footer-text a { color: #8A8A82 !important; }
  }
  [data-ogsc] .dpc-body, [data-ogsc] .dpc-bg { background: #14150F !important; }
  [data-ogsc] .dpc-footer-text, [data-ogsc] .dpc-footer-text a { color: #8A8A82 !important; }
</style></head>
<body class="dpc-body" style="margin:0;padding:0;background:${C.pageBg};">
<div style="display:none;font-size:1px;color:${C.pageBg};line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${esc(preheader || '')}</div>
<table role="presentation" class="dpc-bg" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.pageBg};">
  <tr><td align="center" style="padding:28px 12px;">
    <table role="presentation" class="dpc-card" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:100%;">
      <tr>
        <!-- Width lives on this cell and padding on the one inside it. Putting
             both on the same cell makes the card 600px + padding, and if a
             client rebuilds the table (Gmail's translated view does) the number
             it keeps must be the final width, not the content width. -->
        <td class="dpc-sheet" width="600" bgcolor="${C.white}"
            style="width:600px;background:${C.white};border:1px solid ${C.border};border-radius:14px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td class="dpc-pad" align="${centerLogo ? 'center' : 'left'}" style="padding:30px 34px 34px;">
                ${logo}
                <div style="height:26px;line-height:26px;font-size:0;">&nbsp;</div>
                <div style="text-align:left;">${content}</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    <table role="presentation" class="dpc-card" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:100%;">
      <tr><td align="center" style="padding:20px 24px 6px;">
        <p class="dpc-footer-text" style="margin:0;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.faint};">
          <span translate="no" class="notranslate">Double Portion Commerce</span> &mdash; merchandise solutions designed around your goals.<br>
          <a href="mailto:sales@doubleportionusa.com" style="color:${C.faint};">sales@doubleportionusa.com</a> &nbsp;&middot;&nbsp; 423-243-0008
        </p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}

/* ---------- internal: quote request ---------- */

/* Describes the artwork state for the overview panel. Distinguishes "attached
 * to this email" from "the requester said they have artwork but nothing came
 * through" - so nobody goes looking for a file that never arrived. */
function artworkSummary(d) {
  const files = cleanAttachments(d);
  if (files.length) {
    return files.map((f) =>
      `<span style="color:${C.green};">&#128206;</span> ${esc(f.filename)}` +
      (f.size ? ` <span style="color:${C.muted};font-weight:400;">(${esc(fmtBytes(f.size))})</span>` : '') +
      (f.content ? '' : ` <span style="color:#B4462F;font-weight:400;">- too large to attach, ask the requester to send it</span>`)
    ).join('<br>');
  }
  return d.hasLogo
    ? `<span style="color:#B4462F;">Requester selected a file, but it did not reach us</span>`
    : 'Not provided';
}

function quoteInternalHtml(d, meta) {
  const cart = Array.isArray(d.cart) ? d.cart : [];
  const addrFull = [d.addrStreet, d.addrStreet2, d.addrCity,
    [d.addrState || d.addrProvince, d.addrZip].filter(has).join(' '), d.addrCountry]
    .filter(has).map(esc).join('<br>');
  const addrShort = [d.addrCity, d.addrState || d.addrProvince].filter(has).map(esc).join(', ');

  const cartRows = cart.length
    ? cart.map((i, n) => `
      <tr>
        <td style="padding:11px 8px 11px 0;border-bottom:1px solid ${C.border};font-family:${SANS};font-size:13px;color:${C.faint};vertical-align:top;width:22px;">${n + 1}</td>
        <td style="padding:11px 8px 11px 0;border-bottom:1px solid ${C.border};font-family:${SANS};font-size:14px;color:${C.ink};font-weight:600;vertical-align:top;">
          ${esc(i.name)}${i.custom ? `<span style="display:inline-block;margin-left:6px;padding:1px 7px;background:${C.greenSoft};color:${C.green};border-radius:20px;font-size:11px;font-weight:600;">custom</span>` : ''}
        </td>
        <td style="padding:11px 8px;border-bottom:1px solid ${C.border};font-family:${SANS};font-size:14px;color:${C.body};vertical-align:top;white-space:nowrap;">${has(i.quantity) ? esc(i.quantity) : '&mdash;'}</td>
        <td align="right" style="padding:11px 0 11px 8px;border-bottom:1px solid ${C.border};font-family:${SANS};font-size:14px;color:${C.ink};vertical-align:top;white-space:nowrap;">${has(i.budget) ? fmtMoney(i.budget) : '&mdash;'}</td>
      </tr>`).join('')
    : `<tr><td colspan="4" style="padding:12px 0;font-family:${SANS};font-size:14px;color:${C.muted};">No items were saved to the quote cart.</td></tr>`;

  const content = `
    ${heading('New website inquiry')}
    <h1 class="dpc-h1" style="margin:0 0 10px;font-family:${SERIF};font-size:29px;line-height:1.25;color:${C.ink};font-weight:700;">New quote request received</h1>
    ${paragraph('A new project inquiry has been submitted through the website.', { color: C.muted })}

    ${panel(`
      ${heading('Inquiry overview')}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        ${row('Request ID', meta.id, { always: true })}
        ${row('Submitted', meta.date, { always: true })}
        ${row('Required in-hand date', fmtDateStr(d.inHandDate))}
        ${row('Project budget', fmtMoney(d.totalBudget) || d.totalBudget)}
        ${row('Shipping destination', addrShort)}
        ${row('Artwork', artworkSummary(d), { raw: true, always: true })}
      </table>`, C.pageBg)}

    ${heading('Requester')}
    <p style="margin:0 0 6px;font-family:${SANS};font-size:17px;font-weight:700;color:${C.ink};">${esc(d.fullName)}</p>
    ${has(d.businessTitle) || has(d.orgName) ? `<p style="margin:0 0 10px;font-family:${SANS};font-size:14px;color:${C.muted};">${[d.businessTitle, d.orgName].filter(has).map(esc).join(' &middot; ')}</p>` : ''}
    <p style="margin:0 0 26px;font-family:${SANS};font-size:14px;line-height:1.7;color:${C.body};">
      <a href="mailto:${esc(d.email)}" style="color:${C.green};font-weight:600;">${esc(d.email)}</a>
      ${has(d.phone) ? `<br><a href="tel:${esc(String(d.phone).replace(/[^0-9+]/g, ''))}" style="color:${C.body};text-decoration:none;">${esc(d.phone)}</a>` : ''}
    </p>

    ${heading('Project details')}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 26px;">
      ${row('Products needed', d.productsNeeded)}
      ${row('Quantities', d.quantities)}
      ${row('Customization', d.customization)}
    </table>

    ${has(d.projectStory) ? `${heading('Project story')}${paragraph(nl2br(d.projectStory), { raw: true })}<div style="height:12px;"></div>` : ''}

    ${heading(`Quote cart (${cart.length})`)}
    ${panel(`
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr>
          <td style="padding:0 8px 8px 0;font-family:${SANS};font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:${C.faint};border-bottom:2px solid ${C.border};">#</td>
          <td style="padding:0 8px 8px 0;font-family:${SANS};font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:${C.faint};border-bottom:2px solid ${C.border};">Item</td>
          <td style="padding:0 8px 8px;font-family:${SANS};font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:${C.faint};border-bottom:2px solid ${C.border};">Qty</td>
          <td align="right" style="padding:0 0 8px 8px;font-family:${SANS};font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:${C.faint};border-bottom:2px solid ${C.border};">Item budget</td>
        </tr>
        ${cartRows}
      </table>`)}

    ${addrFull ? `${heading('Shipping destination')}<p style="margin:0 0 26px;font-family:${SANS};font-size:14px;line-height:1.7;color:${C.body};">${addrFull}</p>` : ''}
    ${has(d.additionalNotes) ? `${heading('Additional notes')}${paragraph(nl2br(d.additionalNotes), { raw: true })}<div style="height:12px;"></div>` : ''}

    ${(() => {
      const files = cleanAttachments(d);
      if (!files.length) return '';
      const rows = files.map((f) => `
        <p style="margin:0 0 5px;font-family:${SANS};font-size:14px;color:${C.ink};">
          <span style="color:${C.green};">&#128206;</span> <strong>${esc(f.filename)}</strong>${f.size ? `<span style="color:${C.muted};font-weight:400;">&nbsp;(${esc(fmtBytes(f.size))})</span>` : ''}
          ${f.content ? '' : `<br><span style="font-size:13px;color:#B4462F;">Too large to attach - ask the requester to send it directly.</span>`}
        </p>`).join('');
      const note = files.some((f) => f.content)
        ? `<p style="margin:9px 0 0;font-family:${SANS};font-size:13px;color:${C.muted};">Attached to this email.</p>` : '';
      return `${heading('Artwork')}${panel(rows + note, C.pageBg)}`;
    })()}

    ${button(`mailto:${esc(d.email)}?subject=${encodeURIComponent('Re: your quote request (' + meta.id + ')')}`, 'Reply to requester')}
    <p style="margin:16px 0 0;text-align:center;font-family:${SANS};font-size:12px;color:${C.faint};">Replying to this email also reaches the requester directly.</p>`;

  return layout({ preheader: `${d.fullName || 'A visitor'} requested a quote - ${meta.id}`, content, logoUrl: meta.logoUrl });
}

/* ---------- internal: contact message ---------- */

function contactInternalHtml(d, meta) {
  const content = `
    ${heading('New website inquiry')}
    <h1 class="dpc-h1" style="margin:0 0 10px;font-family:${SERIF};font-size:29px;line-height:1.25;color:${C.ink};font-weight:700;">New contact message</h1>
    ${paragraph('Someone reached out through the contact form.', { color: C.muted })}

    ${panel(`
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        ${row('Request ID', meta.id, { always: true })}
        ${row('Submitted', meta.date, { always: true })}
      </table>`, C.pageBg)}

    ${heading('From')}
    <p style="margin:0 0 6px;font-family:${SANS};font-size:17px;font-weight:700;color:${C.ink};">${esc(d.contactName)}</p>
    <p style="margin:0 0 26px;font-family:${SANS};font-size:14px;color:${C.body};">
      <a href="mailto:${esc(d.contactEmail)}" style="color:${C.green};font-weight:600;">${esc(d.contactEmail)}</a>
    </p>

    ${heading('Message')}
    ${panel(paragraph(nl2br(d.contactMessage), { raw: true }).replace('margin:0 0 14px', 'margin:0'), C.pageBg)}

    ${button(`mailto:${esc(d.contactEmail)}?subject=${encodeURIComponent('Re: your message (' + meta.id + ')')}`, 'Reply to sender')}`;

  return layout({ preheader: `${d.contactName || 'A visitor'} sent a message - ${meta.id}`, content, logoUrl: meta.logoUrl });
}

/* ---------- customer confirmations ---------- */

function badge(text) {
  return `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto 18px;">
    <tr><td style="padding:7px 16px;background:${C.greenSoft};border-radius:30px;font-family:${SANS};font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${C.green};">&#10003; &nbsp;${esc(text)}</td></tr>
  </table>`;
}

function step(n, title, desc) {
  return `
  <tr>
    <td width="34" style="padding:0 14px 18px 0;vertical-align:top;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td align="center" width="30" height="30" style="background:${C.greenSoft};border-radius:15px;font-family:${SANS};font-size:13px;font-weight:700;color:${C.green};">${n}</td>
      </tr></table>
    </td>
    <td style="padding:0 0 18px;vertical-align:top;">
      <p style="margin:0 0 3px;font-family:${SANS};font-size:15px;font-weight:700;color:${C.ink};">${esc(title)}</p>
      <p style="margin:0;font-family:${SANS};font-size:14px;line-height:1.6;color:${C.muted};">${esc(desc)}</p>
    </td>
  </tr>`;
}

function confirmShell({ badgeText, title, lead, meta, summaryRows, steps }) {
  return `
    ${badge(badgeText)}
    <h1 class="dpc-h1" style="margin:0 0 12px;font-family:${SERIF};font-size:29px;line-height:1.25;color:${C.ink};font-weight:700;text-align:center;">${esc(title)}</h1>
    ${paragraph(lead, { align: 'center', color: C.muted })}
    <div style="height:10px;"></div>

    ${panel(`
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        ${row('Reference', meta.id, { always: true })}
        ${row('Received', meta.date, { always: true })}
      </table>`, C.greenSoft)}

    ${heading('What happens next')}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px;">${steps}</table>

    ${summaryRows ? `${heading('Your request')}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 26px;">${summaryRows}</table>` : ''}

    ${panel(`
      <p style="margin:0 0 12px;font-family:${SANS};font-size:14px;line-height:1.6;color:${C.body};">
        <strong style="color:${C.ink};">Need to add or correct something?</strong><br>
        Just reply to this email and include your reference number.
      </p>
      ${button('mailto:sales@doubleportionusa.com', 'Reply to our team')}`, C.pageBg)}`;
}

function quoteCustomerHtml(d, meta) {
  const cart = Array.isArray(d.cart) ? d.cart : [];
  const summary = [
    row('Organization', d.orgName),
    row('Products', d.productsNeeded),
    row('Items in your quote', cart.length ? String(cart.length) : ''),
    row('Required in-hand date', fmtDateStr(d.inHandDate)),
    row('Estimated budget', fmtMoney(d.totalBudget) || d.totalBudget),
    row('Shipping destination', [d.addrCity, d.addrState || d.addrProvince].filter(has).map(esc).join(', '), { raw: true }),
    row('Artwork received', cleanAttachments(d).map((f) => f.filename).join(', ')),
  ].join('');

  const steps =
    step(1, 'We review your request', 'Your goals, products, quantities, timeline, and budget.') +
    step(2, 'We contact you within 2 business days', 'A member of our team will reach out with any questions.') +
    step(3, 'We prepare a discovery conversation', 'Together we explore the products and sourcing strategy that best fit your project.');

  return layout({
    preheader: `We received your quote request - reference ${meta.id}`,
    centerLogo: true, logoUrl: meta.logoUrl,
    content: confirmShell({
      badgeText: 'Quote request received',
      title: 'Thank you. Your request is in.',
      lead: "We've received the details of your project. Our team is now reviewing your goals, products, quantities, timeline, and budget.",
      meta,
      summaryRows: summary,
      steps,
    }),
  });
}

function contactCustomerHtml(d, meta) {
  const steps =
    step(1, 'We read your message', 'It goes straight to our team inbox.') +
    step(2, 'We reply within 2 business days', 'A member of our team will get back to you personally.');

  return layout({
    preheader: `We received your message - reference ${meta.id}`,
    centerLogo: true, logoUrl: meta.logoUrl,
    content: confirmShell({
      badgeText: 'Message received',
      title: 'Thanks for reaching out.',
      lead: "We've received your message and a member of our team will reply shortly.",
      meta,
      summaryRows: '',
      steps,
    }),
  });
}

/* ---------- plain-text alternatives (deliverability + accessibility) ---------- */

function textQuoteInternal(d, meta) {
  const cart = Array.isArray(d.cart) ? d.cart : [];
  return [
    `NEW QUOTE REQUEST (${meta.id}) - ${meta.date}`, '',
    `${d.fullName || ''}${d.businessTitle ? ', ' + d.businessTitle : ''}${d.orgName ? ' - ' + d.orgName : ''}`,
    `Email: ${d.email || '-'}`, `Phone: ${d.phone || '-'}`, '',
    `Products: ${d.productsNeeded || '-'}`, `Quantities: ${d.quantities || '-'}`,
    `Customization: ${d.customization || '-'}`, `Budget: ${d.totalBudget || '-'}`,
    `In-hand date: ${d.inHandDate || '-'}`, '',
    `Project story: ${d.projectStory || '-'}`, `Notes: ${d.additionalNotes || '-'}`, '',
    `Quote cart (${cart.length}):`,
    ...cart.map((i, n) => `  ${n + 1}. ${i.name} - qty ${i.quantity || '-'} - ${i.budget || '-'}${i.custom ? ' (custom)' : ''}`),
  ].join('\n');
}

const textConfirm = (name, meta, what) =>
  [`Hi ${name || 'there'},`, '',
   `We've received your ${what} at Double Portion Commerce.`,
   `Reference: ${meta.id} (${meta.date})`, '',
   'A member of our team will reply within 2 business days.', '',
   '- Double Portion Commerce', 'sales@doubleportionusa.com'].join('\n');

/* ---------- transport ---------- */

/* TO_EMAIL may list several inboxes, comma-separated - handy while testing, so
 * the client and whoever is checking the work both get the notification. */
const recipients = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);

async function sendEmail(env, { to, subject, html, text, reply_to, attachments }) {
  const list = recipients(to);
  if (!list.length) throw new Error('No recipient');
  const payload = { from: env.FROM_EMAIL, to: list, subject, html, text, reply_to };
  if (attachments && attachments.length) payload.attachments = attachments;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
  return res.json();
}

function buildEmails(env, d, meta) {
  if (d.type === 'contact') {
    return [
      { to: env.TO_EMAIL, subject: `New contact message - ${d.contactName || 'Website'}`,
        html: contactInternalHtml(d, meta), text: `${d.contactName} <${d.contactEmail}>\n\n${d.contactMessage}`,
        reply_to: d.contactEmail || undefined },
      { to: d.contactEmail, subject: `We received your message - Double Portion Commerce`,
        html: contactCustomerHtml(d, meta), text: textConfirm(d.contactName, meta, 'message') },
    ];
  }
  // Forward the requester's artwork as a real attachment on the internal email.
  const attachments = cleanAttachments(d)
    .filter((a) => a.content)
    .map((a) => ({ filename: a.filename, content: a.content }));

  return [
    { to: env.TO_EMAIL, subject: `New quote request - ${d.fullName || 'Website'} (${meta.id})`,
      html: quoteInternalHtml(d, meta), text: textQuoteInternal(d, meta),
      reply_to: d.email || undefined, attachments },
    { to: d.email, subject: `We received your request - Double Portion Commerce`,
      html: quoteCustomerHtml(d, meta), text: textConfirm(d.fullName, meta, 'quote request') },
  ];
}

/* ALLOW_ORIGIN may hold several origins, comma-separated, e.g.
 *   "https://kazizova-omb.github.io,https://www.doubleportionusa.com"
 * We echo back whichever one matches the caller, so the site keeps working
 * while it moves between hosts. "*" allows any origin (testing only). */
function corsHeaders(env, request) {
  const allowed = String(env.ALLOW_ORIGIN || '*').split(',').map((s) => s.trim()).filter(Boolean);
  const origin = request && request.headers.get('Origin');
  let allow;
  if (allowed.includes('*')) allow = '*';
  else if (origin && allowed.includes(origin)) allow = origin;
  else allow = allowed[0] || '*';
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: corsHeaders(env, request) });

    const json = (obj, status = 200) =>
      new Response(JSON.stringify(obj), {
        status,
        headers: { ...corsHeaders(env, request), 'Content-Type': 'application/json' },
      });

    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/logo.png') return logoResponse();

    if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed' }, 405);

    try {
      const d = await request.json();
      const now = new Date();
      const meta = { id: requestId(now), date: fmtDate(now), logoUrl: `${url.origin}/logo.png` };
      const emails = buildEmails(env, d, meta);

      // The internal notification must succeed; the customer confirmation is best-effort
      // (e.g. a typo'd email shouldn't fail the whole submission).
      await sendEmail(env, emails[0]);
      if (emails[1] && emails[1].to) {
        try { await sendEmail(env, emails[1]); } catch (_) { /* ignore confirmation failure */ }
      }
      return json({ ok: true, id: meta.id });
    } catch (e) {
      return json({ ok: false, error: String((e && e.message) || e) }, 500);
    }
  },
};
