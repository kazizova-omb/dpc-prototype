/**
 * ===================================================================
 *  DPC Main JavaScript — Navigation, data loading, page rendering
 *
 *  This module handles:
 *  - Loading content data (solutions, items, testimonials, copy)
 *  - SPA-style page navigation (in prototype only)
 *  - Rendering catalog grid with filters
 *  - Rendering solutions cards on homepage and solutions listing
 *
 *  ===== WORDPRESS INTEGRATION NOTES =====
 *
 *  In WordPress, most of this becomes server-side PHP:
 *
 *  1. NAVIGATION
 *     Replace the `navigate()` function — WP uses normal links (<a href="/solutions">)
 *     and full page loads. SPA navigation is removed entirely.
 *
 *  2. DATA LOADING
 *     The fetch() calls to /data/*.json are replaced with WordPress PHP:
 *       - Solutions = Custom Post Type "Solution"
 *       - Items = Custom Post Type "Merchandise Item" with ACF fields
 *           for "solutions" (taxonomy or relation), "subsections" (taxonomy)
 *       - Testimonials = Custom Post Type "Testimonial"
 *       - Featured Collections = Custom Post Type "Collection"
 *       - Site copy = ACF Options page OR Customizer settings
 *
 *  3. PAGE RENDERING
 *     Each "page-*" div becomes a separate WordPress template:
 *       - page-home -> front-page.php (or page-templates/home.php)
 *       - page-solutions -> page-templates/solutions.php (loop CPT)
 *       - page-solution-detail -> single-solution.php
 *       - page-catalog -> page-templates/catalog.php
 *       - page-quote -> page-templates/quote.php
 *       - page-about -> page-templates/about.php
 *       - page-contact -> page-templates/contact.php
 *
 *  4. CATALOG FILTERS
 *     The filterable catalog stays largely client-side JS even in WordPress.
 *     Server renders ALL items into HTML, JS filters them by show/hide.
 *     For large catalogs use WP REST API + AJAX, but for ~50 items this is fine.
 *
 *  5. ELEMENTS WITH data-wp-* ATTRIBUTES
 *     Throughout index.html, look for:
 *       - data-wp-field="..." — replace with the_field('...') / get_field('...')
 *       - data-wp-loop="..." — wrap in WP_Query loop
 *       - data-wp-copy="..." — replace with site copy from Options/Customizer
 *
 * =================================================================== */


/* === STATE === */
let SITE_COPY = {};
let SOLUTIONS = [];
let ITEMS = [];
let TESTIMONIALS = [];
let FEATURED_COLLECTIONS = [];
let PARTNERS = [];
let currentSolutionContext = null;


/* === DATA LOADING ===
 * WP-DATA: In WordPress, these become server-rendered or REST API calls.
 * For the standalone prototype, we fetch JSON files. */
async function loadAllData() {
  try {
    const [solutions, items, testimonials, featured, partners, siteCopy] = await Promise.all([
      fetch('data/solutions.json').then(r => r.json()),
      fetch('data/items.json').then(r => r.json()),
      fetch('data/testimonials.json').then(r => r.json()),
      fetch('data/featured-collections.json').then(r => r.json()),
      fetch('data/partners.json').then(r => r.json()),
      fetch('data/site-copy.json').then(r => r.json())
    ]);

    SOLUTIONS = solutions;
    ITEMS = items;
    TESTIMONIALS = testimonials;
    FEATURED_COLLECTIONS = featured;
    PARTNERS = partners;
    SITE_COPY = siteCopy;

    // Expose globally for quote-cart.js
    window.ITEMS = ITEMS;
    window.SOLUTIONS = SOLUTIONS;

    initializeUI();
  } catch (err) {
    console.error('Failed to load data:', err);
  }
}


/* === INITIALIZATION === */
function initializeUI() {
  renderSiteCopy();
  renderSolutionsGrid('solutionsGrid', true);
  renderSolutionsGrid('solutionsGridFull', false);
  renderTestimonials();
  renderFeaturedCollections();
  renderPartners();
  populateFilters();
  renderCatalog();
  updateCartUI();
  renderCart();
}


/* === RENDER SITE COPY ===
 * Fills text content from site-copy.json into placeholder slots.
 * WP-COPY: In WordPress, these are filled server-side from Customizer / ACF Options. */
function renderSiteCopy() {
  // Iterate over all elements with data-copy attribute and fill them
  document.querySelectorAll('[data-copy]').forEach(el => {
    const path = el.getAttribute('data-copy');
    const value = resolvePath(SITE_COPY, path);
    if (value !== undefined && value !== null) {
      el.textContent = value;
    }
  });
}

