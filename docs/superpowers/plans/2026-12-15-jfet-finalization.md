# JFET Lab 05 Finalization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the JFET virtual lab submission-ready with a static GitHub Pages frontend, presets, CSV export, complete README, and clean git history.

**Architecture:** The frontend moves to the repository root with relative asset paths. `app.js` uses the Python API on local hosts and a new `browser_solver.js` JS port on GitHub Pages or when the API is unavailable. `web/server.py` continues to expose `/api/analyze` and `/api/health`, now serving the root static files.

**Tech Stack:** Plain HTML/CSS/SVG, vanilla JavaScript, Python 3 stdlib server, Node (for JS unit tests only), git.

**Spec:** `docs/superpowers/specs/2026-12-15-jfet-finalization-design.md`

## Global Constraints

- GitHub Pages source: repository root.
- Frontend asset references must be relative: `styles.css`, `app.js`, `browser_solver.js`.
- Do not modify `src/jfet_analyzer.py`, CLI behavior, validation cases, chart math, or the Python solver.
- Preserve `/api/analyze` and `/api/health` in `web/server.py`.
- Preserve all live SVG element IDs: `svgVdd`, `svgRd`, `svgRs`, `svgId`, `svgVgs`, `svgVds`, `svgVd`, `svgVs`, `svgQ_id`, `svgQ_vgs`, `svgQ_vds`, `svgQ_region`.
- Preserve UTF-8 `Ω`, `≈`, `≤`, `≥`, `–`; no `?` display placeholders.
- Preset 1: `V_DD=12, R_D=1, R_S=1, I_DSS=10, V_P=-4` → Saturation.
- Preset 2: `V_DD=5, R_D=1, R_S=1, I_DSS=10, V_P=-4` → Triode (API returns `Ohmic`).
- No new dependencies or build step.
- Unknown user metadata (repo URL/username, member names/IDs) must not be invented.

## Review Focus

- **GitHub Pages asset path** → CSS/JS must load under `/repo/`; test root HTML has no absolute `/styles.css` or `/app.js`.
- **Static solver parity** → JS fallback must produce the same default Q-point as Python; test exact `2.14670016771568 / -2.14670016771568 / 7.70659966456864`.
- **Triode preset** → must be positive `V_DS` but fail saturation; test `V_DD=5` gives `V_DS≈0.7066`, limit `≈1.8533`, region `Triode`.
- **Live SVG IDs** → moving files must not break `updateSchematic()`; test the root SVG still contains all 12 IDs.
- **CSV export** → must include inputs, Q-point, region, and saturation check; test the CSV builder output in browser or Node.

---

### Task 1: Move frontend to repo root and update static paths

**Files:**
- Create: `index.html`, `styles.css`, `app.js` (copied from `web/`)
- Modify: `web/server.py`
- Modify: `tests/test_schematic_svg.py`
- Create: `tests/test_static_site.py`

**Interfaces:**
- Consumes: existing `web/index.html`, `web/styles.css`, `web/app.js`.
- Produces: root static entry point and `web/server.py` serving `PROJECT_ROOT`.

- [ ] **Step 1: Write failing static-site test**

Create `tests/test_static_site.py` asserting root `index.html` contains `href="styles.css"`, `src="app.js"`, `src="browser_solver.js"`, preset IDs `btnPresetSaturation`/`btnPresetTriode`, CSV button `btnExportCsv`, and does not contain `href="/styles.css"` or `src="/app.js"`.

- [ ] **Step 2: Run test to verify it fails**

Run: `python -m unittest discover -s tests -p 'test_static_site.py' -v`
Expected: FAIL because root `index.html` does not exist.

- [ ] **Step 3: Copy frontend files to root**

Copy `web/index.html` → `index.html`, `web/styles.css` → `styles.css`, `web/app.js` → `app.js`. Update `index.html` to relative asset paths and add `<script src="browser_solver.js"></script>` before `app.js`. Add preset and CSV buttons in the markup. Add minimal CSS for `.preset-row` and `.preset-btn`.

- [ ] **Step 4: Update server static directory and test path**

In `web/server.py`, set `STATIC_DIR = PROJECT_ROOT` and use it in `SimpleHTTPRequestHandler`. Update `tests/test_schematic_svg.py` to read root `index.html`. Add `.gitignore` for `__pycache__/`, `*.pyc`, `.DS_Store`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `python -m unittest discover -s tests -v`
Expected: all current Python tests pass; static-site test passes.

- [ ] **Step 6: Commit**

```bash
git init
git add .gitignore index.html styles.css app.js browser_solver.js web/server.py tests docs README.md
git commit -m "Prepare static root frontend for GitHub Pages"
```

If `browser_solver.js` does not exist yet, defer this commit to Task 2 rather than adding a missing path.

---

### Task 2: Add browser solver and local API fallback

**Files:**
- Create: `browser_solver.js`
- Modify: `app.js`
- Create: `tests/browser_solver.test.js`

**Interfaces:**
- Produces: `window.JFETBrowserSolver.analyze(payload) -> result` with the same shape as `web/server.py:analyze(payload)`.
- Consumes: `payload` from `getPayload()` in `app.js`.

- [ ] **Step 1: Write failing Node test**

