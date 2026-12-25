# Part 8 — Build, Embed & Deploy to GitHub Pages

> **Status: Completed — see `app/vite.config.ts`, `website/vite.config.ts`, and `.github/workflows/deploy-pages.yml`. | Active: reading. | Next: ship it — this is the last part.**

**The Target:** A TriadLab production bundle embedded live inside the learning portal at a GitHub Pages subpath, with `npm ci` reproducibility and a one-push deployment.

**The Concept:** Three portability problems bite everyone who deploys a Vite app to GitHub Pages, and the masterclass solves all three structurally: (1) absolute asset paths break under `/RepoName/` prefixes, (2) a client-side router needs a 404 fallback, and (3) an *embedded* app cannot know its host path at build time. The fixes: `base` from environment for the portal, `base: "./"` (relative) for the embedded app, and a postbuild copy of `dist/index.html` → `dist/404.html`.

**The Implementation (1) — the app builds path-agnostic:**

```typescript
// app/vite.config.ts
export default defineConfig({
  base: "./",          // relative assets: works at any Pages subpath
  plugins: [react()],
  test: { environment: "node", include: ["src/engine/**/*.test.ts"] },
});
```

**The Implementation (2) — the portal parameterizes its base:**

```typescript
// website/vite.config.ts
// GitHub Pages base path comes from the workflow (VITE_BASE=/RepoName/).
const base = process.env.VITE_BASE ?? "/";
export default defineConfig({ base, plugins: [react()] });
```

And the router inherits it: `<BrowserRouter basename={import.meta.env.BASE_URL}>` — no hard-coded `/` anywhere.

**The Implementation (3) — the workflow builds app first, portal second:**

```yaml
# .github/workflows/deploy-pages.yml (excerpt)
- name: Build TriadLab (app/)
  run: |
    cd app && npm ci && npm test && npm run build
    rm -rf ../website/public/app && mkdir -p ../website/public/app
    cp -r dist/* ../website/public/app/

- name: Build portal (website/)
  run: |
    cd website && npm ci
    npm run build
  env:
    VITE_BASE: /${{ github.event.repository.name }}/
```

The portal's `postbuild.mjs` then copies `dist/index.html` to `dist/404.html` so deep links like `/live-demo` survive a direct hit on GitHub Pages. Deployment uses the official `actions/upload-pages-artifact` + `actions/deploy-pages` actions, restricted to `permissions: pages: write, id-token: write`.

**The Implementation (4) — the embed itself.** The portal's Live Demo route hosts the app in a sandboxed iframe served from `website/public/app/`:

```tsx
<iframe
  src="app/index.html"                                  // relative — inherits the portal's base
  title="TriadLab live demo"
  sandbox="allow-scripts allow-same-origin allow-downloads"
  style={{ width: "100%", height: 720, border: 0 }}
/>
```

Around the frame sit the four required controls: a **"Running in client-side sandbox mode"** banner, a **Reset / Sandbox State** button that posts `triadlab:reset` into the frame, a **full-screen toggle**, and **View Source / Open Tutorial Step** links into the repository. Local verification (from `website/README.md`):

```bash
VITE_BASE=/siem-xdr-soar-triad/ npm run build && npx serve dist -s
# open http://localhost:3000/siem-xdr-soar-triad/live-demo and click around
```

**The Verification checklist (all runnable):**

| Check | Command | Pass condition |
| --- | --- | --- |
| App tests | `cd app && npm test` | 27 passed |
| App builds portable | `cd app && npm run build && grep -c '"./assets' dist/index.html` | ≥ 1 (relative paths) |
| Portal typechecks | `cd website && npm run check` | exit 0 |
| Portal builds with base | `VITE_BASE=/x/ npm run build` | `dist/` + `dist/404.html` exist |
| No absolute asset paths | `grep -R 'src="/assets' dist/` | no matches |
| Offline fallback | disconnect network, serve `dist/`, open Live Demo | app runs, banner visible, no spinner of death |

**Where you are now:** the series is complete. `app/` holds a tested decision-fabric simulator, `website/` publishes it beside the books and tutorials, and one push to GitHub publishes the whole ecosystem. The remaining docs in the repository root (`README.md`, `LICENSE`, `THIRD_PARTY_NOTICES.md`, and the checks under `website/README.md`) describe how to operate, license, and verify what you just learned to build.
