# jfet-analyzer — N-channel JFET Transfer & Self-Bias Analyzer (Lab 05)

## Project overview

`jfet-analyzer` is a small Python CLI tool for **ENG29 2121 Lab 05** that analyzes the DC behavior of an **N-channel JFET** using:

- **Shockley transfer characteristic**: `I_D = I_DSS * (1 - V_GS / V_P)^2`
- **DC self-bias Q-point analysis** (gate tied to ground through `R_G`, assuming `I_G ≈ 0`)

The program prompts for lab-style inputs, validates them, solves the operating point, prints a clear result/status, and generates a matplotlib plot.

## Scope

### In scope
- N-channel JFET only (`V_P < 0`)
- DC transfer curve (`I_D` vs `V_GS`)
- DC self-bias operating point (`I_DQ`, `V_GSQ`, `V_DSQ`)
- Input/sweep validation and clear warnings
- CLI plot with transfer curve, self-bias load line, and operating-point marker
- CLI plot displayed on screen and saved as PNG
- Optional local web UI (`web/`) for interactive parameter entry, circuit visualization, charts, and validation (reuses `src/jfet_analyzer.py` logic via a small stdlib Python server)

### Out of scope
- AC small-signal analysis
- MOSFET analysis
- External web framework / frontend build toolchain
- SPICE/ngspice integration

## Model, units, and limitations/warnings

### Units (input/output contract)
- Inputs (lab units): `I_DSS` in **mA**, `V_P`/`V_DD`/`V_GS` in **V**, `R_D`/`R_S` in **kΩ**
- Internal calculations: converted to **SI** (`A`, `V`, `Ω`) before solving equations
- Printed results and plot labels: reported in **mA** and **V** (with explicit unit labels)

### Model assumptions / validity rules
- N-channel JFET, `V_P < 0`
- Shockley equation is applied only for `V_P <= V_GS <= 0`
- Cutoff: `I_D = 0` when `V_GS <= V_P`
- Self-bias relation (with `V_G = 0`, `I_G ≈ 0`): `V_GS = -I_D * R_S`
- `R_G` is circuit context only (not used in DC math when `I_G ≈ 0`)
- Physical root selection: only roots with `V_P <= V_GS <= 0` are accepted
- Saturation/pinch-off check for a valid Q-point: `V_DS >= V_GS - V_P`, where `V_DS = V_DD - I_D * (R_D + R_S)`

### Warnings / safety behavior
- Invalid inputs or invalid custom sweep parameters are rejected with a clear Thai error message (re-prompt/clean exit behavior).
- If no physical root exists, or if saturation fails (`V_DS < V_GS - V_P`), the program prints a **WARNING** and marks the operating point as invalid for a valid saturation Q-point.
- The program does **not** claim an invalid operating point as a correct Q-point.
- When possible, plotting still proceeds to help diagnose the result visually.

## Folder structure

```text
.
├── README.md
├── requirements.txt
├── docs/
│   ├── ideas.md          # Problem statement, review notes, and decisions
│   ├── design.md         # Approved design (includes DFD and sign-off)
│   └── validation.md     # Manual-vs-script validation cases (Lab 05)
├── src/
│   └── jfet_analyzer.py  # Main CLI analyzer / core calculation logic (Python)
├── web/
│   ├── index.html        # Virtual lab UI (layout, circuit, controls, charts, validation)
│   ├── styles.css        # UI styling
│   ├── app.js            # Frontend interaction + chart rendering
│   └── server.py         # Local stdlib server + JSON API reusing src/jfet_analyzer.py
└── outputs/
    └── jfet_analysis.png # Generated plot from CLI run
```

## Setup

### Prerequisites
- Python 3 installed
- `pip` available

### Install dependencies

From the project root:

```bash
python -m pip install -r requirements.txt
```

Dependencies (from `requirements.txt`):
- `matplotlib`
- `numpy`

## Run (CLI)

Run from the **project root**:

```bash
python src/jfet_analyzer.py
```

The CLI prompts for:
- `I_DSS (mA)`
- `V_P (V, negative for N-channel, e.g. -4)`
- `V_DD (V)`
- `R_D (kΩ)`
- `R_S (kΩ)`
- Optional custom `V_GS` sweep (`start/stop/step` in V). Default is `V_P` to `0 V` (about 200 points).

## Run (Web Virtual Lab UI)

