/**
 * Lightweight Modified-Markdown -> HTML compiler for CHOIKIMv2 project pages.
 *
 * Supported syntax:
 *  - Optional YAML-like frontmatter (`---` ... `---`) for overriding title,
 *    subtitle, year, category, url, displayUrl, repoUrl, image, fit, cardBg,
 *    alt, or hideHero.
 *  - Standard Markdown: headings (`#`..`####`), paragraphs, **bold**, *italic*,
 *    ~~strikethrough~~, `inline code`, fenced ```code``` blocks, [links](url),
 *    bullet & numbered lists, > blockquotes, and --- horizontal rules.
 *  - Modified-Markdown portfolio extensions:
 *      ![Caption text](path)                  -> captioned figure
 *      ![Caption | wide](path)                -> full-width breakout figure
 *      ![Caption | contain](path)             -> object-fit: contain figure
 *      ![Caption | wide contain](path)        -> combined flags
 *      ::: gallery ... :::                    -> responsive multi-image grid
 *      ::: note Optional Heading ... :::      -> editorial callout note
 *  - Raw HTML passthrough (blocks starting with `<tag ...>` or inline HTML).
 */

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/'/g, '&#39;');
}

function isSafeUrl(url) {
  const trimmed = String(url || '').trim();
  if (!trimmed) return false;
  if (/^(javascript|vbscript|data):/i.test(trimmed)) return false;
  return true;
}

/**
 * Parse optional YAML-style frontmatter at top of a Markdown file.
 */
export function parseFrontmatter(raw) {
  const text = String(raw || '').replace(/\r\n?/g, '\n');
  const match = text.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!match) {
    return { meta: {}, body: text };
  }

  const meta = {};
  const lines = match[1].split('\n');
  for (const line of lines) {
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].trim();
    let val = m[2].trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    } else if (val === 'true') {
      val = true;
    } else if (val === 'false') {
      val = false;
    }
    meta[key] = val;
  }

  return {
    meta,
    body: text.slice(match[0].length),
  };
}

function renderFigure(altSpec, src) {
  if (!isSafeUrl(src)) return '';
  const parts = altSpec.split('|');
  const caption = (parts[0] || '').trim();
  const flagStr = (parts.slice(1).join(' ') || '').toLowerCase();
  const flags = flagStr.split(/\s+/).filter(Boolean);

  const classes = ['md-figure'];
  if (flags.includes('wide')) classes.push('md-figure--wide');
  if (flags.includes('contain')) classes.push('md-figure--contain');
  if (flags.includes('borderless')) classes.push('md-figure--borderless');

  const safeSrc = escapeAttr(src.trim());
  const safeAlt = escapeAttr(caption || 'Project image');
  const captionHtml = caption
    ? `<figcaption>${renderInline(caption)}</figcaption>`
    : '';

  return `<figure class="${classes.join(' ')}"><div class="md-figure-frame"><img src="${safeSrc}" alt="${safeAlt}" loading="lazy"></div>${captionHtml}</figure>`;
}

/**
 * Render inline Markdown formatting while preserving inline `<code>` and raw HTML tags.
 */
export function renderInline(text) {
  const placeholders = [];
  const stash = (html) => {
    const idx = placeholders.length;
    placeholders.push(html);
    return `\u0000P${idx}\u0000`;
  };

  // 1) Stash inline code spans first so nothing inside gets parsed
  let s = String(text || '').replace(/`([^`\n]+)`/g, (_, code) =>
    stash(`<code>${escapeHtml(code)}</code>`)
  );

  // 2) Stash inline raw HTML tags (e.g. <kbd>, <sup>, <sub>, <br>, <span ...>, <a ...>)
  s = s.replace(/<\/?[a-zA-Z][a-zA-Z0-9-]*(?:\s+[^<>]*)?\/?>/g, (tag) => stash(tag));

  // 3) Escape remaining HTML special chars
  s = escapeHtml(s);

  // 4) Inline images ![alt](src)
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, url) => {
    if (!isSafeUrl(url)) return '';
    return stash(
      `<img class="md-inline-img" src="${escapeAttr(url)}" alt="${escapeAttr(alt)}" loading="lazy">`
    );
  });

  // 5) Links [label](url)
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
    if (!isSafeUrl(url)) return label;
    const isExternal = /^https?:\/\//i.test(url);
    const extra = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
    return stash(`<a href="${escapeAttr(url)}"${extra}>${renderInline(label)}</a>`);
  });

  // 6) Bold+Italic, Bold, Italic, Strikethrough
  s = s.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  s = s.replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');
  s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');

  // 7) Restore stashed HTML/code tokens
  s = s.replace(/\u0000P(\d+)\u0000/g, (_, idx) => placeholders[Number(idx)] ?? '');
  return s;
}

const RAW_HTML_BLOCK_RE =
  /^<(?:div|section|article|aside|figure|figcaption|video|audio|iframe|table|thead|tbody|tr|details|summary|p|ul|ol|blockquote|pre|hr|style|svg|canvas|form)\b/i;

function isBlockStarter(line) {
  const t = line.trim();
  if (!t) return true;
  if (/^#{1,4}\s+/.test(t)) return true;
  if (/^```/.test(t)) return true;
  if (/^:::\s*/.test(t)) return true;
  if (/^(?:---+|\*\*\*+|___+)$/.test(t)) return true;
  if (/^>\s?/.test(t)) return true;
  if (/^[-*+]\s+/.test(t)) return true;
  if (/^\d+\.\s+/.test(t)) return true;
  if (/^!\[[^\]]*\]\([^)\s]+\)\s*$/.test(t)) return true;
  if (RAW_HTML_BLOCK_RE.test(t)) return true;
  return false;
}

