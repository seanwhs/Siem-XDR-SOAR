# SIEM–XDR–SOAR Triad Masterclass — Repository

**Engineering the Modern Security Decision System.** A complete, FOSS educational ecosystem for the SIEM–XDR–SOAR triad: two books, a nine-part tutorial series that builds a real reference application, a 66-slide facilitator deck with trainer and student guides, a fully client-side SOC simulator embedded in an interactive learning portal, and a 3D learning game — all packaged for GitHub Pages.

> **Draft Edition.** All content is complete; the books, guides, and deck carry the Draft Edition label on covers and running headers.

## What's in this repository

| Path | What it is |
| --- | --- |
| `books/main-book.docx` + `.pdf` | The Main Book — 12 modules + glossary + author bio (Draft Edition) |
| `books/companion-workbook.docx` + `.pdf` | 12 labs, architecture worksheets, rubrics, complete answer key |
| `training/slide-deck.pptx` + `.pdf` | 66 widescreen slides with full speaker notes, recaps, lab cues |
| `training/trainer-guide.docx` + `.pdf` | Run of show, facilitation cues, demo scripts, misconception matrix |
| `training/student-guide.docx` + `.pdf` | Prep checklist, module summaries, checkpoints, 30-day action plan |
| `tutorials/part-00…part-08.md` | Multi-part build of TriadLab (Target → Concept → Implementation → Verification) |
| `app/` | **TriadLab** — the reference application (TypeScript engine + React console, 27-test suite) |
| `website/` | The learning portal (React 19 + Vite + Tailwind 4 + R3F) with the app embedded live |
| `checks/run-checks.sh` | Runnable verification suite (see below) |
| `.github/workflows/deploy-pages.yml` | GitHub Pages deployment (builds app, then portal) |

## Quick start

```bash
# 1. Run TriadLab locally (the reference app)
cd app && npm ci && npm test && npm run dev

# 2. Run the portal locally
cd website && npm ci && npm run dev

# 3. Verify everything (licenses, artifacts, tests, build, offline fallback)
bash checks/run-checks.sh
```

## Publish to GitHub Pages

1. Create a GitHub repository (example name: `siem-xdr-soar-triad`) and push this folder:

```bash
cd siem-xdr-soar-triad
git init && git add -A && git commit -m "Triad Masterclass — initial draft edition"
git remote add origin https://github.com/<you>/siem-xdr-soar-triad.git
git push -u origin main
```

2. Enable **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Push to `main` (or re-run the workflow). The workflow:
   - `npm ci` + tests + build in `app/`, copies `app/dist` → `website/public/app/`
   - copies `books/*.pdf` and `training/*.pdf` → `website/public/downloads/`
   - builds the portal with `VITE_BASE=/<repo-name>/`
   - deploys the portal via the official Pages actions.
4. Open `https://<you>.github.io/siem-xdr-soar-triad/` — books, tutorials, live demo, game, library, tracker.

Local production check (mirrors the deployed subpath):

```bash
cd website
VITE_BASE=/siem-xdr-soar-triad/ npm run build && npx serve dist -s
# then visit http://localhost:3000/siem-xdr-soar-triad/
```

## Portability guarantees

- `website/vite.config.ts` reads `const base = process.env.VITE_BASE ?? "/";` and the router uses `<BrowserRouter basename={import.meta.env.BASE_URL}>` — no hard-coded `/` asset paths.
- The embedded app builds with `base: "./"` (relative assets) into `website/public/app/`, so it resolves at any Pages subpath.
- The build copies `dist/index.html` → `dist/404.html` for SPA deep links.
- The portal also runs as a standalone repo: copy `website/` out, adjust `VITE_BASE`, done.

## The embedded live application

`/live-demo` hosts TriadLab in a sandboxed iframe with: a **client-side sandbox banner**, **Reset / sandbox state** (posts `triadlab:reset` into the frame), **full-screen toggle**, **View Source** and **Open tutorial step** links. The app is 100% interactive offline — scenario telemetry is generated deterministically in the browser and state persists to `localStorage` only. If the curriculum's app depended on a backend, the same pattern ships a client-side adapter; here the whole engine *is* client-side by design.

## Verification suite

`bash checks/run-checks.sh` runs, in order: FOSS license audit (all dependencies MIT/BSD/ISC/Apache-class; scans `package-lock.json`), artifact audit (books/training/tutorials/app/website all present and non-trivial), app test suite (`npm test` — 27 tests), bundle budget (portal JS ≤ 1.6 MB raw / 500 KB gzip; app ≤ 400 KB), offline fallback (app bundle has no absolute asset paths), localStorage import/export (engine round-trip test), keyboard/ARIA spot checks (nav landmarks, focus styles in source), embedded-app smoke test (iframe src + postMessage reset), and simulation smoke tests (TriadLab `benign-day` + `ato-chain` scenarios produce sane pipeline output). Each step prints PASS/FAIL with a clear condition.

## Licenses

- **Code** (`app/`, `website/`, checks): MIT — see `LICENSE`.
- **Documentation and media** (books, guides, deck content, figures, cartoons): **CC BY-SA 4.0**.
- Third-party packages and their licenses are listed in `THIRD_PARTY_NOTICES.md`.
- All telemetry, scores, and dollar/time figures in the books, deck, and simulator are **illustrative modeling parameters** (sample data), not measurements from real environments, and carry no policy advice about any real agency or vendor.

## About the author

Sean Wong is an Enterprise Architect, AI-Native Full-Stack Developer, and ACTA-certified Technical Trainer based in Singapore. He works at the intersection of agentic AI engineering and cybersecurity operations, designing secure, AI-augmented systems for high-stakes environments. Through training in Singapore and regulated industries, he helps engineers and technical leaders move from experimental AI pilots to resilient production systems.
