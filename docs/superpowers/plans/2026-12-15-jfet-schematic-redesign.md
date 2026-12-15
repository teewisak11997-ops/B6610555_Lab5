# JFET Schematic SVG Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redraw the inline N-channel JFET schematic as a clean textbook-style SVG while preserving all live element IDs and Q-point readouts.

**Architecture:** The SVG lives directly in `web/index.html`; `updateSchematic()` in `web/app.js` writes values by ID. The change therefore replaces only the SVG markup in place and leaves JavaScript, server code, solver math, charts, and validation untouched.

**Tech Stack:** Python stdlib static server, plain HTML/SVG/CSS, vanilla JavaScript.

**Spec:** `docs/superpowers/specs/2026-12-15-jfet-schematic-redesign-design.md`

## Global Constraints

- Modify only `web/index.html`.
- Keep `viewBox="0 0 760 430"`.
- Preserve every existing SVG ID: `svgVdd`, `svgRd`, `svgRs`, `svgId`, `svgVgs`, `svgVds`, `svgVd`, `svgVs`, `svgQ_id`, `svgQ_vgs`, `svgQ_vds`, `svgQ_region`.
- Do not change `web/app.js`, `web/server.py`, `src/jfet_analyzer.py`, docs, validation cases, or chart code.
- Use stroke color `#2c4c5e` for wires and component symbols.
- Use rectangular resistor blocks for `R_D`, `R_S`, and `R_G`.
- Use real UTF-8 `Ω` and `≈`; no `?` placeholders in SVG text.
- No new dependencies.

## Review Focus

- **Renamed or dropped live ID** → `updateSchematic()` freezes or throws; test the exact ID set and live values after simulation.
- **Encoding fallback** → `k?` / `I_G ? 0` appears; test SVG text contains no `?` and contains `kΩ` and `≈`.
- **Text overlap** → labels collide; test pairwise SVG text bounding boxes for zero positive-area overlaps.
- **Wire/symbol collision** → labels touch resistors or transistor; test minimum clearance for the seven key live labels is at least 10 px rendered.
- **Q-point box spacing** → readouts collide with the circuit; test the five Q-point IDs still exist, have live values, and do not overlap other SVG text.

---

### Task 1: Redraw the schematic SVG in place

**Files:**
- Modify: `web/index.html`

**Interfaces:**
- Consumes: live IDs written by `updateSchematic()` in `web/app.js`.
- Produces: the same IDs in the redesigned SVG; no interface changes.

- [ ] **Step 1: Record the current ID set and live baseline**

Open `http://127.0.0.1:8000/` in the browser and evaluate:

```js
Array.from(document.querySelectorAll('svg.schematic [id]')).map(e => e.id).sort()
```

Expected: `svgId`, `svgQ_id`, `svgQ_region`, `svgQ_vds`, `svgQ_vgs`, `svgRd`, `svgRs`, `svgVd`, `svgVdd`, `svgVds`, `svgVgs`, `svgVs`.

Also record `kpiIdq`, `kpiVgsq`, `kpiVdsq`, and `kpiRegion`; they must remain `2.1467`, `-2.1467`, `7.7066`, `Saturation` for the default inputs.

- [ ] **Step 2: Replace only the inline schematic SVG markup**

In `web/index.html`, replace the existing `<svg class="schematic" …>…</svg>` block with a redesigned SVG that satisfies all of the following:

- `viewBox="0 0 760 430"`, `role="img"`, and the same `aria-label`.
- Light background rect filling the viewBox; all wires and symbols stroked `#2c4c5e`.
- `V_DD` rail at `y≈55`; live `svgVdd` above it.
- Vertical rectangular `R_D` block at `x≈511`, `y≈95`, `w≈18`, `h≈70`; live `svgRd` value in a right-hand label column.
- Drain node at `(520, 200)`; `V_D` label and live `svgVd` value in the right column; `D (Drain)` below them.
- Blue `I_D` arrow from `y≈172` to `y≈205` at `x=520`; live `svgId` at `x≈620`, clear of `V_D` and `9.8533 V`.
- JFET channel at `x=520`, `y=225…315`; gate line at `x=495`; gate terminal entering from the left; `Q1 (N-JFET)` and `S (Source)` labels in the right column.
- Vertical rectangular `R_S` block at `x≈511`, `y≈350`, `w≈18`, `h≈40`; live `svgRs`; `V_S` label and live `svgVs` above `R_S`.
- Horizontal rectangular `R_G` block at `x≈280`, `y≈261`, `w≈70`, `h≈18`; `R_G`; `(I_G ≈ 0)`; gate vertical return.
- Three-bar GND symbol at each return, fully inside the viewBox.
- Dashed `V_GS` bracket near `x=400` with live `svgVgs`; dashed `V_DS` bracket near `x=670` with live `svgVds`.
- Q-point box at `x=28`, `y=100`, `w=205`, `h=138`, retaining `svgQ_id`, `svgQ_vgs`, `svgQ_vds`, and `svgQ_region`.
- Every label/value pair vertically separated by at least 18 user units so rendered boxes do not touch.

