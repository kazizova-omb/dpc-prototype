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
let HERO_VIDEO_CARDS = [];
let LEGAL_DOCS = {};
let currentSolutionContext = null;


/* === DATA LOADING ===
 * WP-DATA: In WordPress, these become server-rendered or REST API calls.
 * For the standalone prototype, we fetch JSON files. */
async function loadAllData() {
  try {
    const [solutions, items, testimonials, featured, partners, siteCopy, heroVideoCards, legalDocs] = await Promise.all([
      fetch('data/solutions.json').then(r => r.json()),
      fetch('data/items.json').then(r => r.json()),
      fetch('data/testimonials.json').then(r => r.json()),
      fetch('data/featured-collections.json').then(r => r.json()),
      fetch('data/partners.json').then(r => r.json()),
      fetch('data/site-copy.json').then(r => r.json()),
      fetch('data/hero-video-cards.json').then(r => r.json()),
      fetch('data/legal-docs.json').then(r => r.json())
    ]);

    SOLUTIONS = solutions;
    ITEMS = items;
    TESTIMONIALS = testimonials;
    FEATURED_COLLECTIONS = featured;
    PARTNERS = partners;
    SITE_COPY = siteCopy;
    HERO_VIDEO_CARDS = heroVideoCards;
    LEGAL_DOCS = legalDocs;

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
  renderHeroVideoCards();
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


/* === HERO VIDEO CARDS ===
 * WP-LOOP: Replace with WP_Query loop over Hero Video Card CPT (2 fixed slots), or ACF repeater on the front page. */
function renderHeroVideoCards() {
  const wrap = document.getElementById('heroVideoCards');
  if (!wrap) return;

  const cardHtml = c => {
    const cardImage = c.cover_image ? `url('${escapeAttr(c.cover_image)}')` : 'none';
    return `
    <div class="wf-item">
      <button type="button" class="wf-card" onclick="openVideoModal('${escapeJs(c.video)}')" aria-label="Play: ${escapeAttr(c.badge_label)}">
        <div class="wf-card-media" style="--card-image: ${cardImage}; --bg-1: ${c.color_from}; --bg-2: ${c.color_to};">
          <div class="wf-card-top">
            <span class="wf-num">${escapeHtml(c.badge_num)}</span>
            <span class="wf-label">${escapeHtml(c.badge_label)}</span>
          </div>
          <span class="wf-play" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
          </span>
          ${c.duration ? `<span class="wf-duration">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            ${escapeHtml(c.duration)}
          </span>` : ''}
        </div>
      </button>
      ${c.caption ? `<div class="wf-caption">
        <span class="wf-check"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>
        ${escapeHtml(c.caption)}
      </div>` : ''}
    </div>`;
  };

  const thenDivider = `
    <div class="wf-then" aria-hidden="true">
      <span>Then</span>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
    </div>`;

  wrap.innerHTML = HERO_VIDEO_CARDS.map(cardHtml).join(thenDivider);
}


/* === VIDEO LIGHTBOX (hero video cards) ===
 * WP-EMBED: In WordPress this can stay as-is, or be swapped for a plugin-provided
 * lightbox (e.g. if video is hosted on YouTube/Vimeo instead of self-hosted mp4). */
function openVideoModal(src) {
  const modal = document.getElementById('videoModal');
  const player = document.getElementById('videoModalPlayer');
  if (!modal || !player) return;
  player.src = src;
  modal.classList.add('active');
  document.body.classList.add('modal-open');
  player.play().catch(() => {});
}

function closeVideoModal() {
  const modal = document.getElementById('videoModal');
  const player = document.getElementById('videoModalPlayer');
  if (!modal || !player) return;
  player.pause();
  player.removeAttribute('src');
  player.load();
  modal.classList.remove('active');
  document.body.classList.remove('modal-open');
}

document.addEventListener('DOMContentLoaded', () => {
  const modal = document.getElementById('videoModal');
  if (modal) {
    modal.addEventListener('click', e => {
      if (e.target.id === 'videoModal') closeVideoModal();
    });
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeVideoModal(); toggleMobileMenu(true); }
  });
});


/* === NAVIGATION (SPA-style in prototype only) ===
 * WP-NAV: Remove this entirely in WordPress. Use normal <a href> links (the
 * browser's own back button then handles "go back"). */
let navHistory = [];              // stack of previous {page, data} views
let currentNav = { page: 'home', data: null };  // matches the initially-active page

