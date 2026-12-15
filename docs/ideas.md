# Project Idea: jfet-analyzer (N-Channel JFET Transfer & Self-Bias Analyzer)

## Before AI

- ผู้ใช้งาน: นักศึกษาวิศวกรรมไฟฟ้าและผู้ที่ต้องการทบทวนพฤติกรรมกระแสและจุดทำงาน DC ของวงจร N-channel JFET แบบ Self-Bias
- ปัญหา: การคำนวณกราฟ Transfer Characteristic ตามสมการ Shockley และการหาจุดทำงาน Q-point ร่วมกับวงจร Self-Bias ด้วยมือใช้เวลาและอาจเลือกคำตอบผิดช่วงการทำงานได้ง่าย
- Inputs ที่ต้องใช้: พารามิเตอร์ของ N-channel JFET ได้แก่ I_DSS และ V_P (ค่าติดลบ V_P < 0) ช่วงแรงดัน V_GS สำหรับสร้างกราฟ และค่าในวงจร Self-Bias ได้แก่ V_DD, R_D, R_S (โดย Gate ต่อกราวด์ผ่าน R_G และสมมติให้ I_G ≈ 0)
- Outputs ที่ต้องการ: ข้อมูลและกราฟความสัมพันธ์ I_D เทียบกับ V_GS ที่มีหน่วยชัดเจน รวมถึงจุดทำงาน DC (I_DQ, V_GSQ, V_DSQ) และสถานะของบริเวณการทำงาน
- ข้อควรระวังทางวิศวกรรมไฟฟ้า: ต้องคุมหน่วยให้สอดคล้องกันตลอด (เช่น mA, kΩ, V หรือหน่วย SI ล้วน) รองรับช่วง Cutoff เมื่อ V_GS <= V_P เลือกเฉพาะรากทางฟิสิกส์ที่อยู่ในช่วง V_P <= V_GS <= 0 และตรวจเงื่อนไข Saturation (V_DS >= V_GS - V_P) หากไม่ผ่านต้องแจ้ง Warning แทนการอ้างผลว่าเป็น Q-point ที่ถูกต้อง
- ชื่อโปรเจกต์: jfet-analyzer (N-Channel JFET Transfer & Self-Bias Analyzer)
- Scope เบื้องต้น: โฟกัสเฉพาะ Transfer Curve และ Self-Bias Q-point ของ N-channel JFET แบบ DC ไม่รวม AC, MOSFET, Web UI หรือ SPICE

## Initial Scope

- โฟกัสเฉพาะ Transfer Curve และ Self-Bias Q-point ของ N-channel JFET แบบ DC
- ไม่รวมการวิเคราะห์ AC small-signal, MOSFET, Web UI หรือการจำลองแบบ SPICE
- เป้าหมายคือทำให้คำนวณและแสดงผลได้ถูกต้อง ชัดเจน และตรวจสอบได้ภายในเวลาแลป 3 ชั่วโมง

## AI Review

### Review points (from discussion)

