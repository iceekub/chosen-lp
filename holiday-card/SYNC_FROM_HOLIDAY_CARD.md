# Syncing `holiday-card/` From Upstream `thechosenapp/holiday-card`

This directory is a direct 1:1 source mirror of the Woodland Walk holiday card so future sessions can inspect and port upstream commits cleanly without structural drift.

## Sync Baseline
- **Upstream Repository**: `thechosenapp/holiday-card`
- **Synced Commit SHA**: `4c2ebb4` (`Merge PR #1 (reworked D5 default, text-box-trim, st-ligature off & holiday email)`)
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
3. **`vite.config.ts`**: Uses `base: '/christmas/'`, `build.outDir: resolve(__dirname, '../dist/christmas')`, `build.emptyOutDir: true`, `build.sourcemap: false`, and port `5275` (`strictPort: true`).
4. **`index.html`**: Uses `chosen-lp`'s existing `/logo.svg` favicon and `<meta name="robots" content="noindex, nofollow, noarchive" />` (no standalone `favicon.ico`/`favicon.svg`/`robots.txt` files in `holiday-card/`).
5. **`package.json`**: Keeps only runtime/build packages (`gsap`, `three`, `@types/three`, `typescript`, `vite`) and omits verification-only `playwright`/`pngjs`/`capture*` tooling.

## Porting Future Upstream Commits
Run from a local `holiday-card` clone to inspect every upstream commit since this sync:
```bash
git -C /path/to/holiday-card diff 4c2ebb4..HEAD -- prototypes/woodland-walk/src prototypes/woodland-walk/index.html assets/brand
```
Apply code/shader/style/asset diffs directly into `chosen-lp/holiday-card/`, preserving the 4 localized path/config blocks above, then update the **Synced Commit SHA** in this file and verify with `npm run build` from `chosen-lp/`.
