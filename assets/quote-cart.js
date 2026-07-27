/**
 * ===================================================================
 *  DPC Quote Cart — Stateful cart logic
 *
 *  This module handles:
 *  - Adding/removing items to the quote cart
 *  - Persisting cart state across page navigation
 *  - Custom item additions (items not in catalog)
 *  - Cart UI rendering on the quote form page
 *
 *  ===== WORDPRESS INTEGRATION NOTES =====
 *
 *  In the standalone prototype, cart state is stored in localStorage
 *  and form submission is mocked with an alert().
 *
 *  When porting to WordPress, replace the following:
 *
 *  1. STORAGE LAYER (lines marked WP-STORAGE)
 *     Option A — keep localStorage as-is (simplest, recommended)
 *     Option B — sync to WordPress user session via REST API
 *
 *  2. FORM SUBMISSION (lines marked WP-SUBMIT)
 *     Replace `submitQuote` with WordPress AJAX:
 *       - admin-ajax.php endpoint, OR
 *       - wp-json/dpc/v1/quote REST API endpoint
 *     Pass nonce for security: wp_create_nonce('dpc_quote_submit')
 *     Server-side handler should:
 *       - Sanitize all fields with wp_kses_post() / sanitize_text_field()
 *       - Handle file upload via wp_handle_upload()
 *       - Send email via wp_mail() to sales@doubleportionusa.com
 *       - Send auto-confirmation email to the user
 *       - Optionally save as Custom Post Type for record-keeping
 *
 *  3. SAVE-TO-QUOTE BUTTONS (lines marked WP-SAVE-BTN)
 *     In WordPress, each item card is rendered server-side.
 *     The data-item-name attribute carries the catalog item name.
 *     Button click handler stays the same.
 *
 * =================================================================== */


/* === STORAGE LAYER === */
/* === FORM EMAIL ENDPOINT ===
 * Backend that emails quote/contact submissions via Resend (see
 * email-worker/README.md). Leave empty ('') to keep the prototype's demo
 * alert; set it to your Cloudflare Worker URL to send real emails. */
const FORM_ENDPOINT = 'https://dpc-email.sales-e64.workers.dev';

/* Largest artwork file we forward as an email attachment. Base64 inflates the
 * payload ~33%, and Gmail rejects messages over 25 MB, so we stop well short.
 * Bigger files are reported in the email instead, with a prompt to send them
 * directly - the request itself is never lost because of an oversized file. */
const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;

/* Read a File into base64 (without the "data:...;base64," prefix). */
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error('Could not read ' + file.name));
    reader.readAsDataURL(file);
  });
}

/* Collect the artwork chosen in the quote form, ready for the email worker. */
async function collectAttachments(inputId) {
  const input = document.getElementById(inputId);
  const files = input && input.files ? Array.from(input.files) : [];
  const out = [];
  for (const file of files) {
    const entry = { filename: file.name, size: file.size };
    if (file.size <= MAX_ATTACHMENT_BYTES) {
      try { entry.content = await fileToBase64(file); } catch (_) { /* listed, not attached */ }
    }
    out.push(entry);
  }
  return out;
}

/* Shared submit handler. With FORM_ENDPOINT set, POST the payload to the Worker
 * (which sends the internal + confirmation emails through Resend); otherwise
 * fall back to the demo alert so the prototype still works. */
async function sendFormEmail(form, payload, opts) {
  opts = opts || {};

  if (!FORM_ENDPOINT) {
    alert(opts.demoMessage || '✓ Submitted (prototype demo)');
    form.reset();
    if (opts.onSuccess) opts.onSuccess();
    return;
  }

  const btn = form.querySelector('button[type="submit"], button.btn-primary, button');
  const prevLabel = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }

  try {
    const res = await fetch(FORM_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    let out = {};
    try { out = await res.json(); } catch (_) { out = { ok: res.ok }; }
    if (!res.ok || !out.ok) throw new Error(out.error || ('HTTP ' + res.status));

    alert(opts.successMessage || '✓ Sent — we\'ll be in touch within 2 business days.');
    form.reset();
    if (opts.onSuccess) opts.onSuccess();
  } catch (err) {
    alert(
      '⚠️ Sorry, we couldn\'t send that right now. Please try again, or email ' +
      'sales@doubleportionusa.com directly.\n\n(' + (err.message || err) + ')'
    );
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = prevLabel; }
  }
}

