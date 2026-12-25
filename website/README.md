# website/ — Triad Masterclass Learning Portal

React 19 + Vite 6 + TypeScript + Tailwind CSS 4 + shadcn/ui-style components + React Router DOM v7 + React Three Fiber.

## Pages

| Route | Content |
| --- | --- |
| `/` | Hero, six learning tracks, PDF download buttons, triad overview |
| `/books` | Main Book, Companion Workbook, Student Guide readable online — chapter nav, full-text search, rigor-mode filter, syntax highlighting |
| `/tutorials` | The 9-part series verbatim from `../tutorials/` (served from `public/content/tutorials/`) |
| `/training` | Training kit with downloads and the condensed run of show |
| `/live-demo` | **TriadLab embedded** from `public/app/` in a sandboxed iframe — sandbox banner, Reset/Sandbox state (postMessage `triadlab:reset`), full-screen toggle, View Source + Open Tutorial Step links |
| `/game` | **Defense Grid** — 3D learning game (R3F): place SIEM/XDR/SOAR nodes, intercept waves, unsafe-automation scoring; best score → mastery tracker |
| `/library` | Dynamic content uploader & library — IndexedDB persistence, in-browser preview (images/video/PDF), JSON manifest export (metadata) and full export (base64 ≤ 4 MB), re-import |
| `/tracker` | Local mastery tracker — visited modules, lab completion, self-checks, game best score, JSON export/import, CSV + problem-bank export, print-styled worksheet output |

## Local development

```bash
npm ci
npm run dev        # http://localhost:5173
npm test           # (in ../app) — TriadLab engine suite
npm run check      # typecheck only
```

## Production build & local verification (GitHub Pages parity)

```bash
VITE_BASE=/siem-xdr-soar-triad/ npm run build && npx serve dist -s
# visit http://localhost:3000/siem-xdr-soar-triad/ and click through:
#  - /live-demo loads the embedded app inside the sandboxed frame
#  - deep link /books then hard-reload → 404.html fallback serves the SPA
```

Notes:
- `vite.config.ts` uses `const base = process.env.VITE_BASE ?? "/";` — no hard-coded subpaths anywhere.
- `scripts/postbuild.mjs` copies `dist/index.html` → `dist/404.html` (SPA fallback).
- Embedded app bundle lives in `public/app/` with **relative** asset paths (`base: "./"` in `app/vite.config.ts`), so it works at any subpath without knowing the repo name.
- `public/content/` holds the JSON block files for the reader (generated from the same source as the books) and the tutorial markdown.
- `public/downloads/` holds the book/guide/deck PDFs (staged from `../books` and `../training` — the workflow does this on CI; locally `cp ../books/*.pdf ../training/*.pdf public/downloads/`).
