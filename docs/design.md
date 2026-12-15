# Design: jfet-analyzer (N-Channel JFET Transfer & Self-Bias Analyzer)

## 1. Purpose

Build a small, lab-friendly Python CLI that computes and visualizes the DC transfer characteristic and self-bias operating point of an N-channel JFET. The analyzer must be feasible to use and test within one 3-hour lab session and must avoid misleading results by validating inputs and checking model validity before reporting a Q-point.

## 2. Scope

### In scope
- DC transfer characteristic using the Shockley equation.
- Self-bias Q-point analysis for an N-channel JFET with gate tied to ground through `R_G` and `I_G ≈ 0`.
- Input validation and re-prompt for lab-unit inputs.
- Physical-root selection and operating-region validity checks.
- Matplotlib visualization: transfer curve, self-bias load line, and operating point.
- Thai prompts/warnings with standard engineering symbols and units in printed output and plot labels.

### Out of scope
- AC small-signal analysis.
- MOSFET analysis.
- Web UI.
- SPICE integration.

## 3. Technology and project structure
- Language: Python 3.
- Plotting: `matplotlib`.
- Numerical arrays: `numpy`.
- Dependencies are listed in `requirements.txt`.
- Main application file: `src/jfet_analyzer.py`.
- PNG output directory: `outputs/`.
- Default PNG file: `outputs/jfet_analysis.png`.
- The program must be runnable from the project root with:
  - `python src/jfet_analyzer.py`

## 4. Input contract

Prompts and warnings are written in Thai for readability. Engineering symbols and units remain in standard notation.

| Input | Prompt unit | Internal unit | Validation |
|---|---:|---:|---|
| `I_DSS` | mA | A | `I_DSS > 0` |
| `V_P` | V | V | `V_P < 0` |
| `V_DD` | V | V | `V_DD > 0` |
| `R_D` | kΩ | Ω | `R_D > 0` |
| `R_S` | kΩ | Ω | `R_S > 0` |

Conversion rules:
- `I_DSS_A = I_DSS_mA * 1e-3`
- `R_D_ohm = R_D_kohm * 1e3`
- `R_S_ohm = R_S_kohm * 1e3`
- Voltages are already in volts.

`R_G` is context only. Because `I_G ≈ 0`, `V_G = 0` and `R_G` does not enter the DC equations.

## 5. V_GS sweep contract

- Default sweep: `V_P` to `0 V`.
- Default point count: approximately 200 evenly spaced points.
- User may choose a custom sweep.
- Custom sweep requires numeric `start`, `stop`, and `step`.
- Validation:
  - `start < stop`
  - `step > 0`
  - generated list is non-empty
  - maximum number of points is bounded to prevent accidental huge runs
- If custom sweep validation fails, re-prompt or exit cleanly with a clear Thai error message.

## 6. Physics model and calculation rules

### Transfer characteristic
For each `V_GS`:

- If `V_GS <= V_P`: cutoff, `I_D = 0`.
- If `V_P < V_GS <= 0`: Shockley equation:
  `I_D = I_DSS * (1 - V_GS / V_P)^2`
- Values above `0 V` are not used by the default sweep. If a custom sweep includes them, the program must not extrapolate Shockley beyond the valid model range; it should show a warning that the model is defined only for `V_P <= V_GS <= 0` and exclude or clamp those points for the transfer calculation.

### Self-bias Q-point
With `V_G = 0`:

- `V_GS = -I_D * R_S`

Substitute into Shockley:

- `I_D = I_DSS * (1 + I_D * R_S / V_P)^2`

Solve the quadratic equation, collect real roots, and keep only roots satisfying:
- `I_D > 0`
- `V_P <= V_GS <= 0`

If no physically valid root exists, report a clear warning and do not claim a valid Q-point.

For the selected root:

- `V_GSQ = -I_DQ * R_S`
- `V_DSQ = V_DD - I_DQ * (R_D + R_S)`

### Saturation / pinch-off check
A valid amplifier Q-point requires:

- `V_DS >= V_GS - V_P`

If this condition fails, print a clear warning and mark the operating point invalid for a valid saturation Q-point. Plotting must still proceed where possible to help diagnose the failure.

## 7. Output contract

### Printed CLI output
- Use Thai labels/prompts/warnings for readability.
- Keep engineering symbols and units unambiguous:
  - `I_DQ` in mA
  - `V_GSQ` in V
  - `V_DSQ` in V
  - saturation condition shown as `V_DS >= V_GS - V_P`
  - resistances in kΩ where displayed