/* WP-STORAGE: This block uses localStorage. Safe to keep as-is.
   If you want server-side cart sync, replace with WP REST API calls. */
const STORAGE_KEY = 'dpc_quote_cart';

function loadCart() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch (e) { return []; }
}

function saveCart() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cart)); } catch (e) {}
}

let cart = loadCart();


/* === CART OPERATIONS === */

/**
 * Toggle item in cart (add if absent, remove if present).
 * Called from catalog "Save to Quote" buttons.
 * WP-SAVE-BTN: In WordPress, button onclick="toggleCartItem('<?php echo esc_js($item->name); ?>')"
 */
function toggleCartItem(itemName) {
  const idx = cart.findIndex(c => c.name === itemName && !c.custom);
  if (idx >= 0) {
    cart.splice(idx, 1);
    showToast(`Removed "${itemName}" from quote`);
  } else {
    // Find item details from the global ITEMS array (loaded from items.json or WP_Query)
    const item = window.ITEMS ? window.ITEMS.find(i => i.name === itemName) : null;
    cart.push({
      name: itemName,
      quantity: '',
      budget: '',
      notes: '',
      custom: false,
      subsections: item ? item.subsections.slice(0, 2) : []
    });
    showToast(`Added "${itemName}" to quote`);
  }
  saveCart();
  updateCartUI();
  if (typeof renderCatalog === 'function') renderCatalog();
  if (document.getElementById('page-quote') && document.getElementById('page-quote').classList.contains('active')) {
    renderCart();
  }
}

/**
 * Add a custom item (not in catalog) to the quote cart.
 * Called from the "Add another item manually" modal.
 */
function addCustomItem() {
  const nameEl = document.getElementById('customName');
  const descEl = document.getElementById('customDesc');
  if (!nameEl) return;

  const name = nameEl.value.trim();
  if (!name) { nameEl.focus(); return; }
  const desc = descEl ? descEl.value.trim() : '';

  cart.push({
    name,
    description: desc,
    quantity: '',
    budget: '',
    notes: '',
    custom: true,
    subsections: []
  });
  saveCart();
  updateCartUI();
  closeCustomModal();
  renderCart();
  showToast(`Added "${name}" as a custom item`);
}

function removeCartItem(idx) {
  cart.splice(idx, 1);
  saveCart();
  updateCartUI();
  renderCart();
  if (typeof renderCatalog === 'function') renderCatalog();
  showToast('Item removed');
}

function updateCartItem(idx, field, value) {
  cart[idx][field] = value;
  saveCart();
}


/* === CART UI RENDERING === */

function updateCartUI() {
  const count = cart.length;
  const countEl = document.getElementById('cartCount');
  const pillEl = document.getElementById('cartPill');
  if (countEl) countEl.textContent = count;
  if (pillEl) {
    if (count === 0) pillEl.classList.add('empty');
    else pillEl.classList.remove('empty');
  }
}

