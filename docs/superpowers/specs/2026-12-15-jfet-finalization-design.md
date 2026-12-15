# Design: Lab 05 JFET Virtual Lab Finalization

## Intent

Make the existing ENG29 2121 Lab 05 N-channel JFET virtual lab submission-ready: keep the verified solver and charts, add two region presets and CSV export, make the frontend work directly on GitHub Pages without a backend, write a complete Thai+English README, and prepare a clean GitHub commit/Pages setup.

## Goals

- Keep both required charts, schematic, Q-point display, and validation box.
- Add **Preset 1: Saturation Region** and **Preset 2: Triode Region**.
- Add CSV export as the small bonus feature while retaining the existing JSON export.
- Static site works at `https://<user>.github.io/<repo>/` with no Python/Node server.
- Local `python web/server.py` still serves the same UI and `/api/analyze`, `/api/health` endpoints.
- README contains title, members/student IDs, equations, usage, technologies, and live demo URL.
- Git history is clean and ready to push; exact Pages enablement steps are documented.

## Non-goals

- No change to `src/jfet_analyzer.py`, CLI prompts, validation cases, or CLI plot.
- No new dependencies, framework, build step, or backend hosting.
- No change to chart math or Q-point math performed by the Python solver when the local API is available.
- No attempt to invent the user’s GitHub username, repo URL, or group member details.

## Constraints

- GitHub Pages source: repository root.
- Frontend asset references must be relative (`styles.css`, `app.js`, `browser_solver.js`), not `/styles.css`.
- Browser fallback must reproduce the Python API result shape and numeric Q-point to at least 10 decimal places for the default case.
- Region display: API `Ohmic` is shown as `Triode`; underlying solver reason/status stays unchanged.
- Preset 1 uses `V_DD=12, R_D=1, R_S=1, I_DSS=10, V_P=-4` (Saturation).
- Preset 2 uses `V_DD=5, R_D=1, R_S=1, I_DSS=10, V_P=-4` (Triode/Ohmic).
- UTF-8 symbols (`Ω`, `≈`, `≤`, `≥`, `–`) must remain intact.

## Approaches

1. **Root static site + browser solver fallback (chosen).** Move the frontend to the repository root, keep `web/server.py` as a local API/server, and add a JavaScript port of the analyzer for GitHub Pages. One copy of the frontend; Pages source is root; local server still uses the Python solver.
2. `/docs` static site + browser solver fallback. Also valid, but duplicates or relocates the frontend into `docs/` and exposes design docs as site assets.
3. Hosted backend. Rejected: violates the no-backend requirement and adds deployment work.

## Design

### File layout

```text
index.html            # static entry point (GitHub Pages root)
styles.css            # light-theme UI
app.js                # UI, charts, presets, CSV, API/fallback orchestration
browser_solver.js     # JS port of web/server.py analyze() for static hosting
web/server.py         # local stdlib server + /api/analyze, serves project root
src/jfet_analyzer.py  # unchanged CLI/core solver
tests/                # SVG/static-site/browser-solver regression tests
README.md             # Thai+English submission README
```

### Solver behavior

- On `localhost`, `127.0.0.1`, or `0.0.0.0`, `app.js` calls `/api/analyze` first.
- If the API is unreachable, or on any GitHub Pages origin, `app.js` calls `window.JFETBrowserSolver.analyze(payload)`.
- `browser_solver.js` mirrors `web/server.py:analyze`: input validation, self-bias quadratic root selection, region classification, transfer curve, load line, output curves, saturation boundary, validation checks, and equation metadata.
- The browser solver reports region `Triode` where the Python API reports `Ohmic`; the UI normalizes both to `Triode` before display.

### UI additions

- Preset buttons live in the Parameter Controls card and set all five numeric inputs plus sliders before running.
- CSV button exports a compact `label,value,unit` table containing inputs, Q-point, region, and saturation check.
- Existing JSON `Export` button is retained.

### README and git

- README is written in Thai+English with the exact headings the user requested.
- Unknown personal/repo values remain clearly marked with the user’s placeholders and are called out in the final response.
- Git is initialized at project root; generated caches (`__pycache__`, `.pyc`) are excluded via `.gitignore`.
- No push is attempted until an exact public repository URL is available.

## Left to builder

- Implement from `docs/superpowers/plans/2026-12-15-jfet-finalization.md`.
- Ask the user for the exact GitHub repo URL/username and member names/IDs only when reaching the push/README-final-text step; do not invent them.
