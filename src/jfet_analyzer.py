"""N-channel JFET transfer characteristic and self-bias DC analyzer.

This CLI follows docs/design.md. It accepts lab units, converts them to SI
internally, solves the self-bias Q-point, checks operating validity, and
plots the transfer characteristic with the self-bias load line.
"""

from __future__ import annotations

import math
import sys
from dataclasses import dataclass
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np

PROJECT_ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = PROJECT_ROOT / "outputs"
PNG_PATH = OUTPUT_DIR / "jfet_analysis.png"

DEFAULT_SWEEP_POINTS = 200
MAX_SWEEP_POINTS = 10000
ZERO_TOL = 1e-12


@dataclass(frozen=True)
class Inputs:
    """Validated inputs in SI units."""

    idss_a: float
    vp_v: float
    vdd_v: float
    rd_ohm: float
    rs_ohm: float


@dataclass(frozen=True)
class Sweep:
    """Validated V_GS sweep."""

    values_v: np.ndarray
    was_custom: bool


@dataclass(frozen=True)
class OperatingPoint:
    """Self-bias operating-point result and validity status."""

    id_a: float | None
    vgs_v: float | None
    vds_v: float | None
    is_valid: bool
    status: str
    reason: str


class CleanExit(Exception):
    """Raised when the user ends input with EOF/Ctrl+D."""


def read_float(prompt: str) -> float:
    """Read one float with a clear Thai error and re-prompt on bad input."""
    while True:
        try:
            raw = input(prompt).strip()
        except EOFError as exc:
            raise CleanExit from exc

        try:
            value = float(raw)
        except ValueError:
            print("ข้อผิดพลาด: กรุณากรอกตัวเลขที่ถูกต้อง (เช่น 10, -4, 1.5)")
            continue

        if not math.isfinite(value):
            print("ข้อผิดพลาด: ค่าต้องไม่เป็น inf หรือ NaN")
            continue
        return value


def read_yes_no(prompt: str) -> bool:
    """Read a yes/no answer with Thai prompts and default handling."""
    while True:
        try:
            raw = input(prompt).strip().lower()
        except EOFError as exc:
            raise CleanExit from exc

        if raw in {"", "n", "no", "ไม่", "ไม่ใช้"}:
            return False
        if raw in {"y", "yes", "ใช้", "ใช่"}:
            return True
        print("ข้อผิดพลาด: กรุณาตอบ y/yes หรือ n/no")


def positive_float(prompt: str, label: str) -> float:
    """Read a float that must be strictly positive."""
    while True:
        value = read_float(prompt)
        if value > 0:
            return value
        print(f"ข้อผิดพลาด: {label} ต้องมีค่ามากกว่า 0")


def read_inputs() -> Inputs:
    """Prompt for all lab-unit inputs, validate, and convert to SI."""
    print("\nป้อนพารามิเตอร์ N-channel JFET (หน่วยตามที่ระบุ):")

    idss_ma = positive_float("I_DSS (mA): ", "I_DSS")
    vp_v = read_float("V_P (V, ค่าติดลบ เช่น -4): ")
    while not vp_v < 0:
        print("ข้อผิดพลาด: V_P ต้องมีค่าน้อยกว่า 0 สำหรับ N-channel JFET")
        vp_v = read_float("V_P (V, ค่าติดลบ เช่น -4): ")

    vdd_v = positive_float("V_DD (V): ", "V_DD")
    rd_kohm = positive_float("R_D (kΩ): ", "R_D")
    rs_kohm = positive_float("R_S (kΩ): ", "R_S")

    print("\nหมายเหตุ: R_G ใช้สำหรับอธิบายวงจรเท่านั้น เพราะ I_G ≈ 0 จึงไม่ปรากฏในสมการ DC")

    return Inputs(
        idss_a=idss_ma * 1e-3,
        vp_v=vp_v,
        vdd_v=vdd_v,
        rd_ohm=rd_kohm * 1e3,
        rs_ohm=rs_kohm * 1e3,
    )