- Print validation status and operating-region status clearly.
- Never present an invalid/no-root/cutoff/saturation-failed result as a correct Q-point.

### Plot output
A matplotlib figure must include:
- Shockley transfer characteristic `I_D` vs `V_GS`.
- Self-bias load line in the `I_D` vs `V_GS` plane from `V_GS = -I_D * R_S`.
- Operating point marker and annotation.
- Axis labels with units, e.g. `V_GS (V)` and `I_D (mA)`.
- Legend and grid.
- Title indicating valid or invalid operating point.

The plot must be:
- displayed on screen with `matplotlib.pyplot.show()`
- saved as PNG to `outputs/jfet_analysis.png` (create `outputs/` if needed)

## 8. Data Flow Diagram (DFD)

```text
┌────────────────────┐
│ User in Lab (CLI)  │
│ Thai prompts/errors│
└─────────┬──────────┘
          │ I_DSS(mA), V_P(V), V_DD(V),
          │ R_D(kΩ), R_S(kΩ), sweep choice
          ▼
┌──────────────────────────────┐
│ Input + Sweep Validation     │
│ - positive/nonzero checks    │
│ - V_P < 0                    │
│ - custom start/stop/step     │
│ - re-prompt or clean exit    │
└─────────┬────────────────────┘
          │ valid lab-unit values
          ▼
┌──────────────────────────────┐
│ Unit Conversion to SI        │
│ mA → A, kΩ → Ω, V unchanged  │
└─────────┬────────────────────┘
          │ SI values
          ├──────────────────────────────┐
          ▼                              ▼
┌──────────────────────────────┐ ┌──────────────────────────────┐
│ Transfer Curve Calculation   │ │ Self-Bias Q-Point Solver     │
│ - Shockley in valid range    │ │ - solve V_GS = -I_D R_S      │
│ - cutoff outside range       │ │ - choose physical root       │
└─────────┬────────────────────┘ └─────────┬────────────────────┘
          │ I_D(V_GS) array                │ root/no-root status
          ▼                              ▼
┌──────────────────────────────────────────────────────────────┐
│ Operating-Point Validity Check                               │
│ - physical root exists?                                      │
│ - V_P <= V_GSQ <= 0?                                         │
│ - V_DS >= V_GS - V_P (saturation/pinch-off)?                 │
│ - warning + invalid status if any check fails                │
└─────────┬────────────────────────────────────────────────────┘
          │ curve data + load line + Q-point/status
          ▼
┌──────────────────────────────┐
│ Output Formatting            │
│ Thai prompts/warnings +      │
│ standard I_DQ/V_GSQ/V_DSQ    │
│ symbols and mA/V units       │
└─────────┬────────────────────┘
          │ printed text + plot data
          ▼
┌──────────────────────────────┐
│ Matplotlib Output            │
│ - transfer curve             │
│ - self-bias load line        │
│ - Q-point marker/annotation  │
│ - show on screen             │
│ - save outputs/jfet_analysis.png │
└──────────────────────────────┘
```

## 9. Error and warning behavior

- Invalid numeric input: print Thai error and re-prompt.
- Invalid custom sweep: print Thai error and re-prompt.
- Clean exit: support Ctrl+C / EOF without traceback.
- No physical root: print `WARNING` in Thai/English, mark operating point invalid, and continue plotting the transfer curve/load line if possible.
- Saturation failure: print `WARNING` in Thai/English with the failed condition `V_DS >= V_GS - V_P`, mark operating point invalid, and continue plotting.

## 10. Verification plan

Manual lab checks:
1. Run with representative values (e.g., `I_DSS = 10 mA`, `V_P = -4 V`, `V_DD = 12 V`, `R_D = 1 kΩ`, `R_S = 1 kΩ`) and confirm printed values match hand calculation.
2. Confirm units: input mA/kΩ/V, internal A/Ω/V, output mA/V.
3. Confirm cutoff behavior for `V_GS <= V_P`.
4. Confirm physical-root selection (discard root outside `V_P <= V_GS <= 0`).
5. Force saturation failure (e.g., low `V_DD` or high `R_D + R_S`) and confirm warning appears instead of a valid Q-point claim.
6. Confirm plot displays and PNG is saved to `outputs/jfet_analysis.png`.
7. Confirm Thai prompts/warnings and standard engineering symbols/units appear in CLI output and plot labels.

## 11. Sign-off

Design reviewed and approved by me
