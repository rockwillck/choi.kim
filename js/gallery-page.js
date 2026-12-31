import { PROJECTS, PROJECT_GROUPS, mergeProjectMeta } from './projects.js';
import { COMPILED_PROJECTS } from './projects-content.js';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Importance-ordered sequence matching William's 3 tiers (most important first)
const PRIORITY_ORDER = [
  'ep1',
  'snickerdoodle',
  'oswin',
  'cbn2path',
  'smilesdb',
  'cycles',
  'pookbook',
  'hewwo-html',
  'pythagora',
  'hwalgi',
  'passionfruit',
  'swoosh',
  'record',
  'empire-vis',
  'chitter',
  'empty-streets',
];

function transitionNavigate(href) {
  if (reducedMotion) {
    window.location.href = href;
    return;
  }
  if (document.body.dataset.leaving) return;
  document.body.dataset.leaving = 'fade';
  setTimeout(() => {
    window.location.href = href;
  }, 185);
}

window.addEventListener('pageshow', () => {
  delete document.body.dataset.leaving;
});

function initGallery() {
  const filtersEl = document.getElementById('gallery-filters');
  const gridEl = document.getElementById('gallery-grid');
  const backLink = document.getElementById('gallery-back-link');
  if (!gridEl) return;

  if (backLink) {
    backLink.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      try {
        sessionStorage.removeItem('choikim:backTo');
      } catch {}
      transitionNavigate('index.html');
    });
  }

  const ordered = [...PROJECTS]
    .map((p) => mergeProjectMeta(p, COMPILED_PROJECTS[p.slug]?.meta))
    .sort((a, b) => {
      const ia = PRIORITY_ORDER.indexOf(a.slug);
      const ib = PRIORITY_ORDER.indexOf(b.slug);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });

  let activeGroup = 'all';

  const groupDefs = [{ id: 'all', label: 'All' }, ...PROJECT_GROUPS.map((g) => ({
    id: g.id,
    label: g.id === 'ai' ? 'AI' : g.label.charAt(0).toUpperCase() + g.label.slice(1),
  }))];

  const filterButtons = [];
  if (filtersEl) {
    groupDefs.forEach((g) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gallery-filter-btn';
      btn.textContent = g.label;
      btn.dataset.active = g.id === activeGroup ? 'true' : 'false';
      btn.addEventListener('click', () => {
        activeGroup = g.id;
        filterButtons.forEach((b) => {
          b.dataset.active = b.dataset.group === activeGroup ? 'true' : 'false';
        });
        renderGrid();
      });
      btn.dataset.group = g.id;
      filtersEl.appendChild(btn);
      filterButtons.push(btn);
    });
  }

  function renderGrid() {
    const items = activeGroup === 'all'
      ? ordered
      : ordered.filter((p) => p.group === activeGroup);

    gridEl.replaceChildren();
    items.forEach((proj, idx) => {
      const li = document.createElement('li');
      li.className = 'gallery-item';

      const slugEnc = encodeURIComponent(proj.slug);
      const href = `project.html?p=${slugEnc}#${slugEnc}`;

      const a = document.createElement('a');
      a.className = 'gallery-card';
      a.href = href;
      a.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        try {
          sessionStorage.setItem('choikim:lastProjectSlug', proj.slug);
          sessionStorage.setItem('choikim:backTo', 'projects.html');
          sessionStorage.setItem('choikim:navTransition', JSON.stringify({ type: 'fade', slug: proj.slug }));
        } catch {}
        transitionNavigate(href);
      });

      const sq = document.createElement('div');
      sq.className = 'gallery-square';
      sq.style.setProperty('--card-bg', proj.cardBg || '#ffffff');
      sq.style.setProperty('--card-fit', proj.fit || 'cover');

      const img = document.createElement('img');
      img.className = 'gallery-thumb';
      img.src = proj.image;
      img.alt = proj.alt || proj.title;
      img.loading = idx < 6 ? 'eager' : 'lazy';
      img.decoding = 'async';
      sq.appendChild(img);

      if (proj.favicon) {
        const badge = document.createElement('span');
        badge.className = 'gallery-fav-badge';
        badge.style.setProperty('--fav-bg', proj.favBg || '#ffffff');
        const fav = document.createElement('img');
        fav.src = proj.favicon;
        fav.alt = '';
        fav.setAttribute('aria-hidden', 'true');
        fav.loading = 'lazy';
        fav.decoding = 'async';
        badge.appendChild(fav);
        sq.appendChild(badge);
      }

      const meta = document.createElement('div');
      meta.className = 'gallery-card-meta';

      const title = document.createElement('h2');
      title.className = 'gallery-card-title';
      title.textContent = proj.title;

      const sub = document.createElement('p');
      sub.className = 'gallery-card-sub';
      sub.textContent = proj.subtitle || proj.category || '';

      meta.appendChild(title);
      if (sub.textContent) meta.appendChild(sub);

      a.appendChild(sq);
      a.appendChild(meta);
      li.appendChild(a);
      gridEl.appendChild(li);
    });
  }

  renderGrid();
}

initGallery();