def build_sweep(vp_v: float) -> Sweep:
    """Build default or custom V_GS sweep with validation."""
    use_custom = read_yes_no(
        "\nต้องการกำหนดช่วง V_GS เองหรือไม่? [y/n, ค่าเริ่มต้น n = V_P..0 V]: "
    )
    if not use_custom:
        values = np.linspace(vp_v, 0.0, DEFAULT_SWEEP_POINTS)
        return Sweep(values_v=values, was_custom=False)

    while True:
        start_v = read_float("V_GS start (V): ")
        stop_v = read_float("V_GS stop (V): ")
        step_v = read_float("V_GS step (V): ")

        errors: list[str] = []
        if not math.isfinite(start_v) or not math.isfinite(stop_v) or not math.isfinite(step_v):
            errors.append("ค่า sweep ต้องเป็นตัวเลขที่ไม่เป็น inf/NaN")
        if not start_v < stop_v:
            errors.append("V_GS start ต้องน้อยกว่า V_GS stop")
        if not step_v > 0:
            errors.append("V_GS step ต้องมากกว่า 0")

        if errors:
            for error in errors:
                print(f"ข้อผิดพลาด: {error}")
            print("กรุณากรอกช่วง V_GS ใหม่")
            continue

        count = int(math.floor((stop_v - start_v) / step_v)) + 1
        if count < 1:
            print("ข้อผิดพลาด: ช่วง V_GS ต้องมีอย่างน้อย 1 จุด กรุณากรอกใหม่")
            continue
        if count > MAX_SWEEP_POINTS:
            print(
                f"ข้อผิดพลาด: จำนวนจุด {count} มากเกินไป "
                f"(สูงสุด {MAX_SWEEP_POINTS}) กรุณาเพิ่ม step"
            )
            continue

        values = start_v + step_v * np.arange(count, dtype=float)
        values[-1] = min(values[-1], stop_v)
        return Sweep(values_v=values, was_custom=True)


def shockley_id(idss_a: float, vp_v: float, vgs_v: float | np.ndarray) -> float | np.ndarray:
    """Return Shockley I_D for valid Shockley points."""
    return idss_a * (1.0 - np.asarray(vgs_v) / vp_v) ** 2


def transfer_curve(inputs: Inputs, sweep: Sweep) -> tuple[np.ndarray, np.ndarray]:
    """Compute I_D(V_GS), applying cutoff and model-range warnings."""
    vgs = sweep.values_v
    id_a = np.zeros_like(vgs, dtype=float)

    valid_mask = (vgs >= inputs.vp_v) & (vgs <= 0.0)
    cutoff_mask = vgs <= inputs.vp_v
    above_range_mask = vgs > 0.0

    id_a[valid_mask] = np.asarray(
        shockley_id(inputs.idss_a, inputs.vp_v, vgs[valid_mask]), dtype=float
    )
    id_a[cutoff_mask] = 0.0

    if np.any(above_range_mask):
        print(
            "WARNING: Shockley ใช้ได้เฉพาะ V_P <= V_GS <= 0; "
            "จุด V_GS > 0 ถูกตัดออกจากการคำนวณ transfer curve"
        )

    return vgs, id_a