function resolvePath(obj, path) {
  return path.split('.').reduce((acc, key) => acc && acc[key], obj);
}


/* === NAVIGATION (SPA-style in prototype only) ===
 * WP-NAV: Remove this entirely in WordPress. Use normal <a href> links. */
function navigate(page, data) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));

  const targetEl = document.getElementById('page-' + page);
  if (targetEl) targetEl.classList.add('active');

  document.querySelectorAll('.nav a').forEach(a => a.classList.remove('active'));
  const navLink = document.querySelector(`.nav a[data-nav="${page}"]`);
  if (navLink) navLink.classList.add('active');

  if (page === 'solution-detail' && data) {
    populateSolutionDetail(data);
  }
  if (page === 'catalog' && data && data.solution) {
    document.getElementById('filterSolution').value = data.solution;
    renderCatalog();
  }
  if (page === 'quote') {
    renderCart();
  }

  window.scrollTo({ top: 0, behavior: 'instant' });
}

function navigateToSolution(name) {
  currentSolutionContext = name;
  navigate('solution-detail', name);
}

function navigateToCatalogFor() {
  if (currentSolutionContext) {
    navigate('catalog', { solution: currentSolutionContext });
  } else {
    navigate('catalog');
  }
}


/* === SOLUTION DETAIL PAGE ===
 * WP-PAGE: This becomes single-solution.php in WordPress.
 * Each Solution is a Custom Post Type with ACF fields. */
function populateSolutionDetail(name) {
  const info = SOLUTIONS.find(s => s.name === name);
  if (!info) return;

  const hero = document.getElementById('solHero');
  if (hero) {
    hero.style.setProperty('--cat-bg-1', info.color_from);
    hero.style.setProperty('--cat-bg-2', info.color_to);
  }

  setText('solEyebrow', 'Solution');
  setText('solTitle', info.name);
  setText('solLead', info.short_desc);
  setText('solApproach', info.approach);

  // Subsections — pulled from items.json (which has solution+subsection associations)
  const subs = Array.from(new Set(
    ITEMS.filter(item => item.solutions.includes(name))
         .flatMap(item => item.subsections)
  ));

  const subsEl = document.getElementById('solSubsections');
  if (subsEl) {
    subsEl.innerHTML = subs.map(s => `<span class="pill">${escapeHtml(s)}</span>`).join('');
  }

  const ctaEl = document.getElementById('solCta');
  if (ctaEl) {
    ctaEl.textContent = `Browse ${name.split('&')[0].trim().toLowerCase()} merchandise →`;
  }
}


/* === SOLUTIONS GRID (homepage + solutions listing) ===
 * WP-LOOP: Replace with `while (have_posts()) : the_post();` WP_Query loop over Solution CPT. */
function renderSolutionsGrid(targetId, withFeature) {
  const grid = document.getElementById(targetId);
  if (!grid) return;

  grid.innerHTML = SOLUTIONS.map((solution, idx) => {
    const featureClass = (withFeature && idx === 0) ? ' feature' : '';
    return `
      <div class="solution-card${featureClass}" data-cat="${escapeAttr(solution.name)}" onclick="navigateToSolution('${escapeJs(solution.name)}')" style="--card-bg-1: ${solution.color_from}; --card-bg-2: ${solution.color_to};">
        <div class="solution-image">
          <span class="solution-image-label">${solution.icon} ${escapeHtml(solution.name.split('&')[0].trim())}</span>
        </div>
        <div class="solution-content">
          <h3>${escapeHtml(solution.name)}</h3>
          <p>${escapeHtml(solution.short_desc)}</p>
          <span class="link">Explore solution</span>
        </div>
      </div>
    `;
  }).join('');
}


/* === TESTIMONIALS ===
 * WP-LOOP: Replace with WP_Query loop over Testimonial CPT. */
function renderTestimonials() {
  const grid = document.querySelector('.testimonials-grid');
  if (!grid) return;

  grid.innerHTML = TESTIMONIALS.map(t => `
    <div class="testimonial">
      <span class="quote-mark">"</span>
      <blockquote>${escapeHtml(t.quote)}</blockquote>
      <div class="attribution">
        <strong>${escapeHtml(t.author_name)}</strong>
        ${escapeHtml(t.author_role)}
      </div>
    </div>
  `).join('');
}


/* === FEATURED COLLECTIONS ===
 * WP-LOOP: Replace with WP_Query loop over Featured Collection CPT. */