function renderCart() {
  const block = document.getElementById('quoteCartBlock');
  if (!block) return;

  if (cart.length === 0) {
    block.innerHTML = `
      <div class="quote-cart-empty">
        <p>Your quote cart is empty.</p>
        <p class="small">Browse the catalog and tap "Save to quote request" on any item, or add custom items below.</p>
      </div>
    `;
    return;
  }

  block.innerHTML = cart.map((item, idx) => `
    <div class="cart-item" data-cart-index="${idx}">
      <div class="cart-item-header">
        <div>
          <span class="cart-item-name ${item.custom ? 'custom' : ''}">${escapeHtml(item.name)}</span>
          ${!item.custom && item.subsections ? `<div class="cart-item-cats">${item.subsections.join(' · ')}</div>` : ''}
          ${item.custom && item.description ? `<div class="cart-item-cats">${escapeHtml(item.description)}</div>` : ''}
        </div>
        <button type="button" class="cart-remove" onclick="removeCartItem(${idx})" title="Remove">×</button>
      </div>
      <div class="cart-item-fields">
        <div class="cart-item-field">
          <label>Quantity</label>
          <input type="text" placeholder="e.g. 250" value="${escapeHtml(item.quantity || '')}"
                 onchange="updateCartItem(${idx}, 'quantity', this.value)">
        </div>
        <div class="cart-item-field">
          <label>Item budget ($)</label>
          <input type="text" placeholder="e.g. 500" value="${escapeHtml(item.budget || '')}"
                 onchange="updateCartItem(${idx}, 'budget', this.value)">
        </div>
      </div>
      <div class="cart-item-notes">
        <label>Notes</label>
        <textarea placeholder="Color, size, customization, special requirements..."
                  onchange="updateCartItem(${idx}, 'notes', this.value)">${escapeHtml(item.notes || '')}</textarea>
      </div>
    </div>
  `).join('');
}


/* === MODAL === */
function openCustomModal() {
  const modal = document.getElementById('customModal');
  if (!modal) return;
  modal.classList.add('active');
  const nameEl = document.getElementById('customName');
  const descEl = document.getElementById('customDesc');
  if (nameEl) nameEl.value = '';
  if (descEl) descEl.value = '';
  setTimeout(() => { if (nameEl) nameEl.focus(); }, 100);
}

function closeCustomModal() {
  const modal = document.getElementById('customModal');
  if (modal) modal.classList.remove('active');
}


/* === FORM SUBMISSION === */
/* WP-SUBMIT: Replace this with WordPress AJAX or REST API call.
 *
 * Example WordPress implementation:
 *
 *   function submitQuote(e) {
 *     e.preventDefault();
 *
 *     const formData = new FormData();
 *     formData.append('action', 'dpc_submit_quote');
 *     formData.append('nonce', dpc_data.nonce);  // localized from PHP
 *     formData.append('cart', JSON.stringify(cart));
 *     // ... append all form fields
 *
 *     fetch(dpc_data.ajax_url, { method: 'POST', body: formData })
 *       .then(res => res.json())
 *       .then(result => {
 *         if (result.success) {
 *           // Clear cart, show success message
 *           localStorage.removeItem(STORAGE_KEY);
 *           cart = [];
 *           updateCartUI();
 *           // Show success page or message
 *         }
 *       });
 *   }
 *
 * For now, this is a demo handler that shows summary in an alert.
 */
/* Sets or clears an inline error under a single control: adds a red border
 * (.is-invalid) and a persistent styled message (.field-error) below the field,
 * matching the site design instead of the browser's transient native bubble.
 * Also wires a one-time live-clear so the error disappears as soon as the user
 * fixes that field. */
function setFieldError(el, msg) {
  const field = el.closest('.field');
  if (!field) return;
  el.classList.toggle('is-invalid', !!msg);
  el.setAttribute('aria-invalid', msg ? 'true' : 'false');
  let err = field.querySelector('.field-error');
  if (msg) {
    if (!err) {
      err = document.createElement('div');
      err.className = 'field-error';
      field.appendChild(err);
    }
    err.textContent = msg;
    if (!el.dataset.errBound) {
      el.dataset.errBound = '1';
      // Clear any stale custom message first (email/phone use setCustomValidity);
      // the native `pattern` still guards the format, so this is safe for all fields.
      const clear = () => { el.setCustomValidity(''); if (el.checkValidity()) setFieldError(el, ''); };
      el.addEventListener('input', clear);
      el.addEventListener('change', clear);
    }
  } else if (err) {
    err.remove();
  }
}