function renderBlocks(markdown) {
  const lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // 1) Fenced code block ```lang ... ```
    const fenceMatch = trimmed.match(/^```([A-Za-z0-9_+-]*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1] || '';
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // skip closing ```
      const langAttr = lang ? ` class="language-${escapeAttr(lang)}"` : '';
      out.push(`<pre class="md-code"><code${langAttr}>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // 2) Custom container block ::: gallery / ::: note [Title] ... :::
    const containerMatch = trimmed.match(/^:::\s*([A-Za-z0-9_-]+)(?:\s+(.*))?$/);
    if (containerMatch) {
      const kind = containerMatch[1].toLowerCase();
      const title = (containerMatch[2] || '').trim();
      const innerLines = [];
      i++;
      while (i < lines.length && lines[i].trim() !== ':::') {
        innerLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++; // skip closing :::

      if (kind === 'gallery') {
        const items = [];
        for (const l of innerLines) {
          const im = l.trim().match(/^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/);
          if (im) items.push(renderFigure(im[1], im[2]));
        }
        if (items.length) {
          out.push(`<div class="md-gallery">${items.join('')}</div>`);
        }
      } else if (kind === 'note' || kind === 'callout') {
        const titleHtml = title ? `<p class="md-note-title">${renderInline(title)}</p>` : '';
        out.push(`<aside class="md-note">${titleHtml}${renderBlocks(innerLines.join('\n'))}</aside>`);
      } else {
        out.push(`<div class="md-block md-block--${escapeAttr(kind)}">${renderBlocks(innerLines.join('\n'))}</div>`);
      }
      continue;
    }

    // 3) Raw HTML block passthrough (until blank line)
    if (RAW_HTML_BLOCK_RE.test(trimmed)) {
      const htmlLines = [rawLine];
      i++;
      while (i < lines.length && lines[i].trim() !== '') {
        htmlLines.push(lines[i]);
        i++;
      }
      out.push(htmlLines.join('\n'));
      continue;
    }

    // 4) Horizontal rule
    if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
      out.push('<hr class="md-hr">');
      i++;
      continue;
    }

    // 5) Headings (# normalized to <h2> since page title is <h1>)
    const headMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (headMatch) {
      const level = Math.min(4, Math.max(2, headMatch[1].length));
      out.push(`<h${level}>${renderInline(headMatch[2].trim())}</h${level}>`);
      i++;
      continue;
    }

    // 6) Standalone image figure ![Caption | wide contain](src)
    const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/);
    if (imgMatch) {
      out.push(renderFigure(imgMatch[1], imgMatch[2]));
      i++;
      continue;
    }

    // 7) Blockquote (> ...)
    if (/^>\s?/.test(trimmed)) {
      const quoteLines = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      out.push(`<blockquote class="md-quote">${renderBlocks(quoteLines.join('\n'))}</blockquote>`);
      continue;
    }

    // 8) Unordered list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*+]\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^[-*+]\s+/, ''))}</li>`);
        i++;
      }
      out.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // 9) Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${renderInline(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`);
        i++;
      }
      out.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // 10) Paragraph (collect contiguous non-starter lines)
    const paraLines = [trimmed];
    i++;
    while (i < lines.length && !isBlockStarter(lines[i])) {
      paraLines.push(lines[i].trim());
      i++;
    }
    out.push(`<p>${renderInline(paraLines.join(' '))}</p>`);
  }

  return out.join('\n');
}

/**
 * Compile a modified-Markdown project document into `{ meta, html }`.
 */
export function parseProjectMarkdown(source) {
  const { meta, body } = parseFrontmatter(source);
  const html = renderBlocks(body);
  return { meta, html };
}
