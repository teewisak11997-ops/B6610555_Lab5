# Validation Report — ENG29 2121 Lab 05

## N-channel JFET Transfer Characteristic & Self-Bias DC Analyzer (`jfet-analyzer`)

This document validates the existing Python implementation in `src/jfet_analyzer.py` against manual calculations for an **N-channel JFET** (`V_P < 0`). No implementation code, dependencies, or behavior was changed for this validation.

**Observed values were obtained by running the actual Python functions** from `src/jfet_analyzer.py`:

```powershell
python -c "from src.jfet_analyzer import Inputs, shockley_id, solve_self_bias; ..."
```

The functions used were:
- `shockley_id(I_DSS, V_P, V_GS)` for transfer-curve points
- `solve_self_bias(Inputs(...))` for self-bias Q-point / warning cases

Units used in inputs: `I_DSS` in **mA**, `V_P/V_DD/V_GS` in **V**, `R_D/R_S` in **kΩ** (as required by the CLI/design).

---

## 1) Test table (5 cases)

| Case | Category | Input (with units) | Expected (manual/reference) | Observed (actual Python result) | PASS/FAIL |
|---|---|---|---|---|---|
| **J1** | Transfer Curve (Shockley + cutoff) | `I_DSS = 10 mA`, `V_P = -4 V`, sweep points: `V_GS = 0, -1, -2, -4, -5 V` | `V_GS=0 V -> I_D=10.000 mA`; `V_GS=-1 V -> 5.625 mA`; `V_GS=-2 V -> 2.500 mA`; `V_GS=-4 V -> 0.000 mA` (at `V_P`); `V_GS=-5 V -> 0.000 mA` because cutoff when `V_GS <= V_P` | `V_GS=0.0 V -> I_D=10.0 mA (Shockley region)`; `V_GS=-1.0 V -> I_D=5.625 mA`; `V_GS=-2.0 V -> I_D=2.5 mA`; `V_GS=-4.0 V -> I_D=0.0 mA (cutoff, V_GS <= V_P)`; `V_GS=-5.0 V -> I_D=0.0 mA (cutoff, V_GS <= V_P)` | **PASS** |
| **J3** | Valid Self-Bias Q-point | `I_DSS = 10 mA`, `V_P = -4 V`, `V_DD = 12 V`, `R_D = 1 kΩ`, `R_S = 0.5 kΩ` | Physical root only in `V_P <= V_GS <= 0`: `I_DQ = 3.36163 mA`, `V_GSQ = -1.68082 V`, `V_DSQ = 6.95755 V`; saturation check `V_DS >= V_GS - V_P` -> `6.95755 V >= 2.31918 V` (PASS), valid Q-point | `I_DQ = 3.36163 mA`, `V_GSQ = -1.680816 V`, `V_DSQ = 6.957551 V`, `is_valid=True`, status `VALID SATURATION Q-POINT`, reason `ผ่านเงื่อนไข V_DS >= V_GS - V_P` | **PASS** |
| **J4** | Valid Self-Bias Q-point | `I_DSS = 10 mA`, `V_P = -4 V`, `V_DD = 12 V`, `R_D = 1 kΩ`, `R_S = 1 kΩ` | `I_DQ = 2.14670 mA`, `V_GSQ = -2.14670 V`, `V_DSQ = 7.70660 V`; saturation check `7.70660 V >= 1.85330 V` (PASS), valid Q-point | `I_DQ = 2.14670 mA`, `V_GSQ = -2.146700 V`, `V_DSQ = 7.706600 V`, `is_valid=True`, status `VALID SATURATION Q-POINT` | **PASS** |
| **J5** | Self-Bias Saturation Warning (invalid operating point) | `I_DSS = 10 mA`, `V_P = -4 V`, `V_DD = 3 V`, `R_D = 1 kΩ`, `R_S = 1 kΩ` | Same DC root as J4 (`I_DQ = 2.14670 mA`, `V_GSQ = -2.14670 V`) but `V_DSQ = 3 - 2.14670*(2) = -1.29340 V`; saturation check `V_DS >= V_GS - V_P` -> `-1.29340 V >= 1.85330 V` is **FALSE** => print warning and mark invalid (not a valid saturation Q-point) | `I_DQ = 2.14670 mA`, `V_GSQ = -2.146700 V`, `V_DSQ = -1.293400 V`, `is_valid=False`, status `SATURATION FAIL`; warning printed: `Saturation/pinch-off ไม่ผ่าน: V_DS (-1.2934 V) < V_GS - V_P (1.8533 V)` and `จุดทำงานนี้ไม่ถูกต้องสำหรับ saturation Q-point` | **PASS** (warning behavior correct) |
| **J6** | Valid Self-Bias Q-point (larger `R_S`, deeper bias) | `I_DSS = 2 mA`, `V_P = -4 V`, `V_DD = 12 V`, `R_D = 1 kΩ`, `R_S = 5 kΩ` | Physical root gives `I_DQ = 0.42934 mA`, `V_GSQ = -2.14670 V`, `V_DSQ = 9.42396 V`; saturation check `9.42396 V >= 1.85330 V` (PASS), valid Q-point | `I_DQ = 0.42934 mA`, `V_GSQ = -2.146700 V`, `V_DSQ = 9.423960 V`, `is_valid=True`, status `VALID SATURATION Q-POINT` | **PASS** |