function navigate(page, data, opts) {
  opts = opts || {};

  // Record where we're leaving so the Back button can return there (skip when
  // this call is itself a "back" action, or when re-navigating to the same view).
  if (!opts.isBack && currentNav && !(currentNav.page === page && currentNav.data === data)) {
    navHistory.push(currentNav);
  }
  currentNav = { page: page, data: data ?? null };

  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));

  const targetEl = document.getElementById('page-' + page);
  if (targetEl) targetEl.classList.add('active');

  // Sync active state on both desktop nav and mobile drawer links.
  document.querySelectorAll('.nav a, .mobile-menu-links a').forEach(a => a.classList.remove('active'));
  document.querySelectorAll(`.nav a[data-nav="${page}"], .mobile-menu-links a[data-nav="${page}"]`)
          .forEach(a => a.classList.add('active'));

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
  if (page === 'legal') {
    renderLegal(data || 'privacy');
  }

  updateBackNav();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

/* Go back to the previous view in the SPA history stack. */
function goBack() {
  const prev = navHistory.pop();
  if (prev) navigate(prev.page, prev.data, { isBack: true });
}

/* === MOBILE MENU (drawer) === */
function toggleMobileMenu(forceClose) {
  const menu = document.getElementById('mobileMenu');
  const toggle = document.getElementById('navToggle');
  if (!menu) return;
  const open = forceClose ? false : !menu.classList.contains('open');
  menu.classList.toggle('open', open);
  menu.setAttribute('aria-hidden', open ? 'false' : 'true');
  document.body.classList.toggle('menu-open', open);
  if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
}

/* Navigate from the mobile drawer, then close it. */
function navigateMobile(page) {
  toggleMobileMenu(true);
  navigate(page);
}

/* Show the Back button only when there is somewhere to go back to. */
function updateBackNav() {
  const btn = document.getElementById('backNav');
  if (btn) btn.classList.toggle('visible', navHistory.length > 0);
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


/* === LEGAL PAGES (Privacy / Terms / Cookies / Accessibility) ===
 * Renders one document from data/legal-docs.json into the shared #page-legal
 * template. WP-PAGE: becomes legal.php rendering a single legal page by slug. */
const LEGAL_ORDER = ['privacy', 'terms', 'cookies', 'accessibility'];
const LEGAL_NAV_LABELS = {
  privacy: 'Privacy Policy',
  terms: 'Terms of Use',
  cookies: 'Cookie Policy',
  accessibility: 'Accessibility'
};

/* The source documents cross-reference each other with Markdown-style links
 * (e.g. "[Privacy Policy](PRIVACY.md)"). Map those filenames to in-app pages. */
const LEGAL_DOC_BY_FILE = {
  'privacy.md': 'privacy',
  'terms.md': 'terms',
  'cookies.md': 'cookies',
  'cookie.md': 'cookies',
  'accessibility.md': 'accessibility'
};

/* Turn Markdown links, bare URLs, emails, and phone numbers inside already
 * HTML-escaped text into real links. Internal .md references become SPA
 * navigation; external URLs open in a new tab. */
function linkifyLegal(s) {
  // Markdown links: [text](target)
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (m, text, target) => {
    const t = target.trim();
    const slug = LEGAL_DOC_BY_FILE[t.toLowerCase()];
    if (slug) return `<a onclick="navigate('legal', '${slug}')">${text}</a>`;
    if (/^https?:\/\//i.test(t)) return `<a href="${t}" target="_blank" rel="noopener">${text}</a>`;
    if (/@/.test(t)) return `<a href="mailto:${t.replace(/^mailto:/i, '')}">${text}</a>`;
    return `<a href="${t}">${text}</a>`;
  });
  // Bare URLs (the leading class stops us matching inside an href="…" value).
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s)<]+)/g,
    (m, pre, url) => `${pre}<a href="${url}" target="_blank" rel="noopener">${url}</a>`);
  // Bare email addresses.
  s = s.replace(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g,
    (m, email) => `<a href="mailto:${email}">${email}</a>`);
  // Phone numbers like 423-243-0008.
  s = s.replace(/\b(\d{3}-\d{3}-\d{4})\b/g,
    (m, tel) => `<a href="tel:${tel.replace(/-/g, '')}">${tel}</a>`);
  return s;
}

/* Render an array of {t, b} runs to safe HTML: escape, honor bold, turn
 * `backtick` spans into <code>, and linkify references. */