def solve_self_bias(inputs: Inputs) -> OperatingPoint:
    """Solve V_GS = -I_D R_S with Shockley and check saturation."""
    idss_a = inputs.idss_a
    vp_v = inputs.vp_v
    rd_ohm = inputs.rd_ohm
    rs_ohm = inputs.rs_ohm

    if rs_ohm <= 0:
        return OperatingPoint(
            None,
            None,
            None,
            False,
            "INVALID",
            "R_S ต้องมากกว่า 0 สำหรับ self-bias",
        )

    # Substitute V_GS = -I_D R_S into Shockley and solve the quadratic.
    # Let x = I_D R_S / |V_P|. Then V_GS = -I_D R_S = -x |V_P| and
    # Shockley becomes I_D = I_DSS * (1 - x)^2.
    # But I_D = x |V_P| / R_S, giving:
    # I_DSS x^2 - (2 I_DSS + |V_P|/R_S) x + I_DSS = 0
    vp_abs = abs(vp_v)
    a_coeff = idss_a
    b_coeff = -(2.0 * idss_a + vp_abs / rs_ohm)
    c_coeff = idss_a
    discriminant = b_coeff**2 - 4.0 * a_coeff * c_coeff

    if discriminant < -ZERO_TOL:
        reason = "ไม่มีรากจริงจากสมการ self-bias (discriminant < 0)"
        print(f"WARNING: {reason}; ไม่สามารถอ้าง Q-point ที่ถูกต้องได้")
        return OperatingPoint(None, None, None, False, "NO VALID ROOT", reason)

    discriminant = max(discriminant, 0.0)
    sqrt_disc = math.sqrt(discriminant)
    candidates: list[float] = []
    for numerator in (-b_coeff + sqrt_disc, -b_coeff - sqrt_disc):
        if abs(a_coeff) <= ZERO_TOL:
            continue
        root_x = numerator / (2.0 * a_coeff)
        root_id = root_x * abs(vp_v) / rs_ohm
        if root_id > 0 and math.isfinite(root_id):
            candidates.append(root_id)

    physical_candidates: list[tuple[float, float]] = []
    for root_id in candidates:
        root_vgs = -root_id * rs_ohm
        if vp_v - ZERO_TOL <= root_vgs <= ZERO_TOL:
            physical_candidates.append((root_id, root_vgs))

    if not physical_candidates:
        reason = (
            "ไม่มีรากทางฟิสิกส์ในช่วง V_P <= V_GS <= 0 "
            "หรืออยู่ในย่าน cutoff"
        )
        print(f"WARNING: {reason}; ไม่สามารถอ้าง Q-point ที่ถูกต้องได้")
        return OperatingPoint(None, None, None, False, "NO PHYSICAL ROOT/CUTOFF", reason)

    # Prefer the ordinary Shockley-region root: larger V_GS (closer to 0 V).
    id_a, vgs_v = max(physical_candidates, key=lambda item: item[1])
    vds_v = inputs.vdd_v - id_a * (rd_ohm + rs_ohm)

    saturation_lhs = vds_v
    saturation_rhs = vgs_v - vp_v
    if saturation_lhs + ZERO_TOL < saturation_rhs:
        reason = (
            "Saturation/pinch-off ไม่ผ่าน: "
            f"V_DS ({vds_v:.6g} V) < V_GS - V_P ({saturation_rhs:.6g} V)"
        )
        print(f"WARNING: {reason}")
        print("WARNING: จุดทำงานนี้ไม่ถูกต้องสำหรับ saturation Q-point")
        return OperatingPoint(
            id_a,
            vgs_v,
            vds_v,
            False,
            "SATURATION FAIL",
            reason,
        )

    return OperatingPoint(
        id_a,
        vgs_v,
        vds_v,
        True,
        "VALID SATURATION Q-POINT",
        "ผ่านเงื่อนไข V_DS >= V_GS - V_P",
    )


def self_bias_line(inputs: Inputs, max_id_a: float) -> tuple[np.ndarray, np.ndarray]:
    """Return I_D samples and corresponding V_GS = -I_D R_S."""
    id_line = np.linspace(0.0, max_id_a, DEFAULT_SWEEP_POINTS)
    vgs_line = -id_line * inputs.rs_ohm
    return id_line, vgs_line