1. **Deliverable and plot structure:** Three options were reviewed for a 3-hour lab: (A) a CLI script that prompts for inputs, prints `I_DQ, V_GSQ, V_DSQ` + status, and plots the Shockley transfer curve + self-bias load line + marked Q-point; (B) same as A but transfer-curve plot only with Q-point as text; (C) a small module/functions + demo script (no interactive prompts), plot optional. Option A gives the clearest engineering feedback because the graphical intersection makes the Q-point easy to verify against the calculation.
2. **Role of `R_G` when `I_G ≈ 0`:** `R_G` is part of the self-bias circuit context (gate tied to ground through `R_G`), but with the DC assumption `I_G ≈ 0` it does not enter the Q-point math (`V_G = 0`, so `V_GS = -I_D * R_S`). The review noted this assumption must be stated explicitly to avoid confusing users about why `R_G` is listed but not used in the Shockley/self-bias calculation.
3. **Units/input contract (consistency risk):** Mixed lab units are convenient but error-prone if not handled consistently. The review identified the need for a clear contract: accept `I_DSS` in mA, `V_P/V_DD/V_GS` in V, and `R_D/R_S` in kΩ; convert internally to SI (A, V, Ω) before solving equations; and present/plot results in mA and V with explicit unit labels on outputs and axes.
4. **V_GS sweep specification:** The transfer curve needs a defined `V_GS` range and step/point count. The review compared a sensible default (sweep from `V_P` to `0 V`) with fully custom prompts and a fixed no-customization range; a default with an optional override keeps the lab fast while allowing exploration.
5. **Invalid-input and invalid-operating-point behavior:** Validation is a missing requirement in the original draft: `I_DSS > 0`, `V_P < 0`, `V_DD > 0`, `R_D > 0`, `R_S > 0`, and sane custom sweep parameters must be checked up front. The review also clarified what to do when no physical root exists or the saturation/pinch-off condition (`V_DS >= V_GS - V_P`) fails: warn and mark the point invalid rather than presenting it as a correct Q-point. Plotting should still proceed where possible to help diagnose the failure visually.
6. **Output language and status wording:** The original draft listed outputs and warnings but did not specify language. The review clarified that Thai prompts/warnings improve readability for the student user, while standard engineering symbols and units must remain unambiguous on all printed results and plot axes.
7. **Model-validity constraints to preserve:** Use Shockley `I_D = I_DSS * (1 - V_GS/V_P)^2` only for `V_P <= V_GS <= 0` and `I_D = 0` for cutoff (`V_GS <= V_P`); solve self-bias with `V_GS = -I_D * R_S`; select only the physically valid quadratic root in `V_P <= V_GS <= 0`; compute `V_DS = V_DD - I_D*(R_D + R_S)`; and verify saturation/pinch-off (`V_DS >= V_GS - V_P`) before reporting a valid Q-point (otherwise issue a warning).

### My decision

- **Decision:** I choose **Option A (modified to include both display and file output)**. The deliverable will be a CLI script that prompts for inputs, prints `I_DQ`, `V_GSQ`, `V_DSQ` and operating-region/status clearly, and generates a matplotlib plot showing the Shockley transfer curve, the self-bias load line, and the marked Q-point. The plot will be **both displayed on screen and saved as a PNG file** (e.g., `outputs/transfer_curve.png`) with clear axis labels and units.
- **Units decision:** I choose **Option A for units**. Inputs will be accepted in lab units (`I_DSS` in mA, `V_P/V_DD/V_GS` in V, `R_D/R_S` in kΩ), converted internally to SI before calculations, and results/plots will be reported in mA and V with explicit unit labels.
- **V_GS sweep decision:** I choose **Option A for the sweep**. The default `V_GS` sweep will run from `V_P` to `0 V` with evenly spaced points (e.g., 200), with an optional prompt to enter custom start/stop/step values instead.
- **Validation/warning decision:** I choose **Option A for invalid inputs and invalid operating points**. Inputs and sweep parameters will be validated up front with a clear error and re-prompt (or exit). If no physical root exists or the saturation/pinch-off condition fails, the program will print a clear WARNING and mark the operating point invalid for a valid saturation Q-point, while still plotting the transfer curve and load line where possible.
- **Language decision:** I choose **Option A**. Thai prompts and warnings will be used for readability, while all printed outputs and plot axes will use standard engineering symbols/units (`I_DQ`, `V_GSQ`, `V_DSQ`, `V_DS >= V_GS - V_P`, `mA`, `V`, `kΩ`) to stay unambiguous.
- **Engineering reason (agree/modify):** I agree with Option A because showing the load-line/transfer-curve intersection provides a visual cross-check against the numerical Q-point, which reduces sign/range mistakes common in hand calculations. I modify the output to “both display and save PNG” so the result is immediately visible during the lab run and also preserved as evidence/artifact for the report without rerunning. I also fix the unit convention to lab-style inputs with SI-internal conversion to match common datasheet/lab practice while preventing unit-mismatch errors, use a default `V_P..0` sweep with an optional custom override so the lab runs quickly by default but still lets me explore other ranges, add up-front validation plus explicit warning behavior so impossible inputs or out-of-region points are never reported as a correct Q-point, and use mixed Thai/English output so the lab workflow is readable without sacrificing standard notation. Keeping the scope to DC transfer + self-bias (and explicitly documenting `I_G ≈ 0` so `R_G` is contextual, not a DC equation input) keeps the work feasible within one 3-hour session while still enforcing the key validity checks (units consistency, cutoff, physical root selection, and saturation/pinch-off warning).

### Review status: COMPLETE

All design questions have been answered and the design is ready for sign-off. No application code has been written.