Create `tests/browser_solver.test.js` loading `browser_solver.js` with `vm`, then asserting:
- default payload → `ok=true`, `id_ma≈2.14670016771568`, `vgs_v≈-2.14670016771568`, `vds_v≈7.70659966456864`, `region='Saturation'`;
- triode payload (`vdd_v=5`) → `region='Triode'`, `saturation_pass=false`, `vds_v≈0.70659966456864`;
- invalid `vp_v=0` → `ok=false` and errors include `V_P`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/browser_solver.test.js`
Expected: FAIL because `browser_solver.js` is missing.

- [ ] **Step 3: Implement `browser_solver.js`**

Expose `JFETBrowserSolver.analyze(payload)` on `globalThis`. Mirror `web/server.py:analyze` exactly: validation, SI conversion, quadratic self-bias solve, physical root selection, region classification (`Cut-off`/`Saturation`/`Triode`), transfer curve, load line, output curves, DC load line, saturation boundary, validation checks, and `meta.equations`. Do not call `fetch`.

- [ ] **Step 4: Wire fallback into `app.js`**

Add `canUseApi()` for `localhost`/`127.0.0.1`/`0.0.0.0`. In `runSimulation()`, use the API on local hosts; on other origins or API failure, call `window.JFETBrowserSolver.analyze(payload)`. Show a message indicating which solver produced the result. Keep `lastResult.export.source` accurate.

- [ ] **Step 5: Run Node and Python tests**

Run: `node tests/browser_solver.test.js` and `python -m unittest discover -s tests -v`
Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add browser_solver.js app.js tests/browser_solver.test.js
git commit -m "Add static browser solver with API fallback"
```

---

### Task 3: Add presets, region label, and CSV export

**Files:**
- Modify: `index.html`
- Modify: `app.js`
- Modify: `styles.css`
- Modify: `tests/test_static_site.py`

**Interfaces:**
- Consumes: `JFETBrowserSolver.analyze` or API result from Task 2.
- Produces: preset buttons and CSV download.

- [ ] **Step 1: Extend failing static-site test**

Assert `index.html` contains visible text `Preset 1: Saturation Region` and `Preset 2: Triode Region`, plus `btnExportCsv`.

- [ ] **Step 2: Run test to verify it fails**

Run: `python -m unittest discover -s tests -p 'test_static_site.py' -v`
Expected: FAIL if labels are missing.

- [ ] **Step 3: Implement presets and CSV**

In `app.js`, add `PRESETS`, `applyPreset(name)`, `normalizeRegion(region)` mapping `Ohmic`→`Triode`, and `buildCsv(payload, data)`. Bind preset buttons and `btnExportCsv`. Use `normalizeRegion` in KPI, schematic region, pill, messages, and CSV. Keep existing JSON `btnExport` unchanged.

- [ ] **Step 4: Run tests**

Run: `python -m unittest discover -s tests -v` and `node tests/browser_solver.test.js`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add index.html app.js styles.css tests/test_static_site.py
git commit -m "Add region presets and CSV export"
```

---

### Task 4: Rewrite README and verify running app

**Files:**
- Modify: `README.md`
- Modify: `docs/validation.md` only if a link/path changed (avoid unnecessary edits)
- Create/Update: `.gitignore` already from Task 1

**Interfaces:**
- Consumes: verified solver, UI features, static site behavior.
- Produces: submission README with required headings and placeholders.

- [ ] **Step 1: Read current README and validation doc**

Confirm exact sample values and file paths before rewriting.

- [ ] **Step 2: Write README in Thai+English**

Include: exact project title, group member placeholders, circuit description, Shockley equation, self-bias line, `V_DS`, saturation/triode/cutoff conditions, how to use CLI/local web/Pages, technologies, folder structure, sample output, validation link, live demo URL placeholder, and GitHub Pages enablement steps.

- [ ] **Step 3: Verify local server and browser**

Restart `python web/server.py`, reload `http://127.0.0.1:8000/`, confirm default Q-point, preset buttons, CSV download, no console errors, and no text overlaps. Then open a GitHub-Pages-like path simulation by loading `file:///.../index.html` if possible or by checking the fallback branch in browser evaluate.

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "Add submission README"
```

---

### Task 5: Git remote, push, and Pages instructions

**Files:**
- Modify: none (repository metadata only)

**Interfaces:**
- Consumes: committed local repository from Tasks 1–4.
- Produces: pushed public repository and exact Pages steps.

- [ ] **Step 1: Check status**

Run: `git status --short` and `git log --oneline -5`
Expected: clean tree and the four commits above.

- [ ] **Step 2: Ask user for exact repository URL and member details**

Do not invent `https://github.com/username/jfet-virtual-lab.git` or student IDs. If the user supplies them, update README placeholders and commit.

- [ ] **Step 3: Add remote and push**

```bash
git remote add origin <USER_REPO_URL>
git branch -M main
git push -u origin main
```

If authentication fails, report the exact error and ask the user to authenticate Git/GitHub before retrying.

- [ ] **Step 4: Report Pages steps**

Give exact Settings → Pages steps: Source = Deploy from a branch, Branch = `main`, folder = `/ (root)`, Save, then use the generated `https://<username>.github.io/<repo>/` URL.