**Coverage summary:** J1 covers the Transfer Curve and cutoff (`V_GS <= V_P`). J3/J4/J6 cover valid Self-Bias Q-point solutions. J5 covers the Self-Bias Saturation Warning case.

---

## 2) Step-by-step manual reference calculation — Transfer case (J1)

**Case:** J1 transfer characteristic points  
**Given:** `I_DSS = 10 mA`, `V_P = -4 V` (N-channel, `V_P < 0`)  
**Model:** Shockley transfer equation

\[
I_D = I_{DSS}\left(1 - \frac{V_{GS}}{V_P}\right)^2, \quad \text{valid for } V_P \le V_{GS} \le 0
\]

Cutoff rule:
\[
I_D = 0, \quad \text{when } V_{GS} \le V_P
\]

### Point calculations

1. **`V_GS = 0 V`** (within `-4 V <= 0 <= 0`):
   - `I_D = 10 mA * (1 - 0/(-4))^2 = 10 mA * (1 - 0)^2 = 10 mA * 1 = 10.000 mA`

2. **`V_GS = -1 V`**:
   - `V_GS / V_P = (-1 V) / (-4 V) = 0.25`
   - `I_D = 10 mA * (1 - 0.25)^2 = 10 mA * (0.75)^2 = 10 mA * 0.5625 = 5.625 mA`

3. **`V_GS = -2 V`**:
   - `V_GS / V_P = (-2 V) / (-4 V) = 0.5`
   - `I_D = 10 mA * (1 - 0.5)^2 = 10 mA * (0.5)^2 = 10 mA * 0.25 = 2.500 mA`

4. **`V_GS = -4 V = V_P`** (boundary):
   - `V_GS / V_P = (-4 V) / (-4 V) = 1`
   - `I_D = 10 mA * (1 - 1)^2 = 10 mA * 0 = 0.000 mA`

5. **`V_GS = -5 V`** (`V_GS < V_P`, cutoff):
   - Condition: `-5 V <= -4 V` is true, so cutoff applies.
   - `I_D = 0.000 mA` (Shockley equation is not used outside the valid region).

**Result:** Manual values match the observed Python transfer values exactly for the tested points.

---

## 3) Step-by-step manual reference calculation — Self-Bias case (J3)

**Case:** J3 valid self-bias Q-point  
**Given (lab units):** `I_DSS = 10 mA`, `V_P = -4 V`, `V_DD = 12 V`, `R_D = 1 kΩ`, `R_S = 0.5 kΩ`  
**Assumption:** Gate tied to ground through `R_G`, `I_G ≈ 0` => `V_G = 0 V`, so `R_G` does not enter the DC equation.

### Step 3.1 — Convert to SI for calculation
- `I_DSS = 10 mA = 10 × 10^-3 A = 0.01 A`
- `R_D = 1 kΩ = 1000 Ω`
- `R_S = 0.5 kΩ = 500 Ω`
- `V_P = -4 V`, `V_DD = 12 V` (already in V)

### Step 3.2 — Write self-bias relation
Because `V_G = 0` and source voltage is `V_S = I_D * R_S`:
\[
V_{GS} = V_G - V_S = 0 - I_D R_S = -I_D R_S
\]

### Step 3.3 — Substitute into Shockley equation
For `V_P <= V_GS <= 0`:
\[
I_D = I_{DSS}\left(1 - \frac{V_{GS}}{V_P}\right)^2
\]
Substitute `V_GS = -I_D R_S` and `V_P = -4 V` (`|V_P| = 4 V`):
\[
\frac{V_{GS}}{V_P} = \frac{-I_D R_S}{-4} = \frac{I_D R_S}{4}
\]
So:
\[
I_D = I_{DSS}\left(1 - \frac{I_D R_S}{|V_P|}\right)^2
\]