function renderFeaturedCollections() {
  const grid = document.querySelector('.featured-grid');
  if (!grid) return;

  grid.innerHTML = FEATURED_COLLECTIONS.map(c => `
    <div class="featured-card" data-collection="${escapeAttr(c.id)}" style="--bg-1: ${c.color_from}; --bg-2: ${c.color_to};">
      <div class="featured-card-content">
        <h4>${escapeHtml(c.title)}</h4>
        <p>${escapeHtml(c.description)}</p>
      </div>
    </div>
  `).join('');
}


/* === PARTNERS ===
 * WP-LOOP: Replace with WP_Query loop over Partner CPT. */
function renderPartners() {
  const grid = document.querySelector('.partners-grid');
  if (!grid) return;

  grid.innerHTML = PARTNERS.map(p => `
    <div class="partner-logo">${escapeHtml(p.name)}</div>
  `).join('');
}


/* === CATALOG ===
 * WP-CATALOG: In WordPress, all items are rendered server-side from
 * "Merchandise Item" CPT. The filter UI stays client-side JS. */
function populateFilters() {
  const solSelect = document.getElementById('filterSolution');
  if (!solSelect) return;

  const SOLUTION_NAMES = SOLUTIONS.map(s => s.name);
  SOLUTION_NAMES.forEach(name => {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name;
    solSelect.appendChild(opt);
  });
  updateSubsectionFilter();
}

function updateSubsectionFilter() {
  const solSelect = document.getElementById('filterSolution');
  const subSelect = document.getElementById('filterSubsection');
  if (!solSelect || !subSelect) return;

  const solValue = solSelect.value;
  const current = subSelect.value;

  // Filter subsections to only those that exist within the selected Solution
  let subs;
  if (solValue) {
    const subsSet = new Set();
    ITEMS.filter(item => item.solutions.includes(solValue))
         .forEach(item => item.subsections.forEach(s => subsSet.add(s)));
    subs = Array.from(subsSet);
  } else {
    const subsSet = new Set();
    ITEMS.forEach(item => item.subsections.forEach(s => subsSet.add(s)));
    subs = Array.from(subsSet);
  }

  subSelect.innerHTML = '<option value="">All subsections</option>';
  subs.sort().forEach(s => {
    const opt = document.createElement('option');
    opt.value = s;
    opt.textContent = s;
    if (s === current) opt.selected = true;
    subSelect.appendChild(opt);
  });
}

function renderCatalog() {
  updateSubsectionFilter();

  const solFilter = document.getElementById('filterSolution')?.value || '';
  const subFilter = document.getElementById('filterSubsection')?.value || '';

  let filtered = ITEMS;
  if (solFilter) filtered = filtered.filter(item => item.solutions.includes(solFilter));
  if (subFilter) filtered = filtered.filter(item => item.subsections.includes(subFilter));

  const countEl = document.getElementById('itemCount');
  if (countEl) countEl.textContent = filtered.length;

  const grid = document.getElementById('catalogGrid');
  if (!grid) return;

  grid.innerHTML = filtered.map(item => {
    const isInCart = cart.some(c => c.name === item.name && !c.custom);
    return `
      <div class="item-card" data-item-name="${escapeAttr(item.name)}">
        <div class="item-image">
          <div class="item-icon">${escapeHtml(item.name.charAt(0))}</div>
        </div>
        <div class="item-content">
          <div class="item-name">${escapeHtml(item.name)}</div>
          <div class="item-cats">${escapeHtml(item.subsections.slice(0, 2).join(' · '))}${item.subsections.length > 2 ? '…' : ''}</div>
          <button type="button" class="save-btn ${isInCart ? 'saved' : ''}" onclick="toggleCartItem('${escapeJs(item.name)}')">
            ${isInCart ? 'Saved to quote' : 'Save to quote request'}
          </button>
        </div>
      </div>
    `;
  }).join('');
}

function clearFilters() {
  const solSelect = document.getElementById('filterSolution');
  const subSelect = document.getElementById('filterSubsection');
  if (solSelect) solSelect.value = '';
  if (subSelect) subSelect.value = '';
  renderCatalog();
}


/* === HELPERS === */
function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(str) {
  if (str == null) return '';
  return String(str).replace(/"/g, '&quot;');
}

function escapeJs(str) {
  if (str == null) return '';
  return String(str).replace(/'/g, "\\'");
}


/* === BOOT === */
document.addEventListener('DOMContentLoaded', loadAllData);