/* Validates every control in a form, showing inline errors on the invalid ones,
 * then smooth-scrolls the FIRST invalid field to the center of the viewport
 * (landing below the sticky header via html { scroll-padding-top }) and focuses
 * it. Returns true if any field was invalid (i.e. submission should be blocked). */
function revealFormErrors(form) {
  if (!form) return false;
  let firstInvalid = null;
  form.querySelectorAll('input, select, textarea').forEach(el => {
    if (!el.willValidate) return; // skip disabled/hidden-excluded controls
    const valid = el.checkValidity();
    const msg = valid ? '' : (el.validity.valueMissing ? 'This field is required.' : el.validationMessage);
    setFieldError(el, msg);
    if (!valid && !firstInvalid) firstInvalid = el;
  });
  if (firstInvalid) {
    firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' });
    firstInvalid.focus({ preventScroll: true });
    return true;
  }
  return false;
}

/* === CONTACT FORM (Contact page "Send us a message") ===
 * WP-SUBMIT: In WordPress replace with Contact Form 7 / Gravity Forms, which
 * emails sales@doubleportionusa.com server-side. */
function submitContact(e) {
  e.preventDefault();
  const form = document.getElementById('contactForm');
  const emailEl = document.getElementById('contactEmail');

  // Friendlier email message (mirrors the native pattern rule).
  emailEl.setCustomValidity('');
  const email = emailEl.value.trim();
  const emailValid = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email);
  if (email && !emailValid) emailEl.setCustomValidity('Please enter a valid email address, e.g. name@example.com');

  if (revealFormErrors(form)) return;

  const name = document.getElementById('contactName').value.trim();
  sendFormEmail(form, {
    type: 'contact',
    contactName: name,
    contactEmail: email,
    contactMessage: document.getElementById('contactMessage')?.value.trim() || ''
  }, {
    successMessage: '✓ Message sent — a team member will reply within 2 business days.',
    demoMessage:
      `✓ Message sent (prototype demo)\n\n` +
      `On the live site this emails sales@doubleportionusa.com and sends you a confirmation.\n\n` +
      `• Name: ${name}\n• Email: ${email}`
  });
}

async function submitQuote(e) {
  e.preventDefault();

  const form = document.getElementById('quoteForm');
  const emailEl = document.getElementById('email');
  const phoneEl = document.getElementById('phone');
  const email = emailEl?.value.trim() || '';
  const phone = phoneEl?.value.trim() || '';

  // Attach friendlier messages for email/phone (mirrors the native pattern rules).
  // Clear any previous custom error first so stale messages don't persist.
  emailEl?.setCustomValidity('');
  phoneEl?.setCustomValidity('');
  const emailValid = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email);
  const digitCount = (phone.match(/\d/g) || []).length;
  const phoneValid = /^[\d\s()+.\-]{7,20}$/.test(phone) && digitCount >= 7;
  if (email && !emailValid) emailEl.setCustomValidity('Please enter a valid email address, e.g. name@example.com');
  if (phone && !phoneValid) phoneEl.setCustomValidity('Please enter a valid phone number with at least 7 digits');

  // Friendlier message when a past in-hand date is chosen (min = today).
  const dateEl = document.getElementById('inHandDate');
  if (dateEl) {
    dateEl.setCustomValidity('');
    if (dateEl.value && dateEl.validity.rangeUnderflow) {
      dateEl.setCustomValidity('Please choose today or a future date.');
    }
  }

  // Because the form has `novalidate`, we validate ourselves so we can show
  // inline errors and scroll to the FIRST invalid field (see revealFormErrors).
  if (revealFormErrors(form)) return;

  const val = (id) => document.getElementById(id)?.value.trim() || '';
  const payload = {
    type: 'quote',
    fullName: val('fullName'),
    businessTitle: val('businessTitle'),
    orgName: val('orgName'),
    email: email,
    phone: phone,
    addrStreet: val('addrStreet'), addrStreet2: val('addrStreet2'),
    addrCity: val('addrCity'), addrState: val('addrState'), addrProvince: val('addrProvince'),
    addrZip: val('addrZip'), addrCountry: val('addrCountry'),
    productsNeeded: val('productsNeeded'), quantities: val('quantities'),
    customization: val('customization'), totalBudget: val('totalBudget'),
    inHandDate: val('inHandDate'), projectStory: val('projectStory'),
    additionalNotes: val('additionalNotes'),
    hasLogo: !!(document.getElementById('logoUpload')?.files?.length),
    attachments: await collectAttachments('logoUpload'),
    cart: cart.map((i) => ({ name: i.name, quantity: i.quantity, budget: i.budget, custom: !!i.custom }))
  };
  sendFormEmail(form, payload, {
    successMessage: '✓ Quote request submitted — a team member will contact you within 2 business days.',
    demoMessage:
      `✓ Quote request submitted (prototype demo)\n\n` +
      `On the live site this emails sales@doubleportionusa.com and sends you a confirmation.\n\n` +
      `• Name: ${payload.fullName}\n• Organization: ${payload.orgName}\n• Email: ${payload.email}\n` +
      `• Items in cart: ${cart.length}\n• Total budget: $${payload.totalBudget}`,
    onSuccess: () => {
      cart = [];
      saveCart();
      updateCartUI();
      if (typeof renderCart === 'function') renderCart();
    }
  });
}


