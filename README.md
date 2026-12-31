# choi.kim

Personal website for William Choi-Kim ([choi.kim](https://choi.kim)).

## Editing content

- Project pages live in `content/projects/<slug>.md` (YAML frontmatter + Markdown body).
- The About page lives in `content/about.md`.
- Run `npm run build` after editing Markdown files to update `js/projects-content.js` and the `<noscript>` fallback in `index.html`.

## Local development

```bash
npm run dev
```

Serves the site locally at `http://127.0.0.1:4173`.
