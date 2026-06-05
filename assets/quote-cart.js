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
function submitQuote(e) {
  e.preventDefault();
  const data = {
    name: document.getElementById('fullName')?.value || '',
    org: document.getElementById('orgName')?.value || '',
    email: document.getElementById('email')?.value || '',
    items: cart.length,
    budget: document.getElementById('totalBudget')?.value || ''
  };
  alert(
    `✓ Quote request submitted (prototype demo)\n\n` +
    `What would happen on the real site:\n` +
    `• Your request is sent to sales@doubleportionusa.com\n` +
    `• You receive an auto-confirmation email\n` +
    `• A team member contacts you within 1 business day\n\n` +
    `Summary captured:\n` +
    `• Name: ${data.name}\n` +
    `• Organization: ${data.org}\n` +
    `• Email: ${data.email}\n` +
    `• Items in cart: ${data.items}\n` +
    `• Total budget: $${data.budget}`
  );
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
});
