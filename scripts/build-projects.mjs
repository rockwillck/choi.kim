#!/usr/bin/env node
/**
 * Full-site Markdown compiler & static builder for CHOIKIMv2.
 *
 * Usage:
 *   npm run build        (or: node scripts/build-projects.mjs)
 *     1. Compiles every `content/projects/*.md` -> `js/projects-content.js`
 *        (baking HTML + frontmatter overrides including `favicon` & `image`).
 *     2. Syncs the `<noscript>` gallery in `index.html` from Markdown frontmatter.
 *     3. Verifies every local `favicon` and `image` filepath exists on disk.
 *
 *   npm run build:dist   (or: node scripts/build-projects.mjs --dist)
 *     Runs all of the above and outputs a clean deployable static site in `dist/`
 *     (excluding large `.blend` source files and build scripts).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseProjectMarkdown } from '../js/markdown.js';
import { PROJECTS, mergeProjectMeta } from '../js/projects.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const mdDir = path.join(rootDir, 'content', 'projects');
const outFile = path.join(rootDir, 'js', 'projects-content.js');
const indexFile = path.join(rootDir, 'index.html');
const emitDist = process.argv.includes('--dist');

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const files = fs
  .readdirSync(mdDir)
  .filter((f) => f.endsWith('.md'))
  .sort();

const compiled = {};
const warnings = [];

for (const file of files) {
  const slug = file.slice(0, -3);
  const raw = fs.readFileSync(path.join(mdDir, file), 'utf8');
  const parsed = parseProjectMarkdown(raw);
  compiled[slug] = parsed;

  // Verify local `favicon` and `image` filepaths exist on disk
  for (const field of ['favicon', 'image']) {
    const val = parsed.meta?.[field];
    if (
      typeof val === 'string' &&
      val.trim() &&
      val.trim() !== 'none' &&
      !/^https?:\/\//i.test(val.trim()) &&
      !/^data:/i.test(val.trim())
    ) {
      const resolvedPath = path.join(rootDir, val.trim());
      if (!fs.existsSync(resolvedPath)) {
        warnings.push(`${file}: ${field} "${val.trim()}" not found on disk`);
      }
    }
  }
}

// 1) Compile optional `content/about.md`
const aboutMdPath = path.join(rootDir, 'content', 'about.md');
const compiledAbout = fs.existsSync(aboutMdPath)
  ? parseProjectMarkdown(fs.readFileSync(aboutMdPath, 'utf8'))
  : null;

// 2) Write compiled JS bundle (used instantly by index.html, project.html, about.html + offline file://)
const banner =
  `// Auto-generated from content/projects/*.md & content/about.md by scripts/build-projects.mjs.\n` +
  `// Live HTTP loads also check the raw .md files; run \`npm run build\` to bake updates into the site.\n`;
fs.writeFileSync(
  outFile,
  `${banner}export const COMPILED_PROJECTS = ${JSON.stringify(compiled, null, 2)};\n\nexport const COMPILED_ABOUT = ${JSON.stringify(compiledAbout, null, 2)};\n`,
  'utf8'
);

// 2) Sync `<noscript>` fallback links in index.html with resolved Markdown images & titles
if (fs.existsSync(indexFile)) {
  const html = fs.readFileSync(indexFile, 'utf8');
  const items = PROJECTS.map((p) => {
    const merged = mergeProjectMeta(p, compiled[p.slug]?.meta);
    const slugEnc = encodeURIComponent(merged.slug);
    return `          <li><a href="project.html?p=${slugEnc}#${slugEnc}"><img src="${escapeHtmlAttr(merged.image)}" alt="${escapeHtmlAttr(merged.title)}" width="1200" height="900"></a></li>`;
  }).join('\n');

  const updatedHtml = html.replace(
    /(<noscript>\s*<section class="fallback-grid"[^>]*>\s*<ul[^>]*>\n)([\s\S]*?)(\n\s*<\/ul>\s*<\/section>\s*<\/noscript>)/,
    `$1${items}$3`
  );
  if (updatedHtml !== html) {
    fs.writeFileSync(indexFile, updatedHtml, 'utf8');
  }
}

console.log(`Compiled ${files.length} Markdown files -> ${path.relative(rootDir, outFile)}`);
if (warnings.length) {
  console.warn('\nWarnings (missing local asset paths):');
  for (const w of warnings) console.warn('  - ' + w);
}

// 3) Optional clean deployable `dist/` export (`npm run build:dist`)
if (emitDist) {
  const distDir = path.join(rootDir, 'dist');
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distDir, { recursive: true });

  const copyDirFiltered = (src, dest) => {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
      if (entry.name.endsWith('.blend') || entry.name.endsWith('.blend1')) continue;
      const srcPath = path.join(src, entry.name);
      const destPath = path.join(dest, entry.name);
      if (entry.isDirectory()) {
        copyDirFiltered(srcPath, destPath);
      } else {
        fs.copyFileSync(srcPath, destPath);
      }
    }
  };

  for (const rootFile of ['index.html', 'projects.html', 'project.html', 'about.html']) {
    if (fs.existsSync(path.join(rootDir, rootFile))) {
      fs.copyFileSync(path.join(rootDir, rootFile), path.join(distDir, rootFile));
    }
  }
  for (const dir of ['styles', 'js', 'assets']) {
    copyDirFiltered(path.join(rootDir, dir), path.join(distDir, dir));
  }
  copyDirFiltered(path.join(rootDir, 'content', 'projects'), path.join(distDir, 'content', 'projects'));
  if (fs.existsSync(aboutMdPath)) {
    fs.copyFileSync(aboutMdPath, path.join(distDir, 'content', 'about.md'));
  }

  console.log(`Built clean static site -> ${path.relative(rootDir, distDir)}/ (excluding .blend source files)`);
}