### Step 3.4 — Solve quadratic (physical-root selection)
Let:
\[
x = \frac{I_D R_S}{|V_P|} \quad (\text{dimensionless})
\]
Then `I_D = x * |V_P| / R_S`, and the equation becomes:
\[
x\frac{|V_P|}{R_S} = I_{DSS}(1-x)^2
\]
Rearranged:
\[
I_{DSS}x^2 - \left(2I_{DSS} + \frac{|V_P|}{R_S}\right)x + I_{DSS} = 0
\]

Substitute numbers:
- `I_DSS = 0.01 A`
- `|V_P|/R_S = 4 V / 500 Ω = 0.008 A`
- `2I_DSS + |V_P|/R_S = 0.02 + 0.008 = 0.028 A`

Quadratic:
\[
0.01x^2 - 0.028x + 0.01 = 0
\]

Discriminant:
\[
D = (-0.028)^2 - 4(0.01)(0.01) = 0.000784 - 0.0004 = 0.000384
\]
\[
\sqrt{D} = 0.0195959179
\]

Roots:
\[
x_1 = \frac{0.028 + 0.0195959179}{0.02} = 2.3797958971
\]
\[
x_2 = \frac{0.028 - 0.0195959179}{0.02} = 0.4202041029
\]

Convert each root to `I_D` and `V_GS` (`I_D = x * |V_P|/R_S = x * 0.008 A`, `V_GS = -I_D * R_S`):

- **Root 1 (`x_1 = 2.3797958971`)**:
  - `I_D = 2.3797958971 * 0.008 = 0.01903836718 A = 19.03837 mA`
  - `V_GS = -0.01903836718 A * 500 Ω = -9.51918 V`
  - Check `V_P <= V_GS <= 0`: `-4 V <= -9.51918 V <= 0 V` is **FALSE** (too negative)
  - **Reject** (non-physical for the valid Shockley operating range)

- **Root 2 (`x_2 = 0.4202041029`)**:
  - `I_D = 0.4202041029 * 0.008 = 0.003361632823 A = 3.36163 mA`
  - `V_GS = -0.003361632823 A * 500 Ω = -1.680816412 V`
  - Check `V_P <= V_GS <= 0`: `-4 V <= -1.680816412 V <= 0 V` is **TRUE**
  - **Select this physical root**

### Step 3.5 — Compute `V_DS`
\[
V_{DS} = V_{DD} - I_D (R_D + R_S)
\]
\[
R_D + R_S = 1000\,\Omega + 500\,\Omega = 1500\,\Omega
\]
\[
V_{DS} = 12\,V - (0.003361632823\,A)(1500\,\Omega) = 12\,V - 5.042449235\,V = 6.957550765\,V
\]

### Step 3.6 — Saturation/pinch-off validity check
Required condition for a valid saturation Q-point:
\[
V_{DS} >= V_{GS} - V_P
\]
Compute right side:
\[
V_{GS} - V_P = (-1.680816412\,V) - (-4\,V) = 2.319183588\,V
\]
Check:
\[
6.957550765\,V >= 2.319183588\,V \quad \text{(TRUE)}
\]

### Step 3.7 — Final manual result (J3)
- `I_DQ = 3.36163 mA`
- `V_GSQ = -1.68082 V`
- `V_DSQ = 6.95755 V`
- Physical root selection: `x_2` selected, `x_1` rejected because `V_GS = -9.51918 V < V_P = -4 V`
- Saturation check: PASS (`V_DS >= V_GS - V_P`)
- **Conclusion:** Valid saturation Q-point

This matches the observed Python output for J3.

---

## 4) Notes on warning behavior (J5 reference)

J5 uses the same self-bias DC root as J4 (`I_DQ = 2.14670 mA`, `V_GSQ = -2.14670 V`) because `I_DSS`, `V_P`, and `R_S` are the same. The difference is the load supply:

- `V_DS = V_DD - I_D (R_D + R_S) = 3 V - (0.002146700168 A)(2000 Ω) = 3 V - 4.293400336 V = -1.293400336 V`
- Saturation limit: `V_GS - V_P = -2.146700168 V - (-4 V) = 1.853299832 V`
- Check: `-1.29340 V >= 1.85330 V` is **FALSE**

The program correctly reports a warning and marks the operating point as **not a valid saturation Q-point** instead of claiming a valid Q-point (and still can plot the curves for diagnosis), which matches the design/engineering safety requirement.

---

## 5) Validation conclusion

All 5 required cases (**J1, J3, J4, J5, J6**) passed their expected outcomes:
- Transfer curve/cutoff behavior: **PASS**
- Valid self-bias Q-point calculations: **PASS**
- Saturation warning/invalid operating-point handling: **PASS**

The implementation meets the ENG29 2121 Lab 05 requirements for the N-channel JFET (`V_P < 0`) DC transfer and self-bias analysis scope.