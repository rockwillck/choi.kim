import { PROJECTS, getProjectBySlug, mergeProjectMeta } from './projects.js';
import { parseProjectMarkdown } from './markdown.js';
import { COMPILED_PROJECTS } from './projects-content.js';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function readNavTransition() {
  try {
    const raw = sessionStorage.getItem('choikim:navTransition');
    if (!raw) return null;
    sessionStorage.removeItem('choikim:navTransition');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeNavTransition(payload) {
  try {
    sessionStorage.setItem('choikim:navTransition', JSON.stringify(payload));
  } catch {
    // Ignore storage access restrictions.
  }
}

function transitionNavigate(href, leaveMode, nextTransitionPayload) {
  if (reducedMotion) {
    writeNavTransition(nextTransitionPayload);
    window.location.href = href;
    return;
  }
  if (document.body.dataset.leaving) return;
  writeNavTransition(nextTransitionPayload);
  document.body.dataset.leaving = leaveMode;
  const delay = leaveMode === 'zoom-out' ? 210 : 185;
  setTimeout(() => {
    window.location.href = href;
  }, delay);
}

// Reset leaving state cleanly if user navigates via browser Back/Forward (bfcache).
window.addEventListener('pageshow', () => {
  delete document.body.dataset.leaving;
});

async function loadProjectMarkdown(slug) {
  // Over HTTP, fetch live editable `content/projects/<slug>.md` so changes apply immediately.
  if (window.location.protocol !== 'file:') {
    try {
      const res = await fetch(`content/projects/${encodeURIComponent(slug)}.md`, {
        cache: 'no-cache',
      });
      if (res.ok) {
        const raw = await res.text();
        return parseProjectMarkdown(raw);
      }
    } catch {
      // Fall back to pre-compiled bundle below.
    }
  }
  return COMPILED_PROJECTS[slug] || null;
}

const EXT_ARROW_SVG = '<svg class="ext-arrow" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 9.5L9.5 2.5M4 2.5h5.5V8" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function setExternalLinkLabel(el, text) {
  el.textContent = text;
  el.insertAdjacentHTML('beforeend', EXT_ARROW_SVG);
}

function applyProjectToDom(project, parsed) {
  const merged = mergeProjectMeta(project, parsed?.meta);

  document.title = `${merged.title} — choi.kim`;

  const topExternal = document.getElementById('top-external-link');
  if (topExternal && merged.url) {
    topExternal.href = merged.url;
    setExternalLinkLabel(topExternal, merged.displayUrl || merged.url);
    topExternal.hidden = false;
  }

  const metaEl = document.getElementById('project-meta');
  if (metaEl) {
    metaEl.textContent = [merged.category, merged.year].filter(Boolean).join(' · ');
  }

  const titleEl = document.getElementById('project-title');
  if (titleEl) titleEl.textContent = merged.title;

  const subtitleEl = document.getElementById('project-subtitle');
  if (subtitleEl) {
    subtitleEl.textContent = merged.subtitle || '';
    subtitleEl.hidden = !merged.subtitle;
  }

  const figEl = document.querySelector('.project-figure');
  const imgLink = document.getElementById('project-image-link');
  const imgEl = document.getElementById('project-image');
  if (figEl) {
    figEl.hidden = Boolean(merged.hideHero);
  }
  if (imgLink && imgEl && !merged.hideHero) {
    imgLink.href = merged.url || '#';
    imgLink.style.setProperty('--card-bg', merged.cardBg || '#ffffff');
    imgLink.style.setProperty('--card-fit', merged.fit || 'cover');
    imgLink.dataset.fit = merged.fit || 'cover';
    imgEl.src = merged.image;
    imgEl.alt = merged.alt || merged.title;
  }

  const bodyEl = document.getElementById('project-body');
  if (bodyEl) {
    if (parsed?.html && parsed.html.trim()) {
      bodyEl.innerHTML = parsed.html;
    } else {
      bodyEl.replaceChildren();
      const paragraphs = [merged.summary, ...(merged.details || [])].filter(Boolean);
      paragraphs.forEach((text) => {
        const p = document.createElement('p');
        p.textContent = text;
        bodyEl.appendChild(p);
      });
    }
  }

  const actionsEl = document.getElementById('project-actions');
  if (actionsEl) {
    actionsEl.replaceChildren();

    if (merged.url) {
      const visit = document.createElement('a');
      visit.className = 'text-link project-action-primary';
      visit.href = merged.url;
      visit.target = '_blank';
      visit.rel = 'noopener noreferrer';
      setExternalLinkLabel(visit, `Visit ${merged.displayUrl || merged.title}`);
      actionsEl.appendChild(visit);
    }

    if (merged.repoUrl && merged.repoUrl !== merged.url) {
      const repo = document.createElement('a');
      repo.className = 'text-link';
      repo.href = merged.repoUrl;
      repo.target = '_blank';
      repo.rel = 'noopener noreferrer';
      setExternalLinkLabel(repo, 'Source on GitHub');
      actionsEl.appendChild(repo);
    }
  }
}

async function renderProjectPage() {
  const incoming = readNavTransition();
  if (incoming?.type === 'zoom-in') {
    document.body.dataset.transition = 'zoom-in';
  } else {
    document.body.dataset.transition = 'fade';
  }

  const params = new URLSearchParams(window.location.search);
  const hashSlug = decodeURIComponent(window.location.hash.replace(/^#/, '').trim());
  let storedSlug = null;
  try {
    storedSlug = sessionStorage.getItem('choikim:lastProjectSlug');
  } catch {
    storedSlug = null;
  }
  const requestedSlug = params.get('p') || hashSlug || incoming?.slug || storedSlug || null;
  const project = requestedSlug ? getProjectBySlug(requestedSlug) : PROJECTS[0];

  const article = document.getElementById('project-article');
  const notFound = document.getElementById('project-not-found');
  const pager = document.getElementById('project-pager');

  // Wire "← Back" link: return cleanly to `projects.html` if opened from the mobile gallery,
  // otherwise trigger reverse zoom-out transition back onto this project's favicon in the room.
  const backLink = document.querySelector('.project-topbar a[href="index.html"]');
  if (backLink) {
    let backTo = null;
    try {
      backTo = sessionStorage.getItem('choikim:backTo');
    } catch {}
    if (backTo === 'projects.html') {
      backLink.href = 'projects.html';
      backLink.textContent = '← Project Gallery';
    }
    backLink.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      if (backTo === 'projects.html') {
        transitionNavigate('projects.html', 'fade', { type: 'fade' });
        return;
      }
      const returnSlug = project ? project.slug : PROJECTS[0].slug;
      transitionNavigate('index.html', 'zoom-out', { type: 'zoom-out', slug: returnSlug });
    });
  }

  if (!project) {
    document.title = 'Not found — choi.kim';
    if (notFound) notFound.hidden = false;
    return;
  }

  try {
    sessionStorage.setItem('choikim:lastProjectSlug', project.slug);
  } catch {
    // Ignore storage access restrictions.
  }
  // If a clean-URL host stripped `?p=<slug>`, preserve `#<slug>` in the URL bar so refresh/bookmark keeps the right project.
  if (!params.get('p') && window.location.hash !== `#${project.slug}`) {
    try {
      history.replaceState(null, '', `${window.location.pathname}#${encodeURIComponent(project.slug)}`);
    } catch {
      // Ignore history restrictions on file://.
    }
  }

  // Paint instant fallback immediately (zero blank flash), then swap in live .md if newer.
  const initialCompiled = COMPILED_PROJECTS[project.slug] || null;
  applyProjectToDom(project, initialCompiled);

  // Previous / Next project navigation with clean fade transitions.
  const idx = PROJECTS.findIndex((p) => p.slug === project.slug);
  const prev = PROJECTS[(idx - 1 + PROJECTS.length) % PROJECTS.length];
  const next = PROJECTS[(idx + 1) % PROJECTS.length];

  const prevLink = document.getElementById('prev-project');
  const nextLink = document.getElementById('next-project');
  if (prevLink && nextLink && pager) {
    const prevEnc = encodeURIComponent(prev.slug);
    const nextEnc = encodeURIComponent(next.slug);
    const prevHref = `project.html?p=${prevEnc}#${prevEnc}`;
    const nextHref = `project.html?p=${nextEnc}#${nextEnc}`;
    prevLink.href = prevHref;
    prevLink.textContent = `← ${prev.title}`;
    nextLink.href = nextHref;
    nextLink.textContent = `${next.title} →`;

    prevLink.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      try { sessionStorage.setItem('choikim:lastProjectSlug', prev.slug); } catch {}
      transitionNavigate(prevHref, 'fade', { type: 'fade', slug: prev.slug });
    });
    nextLink.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      try { sessionStorage.setItem('choikim:lastProjectSlug', next.slug); } catch {}
      transitionNavigate(nextHref, 'fade', { type: 'fade', slug: next.slug });
    });

    pager.hidden = false;
  }

  if (article) article.hidden = false;

  // Fetch live editable `.md` over HTTP so edits take effect without any build step!
  const liveParsed = await loadProjectMarkdown(project.slug);
  if (liveParsed && liveParsed !== initialCompiled) {
    applyProjectToDom(project, liveParsed);
  }
}

renderProjectPage();
window.addEventListener('hashchange', () => {
  renderProjectPage();
});