def print_results(inputs: Inputs, point: OperatingPoint) -> None:
    """Print operating-point values with Thai text and standard symbols."""
    print("\n=== ผลการวิเคราะห์ DC ===")
    print(f"สถานะ: {point.status}")
    if point.id_a is None or point.vgs_v is None or point.vds_v is None:
        print("ไม่มี Q-point ที่ใช้ได้: " + point.reason)
        print("I_DQ: N/A (mA)")
        print("V_GSQ: N/A (V)")
        print("V_DSQ: N/A (V)")
        return

    print(f"I_DQ   = {point.id_a * 1e3:.4f} mA")
    print(f"V_GSQ  = {point.vgs_v:.4f} V")
    print(f"V_DSQ  = {point.vds_v:.4f} V")
    print(f"เงื่อนไข: V_DS >= V_GS - V_P")
    print(
        f"ตรวจสอบ: {point.vds_v:.4f} V >= "
        f"{(point.vgs_v - inputs.vp_v):.4f} V"
    )
    print(f"รายละเอียด: {point.reason}")


def make_plot(
    inputs: Inputs,
    vgs_curve: np.ndarray,
    id_curve: np.ndarray,
    point: OperatingPoint,
) -> None:
    """Display and save the transfer curve, load line, and operating point."""
    theoretical_max_id = inputs.vdd_v / (inputs.rd_ohm + inputs.rs_ohm)
    if point.id_a is not None:
        max_id_line = max(theoretical_max_id, point.id_a) * 1.05
    else:
        max_id_line = max(theoretical_max_id, inputs.idss_a) * 1.05
    id_line_a, vgs_line_v = self_bias_line(inputs, max_id_line)

    plt.figure(figsize=(8.5, 5.8))
    plt.plot(
        vgs_curve,
        id_curve * 1e3,
        color="tab:blue",
        linewidth=2,
        label="Shockley transfer characteristic",
    )
    plt.plot(
        vgs_line_v,
        id_line_a * 1e3,
        color="tab:green",
        linestyle="--",
        linewidth=2,
        label="Self-bias load line: V_GS = -I_D R_S",
    )

    if point.id_a is not None and point.vgs_v is not None:
        color = "tab:red" if not point.is_valid else "tab:orange"
        marker = "x" if not point.is_valid else "o"
        plt.scatter(
            [point.vgs_v],
            [point.id_a * 1e3],
            color=color,
            marker=marker,
            s=110,
            zorder=5,
            label="Q-point" if point.is_valid else "Invalid operating point",
        )
        plt.annotate(
            f"Q: I_D={point.id_a * 1e3:.3f} mA, V_GS={point.vgs_v:.3f} V",
            xy=(point.vgs_v, point.id_a * 1e3),
            xytext=(12, 12),
            textcoords="offset points",
            fontsize=9,
            color=color,
        )

    plt.axhline(0.0, color="black", linewidth=0.8)
    plt.axvline(0.0, color="black", linewidth=0.8)
    plt.xlabel("V_GS (V)")
    plt.ylabel("I_D (mA)")
    plt.title(f"N-channel JFET DC analysis - {point.status}")
    plt.grid(True, linestyle=":", alpha=0.7)
    plt.legend(loc="best")
    plt.tight_layout()

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    plt.savefig(PNG_PATH, dpi=150)
    print(f"\nบันทึกกราฟ PNG ที่: {PNG_PATH}")
    plt.show()


def main() -> int:
    """Run the JFET analyzer CLI."""
    print("N-channel JFET Transfer & Self-Bias Analyzer")
    print("หน่วยนำเข้า: I_DSS (mA), V_P/V_DD (V), R_D/R_S (kΩ)")

    try:
        inputs = read_inputs()
        sweep = build_sweep(inputs.vp_v)
        vgs_curve, id_curve = transfer_curve(inputs, sweep)
        point = solve_self_bias(inputs)
        print_results(inputs, point)
        make_plot(inputs, vgs_curve, id_curve, point)
    except (KeyboardInterrupt, CleanExit):
        print("\nออกจากโปรแกรมโดยผู้ใช้")
        return 130
    return 0


if __name__ == "__main__":
    sys.exit(main())
