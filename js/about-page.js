import { parseProjectMarkdown } from './markdown.js';
import { COMPILED_ABOUT } from './projects-content.js';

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

function transitionBack(href) {
  if (reducedMotion) {
    window.location.href = href;
    return;
  }
  if (document.body.dataset.leaving) return;
  document.body.dataset.leaving = 'zoom-out';
  setTimeout(() => {
    window.location.href = href;
  }, 200);
}

window.addEventListener('pageshow', () => {
  delete document.body.dataset.leaving;
});

async function loadAboutMarkdown() {
  if (window.location.protocol !== 'file:') {
    try {
      const res = await fetch('content/about.md', { cache: 'no-cache' });
      if (res.ok) {
        const raw = await res.text();
        return parseProjectMarkdown(raw);
      }
    } catch {
      // Fall back to compiled bundle below.
    }
  }
  return COMPILED_ABOUT || null;
}

const SOCIAL_ICONS = {
  instagram: {
    label: 'Instagram',
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>',
  },
  linkedin: {
    label: 'LinkedIn',
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="2.5" width="19" height="19" rx="3.5"/><path d="M8 10.5v6"/><circle cx="8" cy="7.3" r="1" fill="currentColor" stroke="none"/><path d="M12 16.5v-6m0 2.2c0-1.5 1.1-2.4 2.4-2.4 1.5 0 2.1 1 2.1 2.6v3.6"/></svg>',
  },
  x: {
    label: 'X',
    svg: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
  },
  email: {
    label: 'Email',
    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="m3.5 6 8.5 6.8L20.5 6"/></svg>',
  },
  github: {
    label: 'GitHub',
    svg: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z"/></svg>',
  },
};

function applyAboutToDom(parsed) {
  const meta = parsed?.meta || {};
  const title = meta.title || 'William Choi-Kim';
  document.title = 'About — choi.kim';

  const metaEl = document.getElementById('about-meta');
  if (metaEl) {
    metaEl.textContent = meta.meta || 'About';
  }

  const titleEl = document.getElementById('about-title');
  if (titleEl) titleEl.textContent = title;

  const subtitleEl = document.getElementById('about-subtitle');
  if (subtitleEl) {
    subtitleEl.textContent = meta.subtitle || '';
    subtitleEl.hidden = !meta.subtitle;
  }

  // Render crisp monochrome social & contact icons (Instagram, LinkedIn, X, Email, GitHub)
  const socialEl = document.getElementById('about-social-icons');
  if (socialEl) {
    socialEl.replaceChildren();
    const entries = [
      { key: 'instagram', href: meta.instagram, title: 'Instagram (@william_choikim)' },
      { key: 'linkedin', href: meta.linkedin, title: 'LinkedIn' },
      { key: 'x', href: meta.x, title: 'X' },
      { key: 'email', href: meta.email ? `mailto:${meta.email}` : null, title: meta.email || 'Email' },
      { key: 'github', href: meta.github, title: 'GitHub (@rockwillck)' },
    ].filter((item) => Boolean(item.href));

    entries.forEach((item) => {
      const icon = SOCIAL_ICONS[item.key];
      if (!icon) return;
      const a = document.createElement('a');
      a.className = 'social-icon-link';
      a.href = item.href;
      a.setAttribute('aria-label', item.title);
      a.title = item.title;
      if (/^https?:\/\//i.test(item.href)) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      a.innerHTML = icon.svg;
      socialEl.appendChild(a);
    });
    socialEl.hidden = entries.length === 0;
  }

  const figEl = document.getElementById('about-figure');
  const frameEl = document.getElementById('about-image-frame');
  const imgEl = document.getElementById('about-image');
  if (figEl && frameEl && imgEl) {
    if (meta.image) {
      frameEl.style.setProperty('--card-bg', meta.cardBg || '#ffffff');
      frameEl.style.setProperty('--card-fit', meta.fit || 'cover');
      imgEl.src = meta.image;
      imgEl.alt = meta.alt || title;
      figEl.hidden = false;
    } else {
      figEl.hidden = true;
    }
  }

  const bodyEl = document.getElementById('about-body');
  if (bodyEl && parsed?.html) {
    bodyEl.innerHTML = parsed.html;
  }

  const EXT_ARROW_SVG = '<svg class="ext-arrow" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 9.5L9.5 2.5M4 2.5h5.5V8" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const topLink = document.getElementById('about-top-link');
  if (topLink && meta.github) {
    topLink.href = meta.github;
    topLink.textContent = meta.github.replace(/^https?:\/\//, '');
    topLink.insertAdjacentHTML('beforeend', EXT_ARROW_SVG);
  }

  const actionsEl = document.getElementById('about-actions');
  if (actionsEl) {
    actionsEl.replaceChildren();
    const links = [
      meta.wallpapers ? { label: 'Wallpapers', href: meta.wallpapers, primary: true, external: true } : null,
      meta.email ? { label: meta.email, href: `mailto:${meta.email}`, primary: false, external: false } : null,
    ].filter(Boolean);

    links.forEach((item) => {
      const a = document.createElement('a');
      a.className = item.primary ? 'text-link project-action-primary' : 'text-link';
      a.href = item.href;
      if (/^https?:\/\//i.test(item.href)) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      a.textContent = item.label;
      if (item.external) a.insertAdjacentHTML('beforeend', EXT_ARROW_SVG);
      actionsEl.appendChild(a);
    });
    actionsEl.hidden = links.length === 0;
  }
}

async function renderAboutPage() {
  const incoming = readNavTransition();
  document.body.dataset.transition = incoming?.type === 'zoom-in' ? 'zoom-in' : 'fade';

  const backLink = document.querySelector('.project-topbar a[href="index.html"]');
  if (backLink) {
    backLink.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      transitionBack('index.html');
    });
  }

  const article = document.getElementById('about-article');
  if (COMPILED_ABOUT) {
    applyAboutToDom(COMPILED_ABOUT);
    if (article) article.hidden = false;
  }

  const live = await loadAboutMarkdown();
  if (live) {
    applyAboutToDom(live);
    if (article) article.hidden = false;
  }
}

renderAboutPage();