The web app is a local, no-extra-dependency UI (static frontend + Python stdlib server). It **reuses the existing Python solver** in `src/jfet_analyzer.py` through `web/server.py` (no duplicated Q-point math).

Run from the **project root**:

```bash
python web/server.py
```

Then open:

```text
http://127.0.0.1:8000
```

Optional (custom port):

```bash
python web/server.py 8001
```

### Web UI features
- Top bar: lab title, active mode, and quick actions (**Run Simulation**, **Validate**, **Reset**, **Export**)
- Left sidebar: `Overview / Simulation / Validation / Reports` navigation, JFET/bias presets, sweep settings, project summary
- Circuit schematic: N-channel self-bias circuit with labeled `V_DD`, `R_D`, `R_S`, `R_G`, and live `V_GSQ/I_DQ/V_DSQ` display
- Interactive controls: `V_DD`, `R_D`, `R_S`, `I_DSS`, `V_P (V_GS(off))`, `R_G` (context), sweep points
- Results: Shockley/self-bias Q-point calculation, region classification (`Saturation`, `Cut-off`, `Ohmic`), and saturation check (`V_DS >= V_GS - V_P`)
- Charts: Transfer characteristic (`I_D` vs `V_GS`) with load line + Q-point marker, and output/drain characteristic (`I_D` vs `V_DS`) with DC load line + saturation boundary
- Validation/Reports: pass/fail checks and JSON export for lab report evidence

## Sample input / output

### Sample inputs (lab units)
- `I_DSS = 10 mA`
- `V_P = -4 V`
- `V_DD = 12 V`
- `R_D = 1 kΩ`
- `R_S = 1 kΩ`
- `V_GS` sweep: default (`n`)

### Sample CLI session (representative)

```text
N-channel JFET Transfer & Self-Bias Analyzer
หน่วยนำเข้า: I_DSS (mA), V_P/V_DD (V), R_D/R_S (kΩ)

ป้อนพารามิเตอร์ N-channel JFET (หน่วยตามที่ระบุ):
I_DSS (mA): 10
V_P (V, ค่าติดลบ เช่น -4): -4
V_DD (V): 12
R_D (kΩ): 1
R_S (kΩ): 1

หมายเหตุ: R_G ใช้สำหรับอธิบายวงจรเท่านั้น เพราะ I_G ≈ 0 จึงไม่ปรากฏในสมการ DC

ต้องการกำหนดช่วง V_GS เองหรือไม่? [y/n, ค่าเริ่มต้น n = V_P..0 V]: n

=== ผลการวิเคราะห์ DC ===
สถานะ: VALID SATURATION Q-POINT
I_DQ   = 2.1467 mA
V_GSQ  = -2.1467 V
V_DSQ  = 7.7066 V
เงื่อนไข: V_DS >= V_GS - V_P
ตรวจสอบ: 7.7066 V >= 1.8533 V
รายละเอียด: ผ่านเงื่อนไข V_DS >= V_GS - V_P

บันทึกกราฟ PNG ที่: <project-root>/outputs/jfet_analysis.png
```

> Note: The exact saved PNG path is printed as an absolute path on your machine. The file is saved to `outputs/jfet_analysis.png`.

### Generated plot output
- Displayed on screen (matplotlib window)
- Saved PNG path: `outputs/jfet_analysis.png`

The plot includes:
- Shockley transfer characteristic (`I_D` vs `V_GS`)
- Self-bias load line (`V_GS = -I_D * R_S`)
- Q-point / operating-point marker and annotation
- Axis labels with units (`V_GS (V)`, `I_D (mA)`), legend, and grid

## Verification

Manual-vs-script verification results are documented in [`docs/validation.md`](docs/validation.md).

That report includes 5 Lab 05 cases (**J1, J3, J4, J5, J6**) covering:
- Transfer curve + cutoff behavior
- Valid self-bias Q-point cases
- A self-bias saturation warning / invalid operating-point case

The report also includes step-by-step manual reference calculations (including physical root selection `V_P <= V_GS <= 0` and the `V_DS >= V_GS - V_P` check) and records observed values obtained by running the actual Python functions from `src/jfet_analyzer.py`. See the validation document for the exact cases and outcomes; this README does not add unverified claims beyond that report.

## Notes

- This project is intentionally limited to the DC scope defined in `docs/design.md`.
- For implementation details and the data-flow diagram, see [`docs/design.md`](docs/design.md).
- For the original problem statement and review decisions, see [`docs/ideas.md`](docs/ideas.md).