Do not reorder or rename any live ID. Do not edit `web/app.js`.

- [ ] **Step 3: Confirm the change is isolated**

Run:

```powershell
git diff -- web/index.html
```

Expected: not a git repo, so instead compare file list manually; only `web/index.html` changed in this step. Confirm `web/app.js`, `web/server.py`, and `src/jfet_analyzer.py` were not edited.

- [ ] **Step 4: Verify IDs, UTF-8, and live values in the browser**

Reload `http://127.0.0.1:8000/` with cache disabled and wait for `2.1467` to appear. Evaluate:

```js
(() => {
  const svg = document.querySelector('svg.schematic');
  const ids = Array.from(svg.querySelectorAll('[id]')).map(e => e.id).sort();
  const text = Array.from(svg.querySelectorAll('text')).map(e => e.textContent).join(' | ');
  return {
    ids,
    noQuestion: !text.includes('?'),
    hasOhm: text.includes('kΩ'),
    hasApprox: text.includes('≈'),
    live: ['svgId','svgRd','svgRs','svgVd','svgVs','svgVgs','svgVds','svgQ_id','svgQ_vgs','svgQ_vds','svgQ_region']
      .reduce((o,id) => (o[id] = document.getElementById(id).textContent, o), {})
  };
})()
```

Expected: ID set matches Step 1; `noQuestion: true`; `hasOhm: true`; `hasApprox: true`; live values equal the baseline from Step 1.

- [ ] **Step 5: Verify clean geometry**

Evaluate pairwise text overlap and clearances:

```js
(() => {
  const svg = document.querySelector('svg.schematic');
  const r = svg.getBoundingClientRect();
  const texts = Array.from(svg.querySelectorAll('text')).map(e => {
    const b = e.getBoundingClientRect();
    return { id:e.id, text:e.textContent.trim(), x1:b.x, y1:b.y, x2:b.x+b.width, y2:b.y+b.height };
  });
  const overlaps = [];
  for (let i=0;i<texts.length;i++) for (let j=i+1;j<texts.length;j++) {
    const a=texts[i], b=texts[j];
    const ox=Math.min(a.x2,b.x2)-Math.max(a.x1,b.x1);
    const oy=Math.min(a.y2,b.y2)-Math.max(a.y1,b.y1);
    if (ox>0.5 && oy>0.5) overlaps.push([a.text,b.text]);
  }
  return { overlaps, groundBarCount: svg.querySelectorAll('.gnd').length, textCount: texts.length };
})()
```

Expected: `overlaps: []`; `groundBarCount >= 6`; all seven live voltage/current IDs present.

- [ ] **Step 6: Verify server and calculations are unchanged**

Run:

```powershell
$resp = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8000/' -TimeoutSec 10
[int]$resp.StatusCode
python -c "import json, urllib.request; p={'vdd_v':12,'rd_kohm':1,'rs_kohm':1,'rg_kohm':1000,'idss_ma':10,'vp_v':-4,'sweep_points':220}; r=json.loads(urllib.request.urlopen(urllib.request.Request('http://127.0.0.1:8000/api/analyze',data=json.dumps(p).encode(),headers={'Content-Type':'application/json'})).read().decode('utf-8')); q=r['qpoint']; print(q['id_ma'],q['vgs_v'],q['vds_v'],q['is_valid'],q['region'])"
```

Expected: `200`; `2.14670016771568 -2.14670016771568 7.70659966456864 True Saturation`.

- [ ] **Step 7: No commit**

Workspace is not a git repository. Do not initialize one; leave the verified files in place.
