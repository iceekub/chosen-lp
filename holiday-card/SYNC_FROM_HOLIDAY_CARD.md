# Syncing `holiday-card/` From Upstream `thechosenapp/holiday-card`

This directory is a direct 1:1 source mirror of the Woodland Walk holiday card so future sessions can inspect and port upstream commits cleanly without structural drift.

## Sync Baseline
- **Upstream Repository**: `thechosenapp/holiday-card`
- **Synced Commit SHA**: `587fd37` (`feat(woodland-walk): backport D5 Parisienne/seed=7700 defaults, add #load-veil fade-in & Home link, keep D5 mobile footsteps`)
- **Path Mapping**:
  - `thechosenapp/holiday-card/prototypes/woodland-walk/index.html` -> `chosen-lp/holiday-card/index.html`
  - `thechosenapp/holiday-card/prototypes/woodland-walk/tsconfig.json` -> `chosen-lp/holiday-card/tsconfig.json`
  - `thechosenapp/holiday-card/prototypes/woodland-walk/src/**` -> `chosen-lp/holiday-card/src/**`
  - `thechosenapp/holiday-card/assets/brand/{logomark-sixseeds.svg,logotype-sixseeds.svg}` -> `chosen-lp/holiday-card/src/assets/brand/`
  - `thechosenapp/holiday-card/assets/brand/fonts/*.woff2` -> `chosen-lp/holiday-card/src/assets/brand/fonts/`
  - Excluded: `screenshots/`, `scripts/capture/`, `node_modules/`, `dist/`, and standalone `public/{favicon.*,robots.txt}`.

## Intentional Localizations (Keep When Applying Upstream Diffs)
1. **`src/main.ts`**: Brand SVG `?raw` imports point to `./assets/brand/*.svg?raw` (instead of `../../../assets/brand/*.svg?raw`).
2. **`src/styles/tokens.css`**: Self-hosted font `@font-face` URLs point to `../assets/brand/fonts/*.woff2` (instead of `../../../../assets/brand/fonts/*.woff2`).
3. **`vite.config.ts`**: Uses `base: '/christmas/'`, `build.outDir: resolve(__dirname, '../dist/christmas')`, `build.emptyOutDir: true`, `build.sourcemap: false`, port `5275` (`strictPort: true`), `import.meta.env.VITE_CARD_DIST` compile-time flag, and `stripStudioHtmlPlugin()`.
4. **`index.html`**: Uses `chosen-lp`'s existing `/logo.svg` favicon, `<meta name="robots" content="noindex, nofollow, noarchive" />`, `#link-c6-home` (`href="/"` instead of upstream `href="https://sixseeds.org/"`), and wraps `#studio-corner` in `<!-- @studio-corner-start -->` ... `<!-- @studio-corner-end -->` so `VITE_CARD_DIST=1` strips Studio DOM nodes in production builds.
5. **`package.json`**: Keeps only runtime/build packages (`gsap`, `three`, `@types/three`, `typescript`, `vite`), builds with `VITE_CARD_DIST=1`, and provides `bake:default-plan` / `verify:baked-plan`.
6. **Production Stripping & Pre-Baked Plan (`VITE_CARD_DIST=1`)**:
   - `src/styles/studio.css` holds `.studio-*` CSS (dynamically loaded only in dev, keeping `src/styles/main.css` 1:1 with upstream minus `.studio-*`).
   - `src/scene/studioController.ts` holds Studio HUD wiring (dynamically loaded only in dev).
   - `src/scene/validators.ts` and `window.__WOODLAND_DEBUG__` are guarded by `!import.meta.env.VITE_CARD_DIST` (`yieldToMain` lives in `src/scene/yieldToMain.ts`), and `Shift+D`, `?debug=1`, and `?wire=1` are unbound/no-op in `VITE_CARD_DIST=1` production builds.
   - `src/scene/runtimeCatalog.ts` + `src/scene/runtimeMetrics.json` isolate runtime-only metrics (`metrics.json` remains lazy via `assetCatalog.ts`).
   - `src/scene/layout/defaultPlan.json` pre-bakes the default `seed=7700` `ScenePlan`; non-default `?mode=manual` / `?seed=` URLs dynamically import `./producers`.
7. **Look defaults**: synced upstream (`587fd37`) to walk duration `10s`, seed `7700`, left-birch cardinal `x -1.05 / y -0.10 (z 0.40)`, Tree DoF `0.00`, D5 `Parisienne` headline, and `#link-c6-home`.

## Porting Future Upstream Commits
Run from a local `holiday-card` clone to inspect every upstream commit since this sync:
```bash
git -C /path/to/holiday-card diff 587fd37..HEAD -- prototypes/woodland-walk/src prototypes/woodland-walk/index.html assets/brand
```
Apply code/shader/style/asset diffs directly into `chosen-lp/holiday-card/`, preserving the localizations above. Whenever `src/scene/layout/`, `src/assets/layers/metrics.json`, or `src/scene/framing.ts` changes, regenerate and verify the pre-baked plan:
```bash
npm --prefix holiday-card run bake:default-plan && npm --prefix holiday-card run verify:baked-plan
```
Then update the **Synced Commit SHA** in this file and verify with `npm run build` from `chosen-lp/`.