function renderLegalRuns(runs) {
  if (!runs) return '';
  return runs.map(r => {
    let html = escapeHtml(r.t).replace(/`([^`]+)`/g, '<code>$1</code>');
    html = linkifyLegal(html);
    return r.b ? `<strong>${html}</strong>` : html;
  }).join('');
}

function renderLegal(slug) {
  const doc = LEGAL_DOCS[slug];
  const titleEl = document.getElementById('legalTitle');
  const datesEl = document.getElementById('legalDates');
  const switchEl = document.getElementById('legalSwitch');
  const contentEl = document.getElementById('legalContent');
  const noteEl = document.getElementById('legalFootNote');
  if (!doc || !contentEl) return;

  titleEl.textContent = doc.title;
  let dateLine = '';
  if (doc.effective) {
    dateLine = `Effective ${doc.effective}`;
    if (doc.updated && doc.updated !== doc.effective) dateLine += ` · Last updated ${doc.updated}`;
  }
  datesEl.textContent = dateLine;

  // Sibling-document switcher (tabs to the other legal docs).
  switchEl.innerHTML = LEGAL_ORDER.filter(s => LEGAL_DOCS[s]).map(s =>
    `<a class="legal-switch-link${s === slug ? ' active' : ''}" onclick="navigate('legal', '${s}')">${escapeHtml(LEGAL_NAV_LABELS[s] || LEGAL_DOCS[s].title)}</a>`
  ).join('');

  // Body: render blocks, grouping consecutive list items into <ul>.
  let html = '';
  let inList = false;
  doc.blocks.forEach(b => {
    if (b.k === 'li') {
      if (!inList) { html += '<ul class="legal-list">'; inList = true; }
      html += `<li>${renderLegalRuns(b.r)}</li>`;
      return;
    }
    if (inList) { html += '</ul>'; inList = false; }
    if (b.k === 'h2') html += `<h2>${escapeHtml(b.t)}</h2>`;
    else if (b.k === 'h3') html += `<h3>${escapeHtml(b.t)}</h3>`;
    else if (b.k === 'h4') html += `<h4>${escapeHtml(b.t)}</h4>`;
    else html += `<p>${renderLegalRuns(b.r)}</p>`;
  });
  if (inList) html += '</ul>';
  contentEl.innerHTML = html;

  noteEl.textContent = doc.updated ? `This document was last updated on ${doc.updated}.` : '';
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
    // Use the same tile photo as the hero background (behind the CSS mask).
    hero.style.setProperty('--hero-image', info.image ? `url('${info.image}')` : 'none');
  }

  setText('solEyebrow', 'Solution');
  setText('solTitle', info.name);
  setText('solLead', info.short_desc);
  setText('solApproach', info.approach);

  // Subsections that belong specifically to THIS solution (from the client's
  // per-solution associations, not the item's flat subsection list).
  const subs = Array.from(new Set(
    ITEMS.filter(item => item.associations && item.associations[name])
         .flatMap(item => item.associations[name])
  )).sort();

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
    const cardImage = solution.image ? `url('${escapeAttr(solution.image)}')` : 'none';
    return `
      <div class="solution-card${featureClass}" data-cat="${escapeAttr(solution.name)}" onclick="navigateToSolution('${escapeJs(solution.name)}')" style="--card-bg-1: ${solution.color_from}; --card-bg-2: ${solution.color_to}; --card-image: ${cardImage};">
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
/* 3 per page on desktop; 1 per page on mobile, since stacking 3 full
 * testimonials in one swipe-page makes that page many screens tall and
 * breaks the horizontal swipe gesture. Re-renders when crossing the breakpoint. */
function getTestimonialsPerPage() {
  return window.innerWidth <= 900 ? 1 : 3;
}

function renderTestimonials() {
  const grid = document.getElementById('testimonialsGrid');
  const dotsWrap = document.getElementById('testimonialsDots');
  if (!grid) return;

  const perPage = getTestimonialsPerPage();
  const pages = [];
  for (let i = 0; i < TESTIMONIALS.length; i += perPage) {
    pages.push(TESTIMONIALS.slice(i, i + perPage));
  }

  grid.innerHTML = pages.map(page => `
    <div class="testimonials-page">
      ${page.map(t => `
        <div class="testimonial">
          <span class="quote-mark">"</span>
          <blockquote>${escapeHtml(t.quote)}</blockquote>
          <div class="attribution">
            <strong>${escapeHtml(t.author_name)}</strong>
            ${escapeHtml(t.author_role)}
          </div>
        </div>
      `).join('')}
    </div>
  `).join('');

  if (dotsWrap) {
    dotsWrap.innerHTML = pages.map((_, i) => `
      <button type="button" class="testimonials-dot${i === 0 ? ' active' : ''}" data-index="${i}" aria-label="Page ${i + 1}"></button>
    `).join('');
    initCarousel(grid, dotsWrap, '.testimonials-dot');
  }
}

let lastTestimonialsPerPage = getTestimonialsPerPage();
window.addEventListener('resize', () => {
  const current = getTestimonialsPerPage();
  if (current !== lastTestimonialsPerPage) {
    lastTestimonialsPerPage = current;
    renderTestimonials();
  }
});


/* === FEATURED COLLECTIONS ===
 * WP-LOOP: Replace with WP_Query loop over Featured Collection CPT. */
function renderFeaturedCollections() {
  const grid = document.querySelector('.featured-grid');
  if (!grid) return;

  grid.innerHTML = FEATURED_COLLECTIONS.map(c => {
    const cardImage = c.image ? `url('${escapeAttr(c.image)}')` : 'none';
    return `
    <div class="featured-card" data-collection="${escapeAttr(c.id)}">
      <div class="featured-card-image" style="--bg-1: ${c.color_from}; --bg-2: ${c.color_to}; --card-image: ${cardImage};"></div>
      <div class="featured-card-body">
        <div class="featured-card-icon"><img src="${escapeAttr(c.icon_image)}" alt="" onerror="this.style.display='none'"></div>
        <div class="eyebrow">${escapeHtml(c.title)}</div>
        <h4>${escapeHtml(c.title)}</h4>
        <p>${escapeHtml(c.description)}</p>
      </div>
    </div>
  `;
  }).join('');
}


/* === PARTNERS ===
 * WP-LOOP: Replace with WP_Query loop over Partner CPT. */
function renderPartners() {
  const grid = document.getElementById('partnersGrid');
  const dotsWrap = document.getElementById('partnersDots');
  if (!grid) return;

  grid.innerHTML = PARTNERS.map(p => `
    <div class="partner-card">
      <img class="partner-logo" src="${escapeAttr(p.logo)}" alt="${escapeAttr(p.name)}" loading="lazy" onerror="this.replaceWith(Object.assign(document.createElement('span'), {className:'partner-fallback', textContent:'${escapeJs(p.name)}'}))">
    </div>
  `).join('');

  if (dotsWrap) {
    dotsWrap.innerHTML = PARTNERS.map((p, i) => `
      <button type="button" class="partners-dot${i === 0 ? ' active' : ''}" data-index="${i}" aria-label="${escapeAttr(p.name)}"></button>
    `).join('');
    initCarousel(grid, dotsWrap, '.partners-dot');
  }
}

/* Swipeable carousel (used by partners logos + testimonials): pagination dots
 * track which card is in view. IntersectionObserver reacts to actual visibility
 * rather than scroll-position math, so it stays correct across browsers/webviews
 * with quirky scroll events. */
function initCarousel(grid, dotsWrap, dotSelector) {
  const dots = [...dotsWrap.querySelectorAll(dotSelector)];
  const cards = [...grid.children];
  if (!dots.length || !cards.length) return;

  dots.forEach(dot => {
    dot.addEventListener('click', () => {
      const card = cards[Number(dot.dataset.index)];
      if (card) card.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    });
  });

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const index = cards.indexOf(entry.target);
      dots.forEach((d, i) => d.classList.toggle('active', i === index));
    });
  }, { root: grid, threshold: 0.6 });

  cards.forEach(card => observer.observe(card));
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

  // Filter subsections to only those that belong to the selected Solution
  // (using the client's per-solution associations, not the flat list).
  const subsSet = new Set();
  if (solValue) {
    ITEMS.filter(item => item.associations && item.associations[solValue])
         .forEach(item => item.associations[solValue].forEach(s => subsSet.add(s)));
  } else {
    ITEMS.forEach(item => item.subsections.forEach(s => subsSet.add(s)));
  }
  const subs = Array.from(subsSet);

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
  if (subFilter) {
    // When a Solution is also selected, the subsection must belong to that
    // Solution for this item (an exact client pairing), not just appear anywhere
    // in the item's flat subsection list.
    filtered = solFilter
      ? filtered.filter(item => item.associations?.[solFilter]?.includes(subFilter))
      : filtered.filter(item => item.subsections.includes(subFilter));
  }

  const countEl = document.getElementById('itemCount');
  if (countEl) countEl.textContent = filtered.length;

  const grid = document.getElementById('catalogGrid');
  if (!grid) return;

  grid.innerHTML = filtered.map(item => {
    const isInCart = cart.some(c => c.name === item.name && !c.custom);
    // Photo path is derived from the item slug. If no file exists yet, the
    // <img> removes itself on error and the letter placeholder shows through.
    // WP-DATA: In WordPress this becomes the item's featured image (the_post_thumbnail).
    const photo = `assets/images/catalog/${item.slug}.jpg`;
    return `
      <div class="item-card" data-item-name="${escapeAttr(item.name)}">
        <div class="item-image">
          <div class="item-icon">${escapeHtml(item.name.charAt(0))}</div>
          <img class="item-photo" src="${escapeAttr(photo)}" alt="${escapeAttr(item.name)}" loading="lazy" onerror="this.remove()">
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