/* === TOAST NOTIFICATIONS === */
let toastTimer;
function showToast(msg) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}


/* === HELPERS === */
function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}


/* === Shipping: State (US dropdown) vs Province (free text) ===
 * When Country is United States, show the 50-state dropdown; otherwise show a
 * free-text province/region field. The inactive control is disabled + hidden so
 * it is excluded from validation and submission. */
function updateStateField() {
  const country = document.getElementById('addrCountry');
  const stateSelect = document.getElementById('addrState');
  const provinceInput = document.getElementById('addrProvince');
  if (!country || !stateSelect || !provinceInput) return;

  const isUS = country.value === 'United States';
  // US state dropdown — required (every US address has a state)
  stateSelect.hidden = !isUS;
  stateSelect.disabled = !isUS;
  stateSelect.required = isUS;
  // Free-text province/region — OPTIONAL for non-US, since many countries
  // have no state/province concept; never force it.
  provinceInput.hidden = isUS;
  provinceInput.disabled = isUS;
  provinceInput.required = false;

  // Toggle the label marker: red "*" for the required US state, muted
  // "(optional)" for the non-US province.
  const reqMark = document.getElementById('stateRequiredMark');
  const optMark = document.getElementById('stateOptionalMark');
  if (reqMark) reqMark.hidden = !isUS;
  if (optMark) optMark.hidden = isUS;
}

/* === Modal event listeners === */
document.addEventListener('DOMContentLoaded', () => {
  const modal = document.getElementById('customModal');
  if (modal) {
    modal.addEventListener('click', e => {
      if (e.target.id === 'customModal') closeCustomModal();
    });
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeCustomModal();
  });

  const country = document.getElementById('addrCountry');
  if (country) {
    country.addEventListener('change', updateStateField);
    updateStateField(); // set correct initial state on load
  }

  // Required in-hand date can't be in the past: set the picker's min to today
  // (the client's actual current date). This greys out past dates in the
  // calendar and flags them in validation.
  const dateEl = document.getElementById('inHandDate');
  if (dateEl) {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    dateEl.min = today;
  }

  // Back-to-top button: show after scrolling down ~400px, smooth-scroll up on click.
  const backToTop = document.getElementById('backToTop');
  if (backToTop) {
    const toggle = () => backToTop.classList.toggle('visible', window.scrollY > 400);
    window.addEventListener('scroll', toggle, { passive: true });
    toggle(); // set correct initial state
    backToTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // Back (previous page) button — SPA history is managed in main.js (goBack).
  const backNav = document.getElementById('backNav');
  if (backNav) backNav.addEventListener('click', () => { if (window.goBack) window.goBack(); });
});
