# Lab 05 - N-Channel JFET Self-Bias Virtual Lab

ENG29 2121 — Virtual Lab / CLI สำหรับวิเคราะห์ **N-channel JFET self-bias DC circuit**  
A submission-ready virtual lab with two characteristic graphs, a live circuit schematic, Q-point display, region status, validation box, region presets, and CSV export.

---

## Group Members & Student IDs / สมาชิกกลุ่มและรหัสนักศึกษา

- [ใส่ชื่อ-นามสกุล สมาชิกคนที่ 1] ([ใส่รหัสนักศึกษา])
- [ใส่ชื่อ-นามสกุล สมาชิกคนที่ 2 ถ้ามี] ([ใส่รหัสนักศึกษา])

---

## Live Demo / Repository

- **Live Demo URL:** https://[ใส่-GitHub-Username].github.io/[ใส่ชื่อ-Repo]/
- **GitHub Repository:** [ใส่ลิงก์ GitHub Repository ของคุณ เช่น https://github.com/username/jfet-virtual-lab.git]

> แทนที่ข้อความใน `[...]` ด้วยชื่อจริงของคุณก่อนส่งงาน / Replace every `[...]` placeholder before submission.

---

## Project Overview / ภาพรวมโปรเจกต์

โปรเจกต์นี้จำลองการหา **Q-point** ของ N-channel JFET แบบ self-bias โดยผู้ใช้ป้อนค่า `I_DSS`, `V_P`, `V_DD`, `R_D`, `R_S` แล้วโปรแกรมจะคำนวณ `I_DQ`, `V_GSQ`, `V_DSQ`, ตรวจสอบย่านทำงาน และแสดงผลเป็นกราฟพร้อมสถานะความถูกต้อง

This project calculates the DC operating point of an N-channel JFET self-bias circuit from lab-style inputs (`I_DSS` in mA, voltages in V, resistors in kΩ). It provides:

- **Transfer Characteristic:** `I_D` vs `V_GS`
- **Output / Drain Characteristic:** `I_D` vs `V_DS` with the Q-point clearly marked
- **Circuit Schematic:** N-channel JFET with `V_DD`, `R_D`, `R_S`, `R_G`, and live Q-point labels
- **Q-point Display:** `I_DQ`, `V_GSQ`, `V_DSQ`, and Region Status (`Saturation` / `Triode` / `Cut-off`)
- **Validation Box:** `V_DS >= V_GS - V_P` and `V_P <= V_GS <= 0`
- **Presets:** `Preset 1: Saturation Region` and `Preset 2: Triode Region`
- **Bonus:** export the Q-point and validation data to CSV (`jfet-lab05-qpoint.csv`) plus the existing JSON export

The GitHub Pages version is a **static site**: it runs directly from `index.html` using a built-in JavaScript solver fallback and does **not** need a Python or Node backend. For local use, `web/server.py` serves the same UI and optionally uses the Python solver through `/api/analyze`.

---

## Circuit Description & Equations / คำอธิบายวงจรและสมการ

### Self-bias circuit

Gate is tied to ground through `R_G`. Because the gate current is approximately zero (`I_G ≈ 0`), `R_G` is circuit context only and does not enter the DC equations.

```text
V_DD ── R_D ── Drain(Q1)
                 │
              N-JFET
                 │
              Source ── R_S ── GND
Gate ── R_G ── GND
```

### 1. Shockley transfer equation

Use Shockley's equation only inside the valid gate-source range:

```text
I_D = I_DSS * (1 - V_GS / V_P)^2      for V_P <= V_GS <= 0
```

Cut-off condition:

```text
I_D = 0                                when V_GS <= V_P
```

For an N-channel JFET, `V_P < 0`.

### 2. Self-bias line

With `V_G = 0` and `V_S = I_D * R_S`:

```text
V_GS = -I_D * R_S
```

This comes from `V_G = 0` and `V_S = I_D * R_S`, so `V_GS = V_G - V_S = -I_D * R_S`.

Substitute this into Shockley's equation and solve the resulting quadratic. Keep only roots with `I_D > 0` and `V_P <= V_GS <= 0`; the physical Shockley-region root is selected.

### 3. Drain-source voltage

```text
V_DS = V_DD - I_D * (R_D + R_S)
```

### 4. Operating-region and validity conditions

```text
Saturation : V_DS >= V_GS - V_P
Triode     : V_DS <  V_GS - V_P while V_P < V_GS <= 0
Cut-off    : V_GS <= V_P and I_D = 0
```

The validation box checks:

```text
V_P <= V_GS <= 0
V_DS >= V_GS - V_P
I_G ≈ 0
```

The UI labels the Python API's `Ohmic` result as `Triode` so that the displayed statuses match the lab requirement (`Saturation` / `Triode` / `Cut-off`).

### Reference result

With `I_DSS = 10 mA`, `V_P = -4 V`, `V_DD = 12 V`, `R_D = 1 kΩ`, `R_S = 1 kΩ`:

```text
I_DQ  = 2.1467 mA
V_GSQ = -2.1467 V
V_DSQ = 7.7066 V
Region: Saturation
Check : 7.7066 V >= 1.8533 V  (PASS)
```

Manual-vs-script validation cases (J1, J3, J4, J5, J6) are documented in [`docs/validation.md`](docs/validation.md).

---

## How to use / วิธีใช้งาน

### A. GitHub Pages (no backend)

1. Open the live demo URL above after the repository owner replaces the placeholders.
2. The page loads `index.html`, `styles.css`, `browser_solver.js`, and `app.js` with relative paths.
3. Change parameters or click `Preset 1: Saturation Region` / `Preset 2: Triode Region`.
4. Click **Run Simulation** or **Validate** to refresh the charts, schematic, Q-point, and validation box.
5. Click **CSV** to download `jfet-lab05-qpoint.csv`.

### B. Local web app (optional Python API)

Python 3 is required only for the optional local API server.

```bash
python -m pip install -r requirements.txt
python web/server.py
```

Open:

```text
http://127.0.0.1:8000/
```

Custom port:

```bash
python web/server.py 8001
```

On `localhost` / `127.0.0.1`, the UI first calls `POST /api/analyze`, which reuses `src/jfet_analyzer.py`. If the server is stopped, the same UI automatically falls back to `browser_solver.js`.

### C. CLI analyzer

Run from the project root:

```bash
python src/jfet_analyzer.py
```

Prompts:

- `I_DSS (mA)`
- `V_P (V, negative for N-channel, e.g. -4)`
- `V_DD (V)`
- `R_D (kΩ)`
- `R_S (kΩ)`
- Custom `V_GS` sweep choice (press `n` for the default `V_P` to `0 V` sweep)

The CLI prints the DC result and saves the transfer plot to `outputs/jfet_analysis.png`.

### D. Tests

```bash
python -m unittest discover -s tests -v
node --test tests/browser_solver.test.js
```

---

## UI Features / ฟีเจอร์ในหน้าเว็บ

- Two main graphs: transfer characteristic and output/drain characteristic with a marked Q-point
- Live IEC-style circuit schematic with dark slate resistor blocks and three-bar grounds
- Q-point cards and region pill
- Validation box with pass/fail status and Thai/English reason text
- **Preset 1: Saturation Region** — `V_DD = 12 V`, others default → `V_DSQ = 7.7066 V`, PASS
- **Preset 2: Triode Region** — `V_DD = 5 V`, others default → `V_DSQ = 0.7066 V`, saturation FAIL, region `Triode`
- **Export** for JSON and **CSV** for a compact spreadsheet-friendly table
- Clean light theme with UTF-8 units and symbols (`Ω`, `≈`, `≤`, `≥`, `–`)

---

## Technologies / เทคโนโลยีที่ใช้

- **Frontend:** HTML5, CSS3, SVG, vanilla JavaScript (no framework, no build step)
- **Static hosting:** GitHub Pages, root folder source
- **Local API/server:** Python 3 standard library (`http.server`)
- **CLI / core solver:** Python 3, `numpy`, `matplotlib`
- **Browser solver:** `browser_solver.js`, a parity port of the local API for backend-free hosting
- **Tests:** Python `unittest`, Node.js built-in test runner

`requirements.txt` contains:

```text
matplotlib
numpy
```

---

## Folder Structure / โครงสร้างไฟล์

```text
.
├── index.html                  # GitHub Pages entry point (static)
├── styles.css                  # Light-theme UI styles
├── app.js                      # UI, charts, presets, CSV, solver orchestration
├── browser_solver.js           # Browser-side solver for static hosting
├── README.md                   # This submission README
├── requirements.txt
├── web/
│   └── server.py               # Local stdlib server + /api/analyze + /api/health
├── src/
│   └── jfet_analyzer.py        # CLI / core calculation logic
├── tests/
│   ├── test_schematic_svg.py
│   ├── test_static_site.py
│   ├── test_readme.py
│   └── browser_solver.test.js
├── docs/
│   ├── ideas.md
│   ├── design.md
│   ├── validation.md
│   └── superpowers/            # Design and implementation records
└── outputs/
    └── jfet_analysis.png       # Generated CLI plot
```

---

## GitHub Pages Setup / ตั้งค่า GitHub Pages

After pushing to GitHub:

1. Go to the repository page.
2. Open **Settings**.
3. In the left sidebar, select **Pages**.
4. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
5. Set **Branch** to `main`.
6. Set the folder to **`/ (root)`**.
7. Click **Save**.
8. Wait for the deployment to finish, then use `https://[ใส่-GitHub-Username].github.io/[ใส่ชื่อ-Repo]/` as the live demo URL.

No backend, Python server, or Node server is required on GitHub Pages; `browser_solver.js` handles the calculation in the browser.

---

## Notes / หมายเหตุ

- DC analysis only; AC small-signal analysis, MOSFETs, and SPICE are out of scope.
- `R_G` does not affect the DC Q-point because `I_G ≈ 0`.
- `docs/design.md` records the approved CLI design and data-flow diagram.
- `docs/ideas.md` records the original idea and review decisions.
- `docs/validation.md` records the manual-vs-script verification cases.
