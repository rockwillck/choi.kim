# Writing Project Info Pages & Building the Site

Each project's landing-page icon, hover preview, and detail page (`project.html?p=<slug>`) are driven by its matching Markdown file in `content/projects/<slug>.md`, and the About Me page (`about.html`, opened by clicking William on the carpet) is driven by `content/about.md`.

---

## Building from Markdown to Full Site

- **Live local preview (edits apply on refresh, no build needed):**
  ```bash
  npm run dev
  ```
  Opens a zero-dependency local server at `http://127.0.0.1:4173/`.

- **Compile Markdown into the site in-place (for GitHub Pages / root deploys / offline `file://`):**
  ```bash
  npm run build
  ```
  Compiles all `content/projects/*.md` into `js/projects-content.js`, syncs the `<noscript>` fallback in `index.html`, and checks that every local `favicon` and `image` filepath exists.

- **Build a clean deployable `dist/` folder (for Netlify, Cloudflare Pages, Vercel, etc.):**
  ```bash
  npm run build:dist
  ```
  Runs the full build and writes a clean static site into `dist/` (automatically excluding the large `fisheye-room.blend` source file and `scripts/`).

---

## Modified-Markdown Syntax

### 1. Frontmatter (controls favicon, preview image, title, links & styling)

```markdown
---
title: snickerdoodle
subtitle: A from-scratch Text-to-Speech model under 26M parameters built natively for NPU & CPU.
year: 2026
category: Voice AI · NPU / CPU
url: https://snickerdoodle.choi.kim/
displayUrl: snickerdoodle.choi.kim
repoUrl: https://github.com/rockwillck/snickerdoodle
favicon: assets/favicons/snickerdoodle.png
favBg: "#ffffff"
favPad: 0.08
image: assets/projects/snickerdoodle.png
fit: contain
cardBg: "#ffffff"
hideHero: false
---
```

- **`favicon`**: Path to the floor icon image on the landing page (e.g. `assets/favicons/my-icon.png` or `.svg`/`.webp`). Set `favicon: none` to use the typographic monogram (`monogram`, `favBg`, `favInk`) instead.
- **`favBg`** / **`favPad`**: Tile background hex color and padding ratio (`0` = full-bleed cover, `0.08`–`0.18` = framed margin).
- **`image`** / **`fit`** / **`cardBg`**: Preview & detail-page hero image path, `cover` or `contain`, and frame background color.

### 2. Standard Markdown

- Headings: `## Section`, `### Subsection`, `#### Label`
- Emphasis: `**bold**`, `*italic*`, `~~strike~~`, `` `inline code` ``
- Links: `[snickerdoodle.choi.kim](https://snickerdoodle.choi.kim/)` (external links open in a new tab automatically)
- Lists (`- item` or `1. item`), blockquotes (`> quote`), fenced code blocks (` ``` `), and dividers (`---`)

### 3. Captioned & Layout-Aware Images

```markdown
![Caption text shown in italic below](assets/projects/example.png)
![Full-width breakout image | wide](assets/projects/example.png)
![Letterboxed screenshot | contain](assets/projects/example.png)
![Combined flags | wide contain](assets/projects/example.png)
```

### 4. Multi-Image Gallery

```markdown
::: gallery
![First view](assets/projects/a.png)
![Second view](assets/projects/b.png)
:::
```

### 5. Editorial Note / Callout

```markdown
::: note Optional Heading
Body text with **bold**, *italic*, and [links](https://example.com).
:::
```

### 6. Raw HTML Passthrough

Drop any HTML block (`<video>`, `<audio>`, `<iframe>`, `<figure>`, `<details>`, `<table>`, etc.) straight into the file separated by blank lines and it renders untouched.
