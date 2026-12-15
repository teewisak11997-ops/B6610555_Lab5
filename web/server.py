"""Stdlib web server for the JFET Virtual Lab.

Serves the root static frontend and exposes a small JSON API that reuses the
existing calculation logic in src/jfet_analyzer.py.
"""

from __future__ import annotations

import json
import math
import sys
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

PROJECT_ROOT = Path(__file__).resolve().parents[1]
STATIC_DIR = PROJECT_ROOT
SRC_DIR = PROJECT_ROOT / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from jfet_analyzer import Inputs, shockley_id, solve_self_bias  # noqa: E402

DEFAULT_SWEEP_POINTS = 200


def _f(value: object, name: str) -> float:
    try:
        number = float(value)  # type: ignore[arg-type]
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{name} must be a number") from exc
    if not math.isfinite(number):
        raise ValueError(f"{name} must be finite")
    return number


def _classify_region(vgs_v: float | None, vds_v: float | None, vp_v: float, valid: bool, status: str) -> str:
    if vgs_v is None or vds_v is None:
        if "CUTOFF" in status.upper():
            return "Cut-off"
        return "Unknown"
    if vgs_v <= vp_v:
        return "Cut-off"
    boundary = vgs_v - vp_v  # V_DS >= V_GS - V_P for N-channel JFET saturation
    if vds_v + 1e-9 >= boundary:
        return "Saturation"
    return "Ohmic"


def analyze(payload: dict) -> dict:
    idss_ma = _f(payload.get("idss_ma", 10), "I_DSS")
    vp_v = _f(payload.get("vp_v", -4), "V_P / V_GS(off)")
    vdd_v = _f(payload.get("vdd_v", 12), "V_DD")
    rd_kohm = _f(payload.get("rd_kohm", 1), "R_D")
    rs_kohm = _f(payload.get("rs_kohm", 1), "R_S")
    rg_kohm = _f(payload.get("rg_kohm", 1000), "R_G")

    errors: list[str] = []
    if idss_ma <= 0:
        errors.append("I_DSS must be > 0 mA")
    if vp_v >= 0:
        errors.append("V_P (V_GS(off)) must be < 0 V for an N-channel JFET")
    if vdd_v <= 0:
        errors.append("V_DD must be > 0 V")
    if rd_kohm <= 0:
        errors.append("R_D must be > 0 kΩ")
    if rs_kohm <= 0:
        errors.append("R_S must be > 0 kΩ")
    if rg_kohm < 0:
        errors.append("R_G must be ≥ 0 kΩ")

    sweep_points = int(_f(payload.get("sweep_points", DEFAULT_SWEEP_POINTS), "Sweep points"))
    if sweep_points < 20 or sweep_points > 1000:
        errors.append("Sweep points must be between 20 and 1000")

    if errors:
        return {"ok": False, "errors": errors}

    inputs = Inputs(
        idss_a=idss_ma * 1e-3,
        vp_v=vp_v,
        vdd_v=vdd_v,
        rd_ohm=rd_kohm * 1e3,
        rs_ohm=rs_kohm * 1e3,
    )

    point = solve_self_bias(inputs)

    # Transfer curve (Shockley) over V_P..0
    vgs_values = [vp_v + (0 - vp_v) * i / (sweep_points - 1) for i in range(sweep_points)]
    id_transfer_ma: list[float] = []
    for vgs in vgs_values:
        if vgs <= vp_v:
            id_transfer_ma.append(0.0)
        else:
            id_transfer_ma.append(float(shockley_id(inputs.idss_a, vp_v, vgs)) * 1000.0)

    # Self-bias load line: V_GS = -I_D * R_S => I_D = -V_GS / R_S
    load_line = []
    for vgs in vgs_values:
        id_ma = -vgs / rs_kohm  # mA when V/ kOhm? actually V/kOhm = mA
        # clamp to visible range
        load_line.append({"vgs_v": vgs, "id_ma": max(id_ma, 0.0)})

    # Output/drain characteristics (family of curves) + DC load line
    vds_max = max(vdd_v * 1.1, 1.0)
    vds_values = [vds_max * i / (sweep_points - 1) for i in range(sweep_points)]
    vgs_curve_levels = [0.0, -0.25 * abs(vp_v), -0.5 * abs(vp_v), -0.75 * abs(vp_v), vp_v]
    # unique and keep within [vp,0]
    seen = set()
    levels = []
    for level in vgs_curve_levels:
        key = round(level, 6)
        if key in seen:
            continue
        seen.add(key)
        levels.append(max(min(level, 0.0), vp_v))

    output_curves = []
    for vgs_level in levels:
        if vgs_level <= vp_v:
            idss_level_ma = 0.0
        else:
            idss_level_ma = float(shockley_id(inputs.idss_a, vp_v, vgs_level)) * 1000.0
        points = []
        for vds in vds_values:
            vds_sat_boundary = max(vgs_level - vp_v, 0.0)  # for N-channel: V_DS(sat)=V_GS-V_P
            if vgs_level <= vp_v:
                id_ma = 0.0
            elif vds < vds_sat_boundary:
                # simple ohmic-region approximation for visualization:
                # I_D = I_DSS_level * (2*(V_DS/V_DSsat) - (V_DS/V_DSsat)^2)
                if vds_sat_boundary <= 1e-12:
                    id_ma = idss_level_ma
                else:
                    ratio = max(vds / vds_sat_boundary, 0.0)
                    id_ma = idss_level_ma * (2 * ratio - ratio * ratio)
            else:
                id_ma = idss_level_ma
            points.append({"vds_v": vds, "id_ma": max(id_ma, 0.0)})
        output_curves.append({
            "vgs_v": vgs_level,
            "label": f"V_GS = {vgs_level:.2f} V",
            "points": points,
        })

    # DC load line on output characteristics: I_D = (V_DD - V_DS)/(R_D + R_S)
    r_total_kohm = rd_kohm + rs_kohm
    dc_load_line = []
    for vds in vds_values:
        id_ma = (vdd_v - vds) / r_total_kohm
        dc_load_line.append({"vds_v": vds, "id_ma": id_ma})

    # saturation boundary on output plot: V_DS = V_GS - V_P and I_D = I_DSS*(1-V_GS/VP)^2
    boundary_points = []
    for vgs in vgs_values:
        if vgs < vp_v:
            continue
        vds_boundary = max(vgs - vp_v, 0.0)
        if vds_boundary > vds_max:
            continue
        if vgs <= vp_v:
            id_ma = 0.0
        else:
            id_ma = float(shockley_id(inputs.idss_a, vp_v, vgs)) * 1000.0
        boundary_points.append({"vds_v": vds_boundary, "id_ma": id_ma, "vgs_v": vgs})

    region = _classify_region(point.vgs_v, point.vds_v, vp_v, point.is_valid, point.status)
    vds_sat_limit = None if point.vgs_v is None else (point.vgs_v - vp_v)
    saturation_pass = None
    if point.vds_v is not None and vds_sat_limit is not None:
        saturation_pass = point.vds_v + 1e-9 >= vds_sat_limit

    warnings: list[str] = []
    if not point.is_valid:
        warnings.append(point.reason)
    if point.id_a is None:
        # Still provide context warning from solver reason
        pass

    return {
        "ok": True,
        "inputs": {
            "idss_ma": idss_ma,
            "vp_v": vp_v,
            "vdd_v": vdd_v,
            "rd_kohm": rd_kohm,
            "rs_kohm": rs_kohm,
            "rg_kohm": rg_kohm,
            "r_total_kohm": r_total_kohm,
        },
        "qpoint": {
            "id_ma": None if point.id_a is None else point.id_a * 1000.0,
            "vgs_v": point.vgs_v,
            "vds_v": point.vds_v,
            "is_valid": point.is_valid,
            "status": point.status,
            "reason": point.reason,
            "region": region,
            "vds_saturation_limit_v": vds_sat_limit,
            "saturation_pass": saturation_pass,
        },
        "validation": {
            "checks": [
                {
                    "name": "N-channel JFET input",
                    "condition": "V_P < 0 and I_DSS > 0",
                    "pass": vp_v < 0 and idss_ma > 0,
                    "detail": f"V_P = {vp_v:.4g} V, I_DSS = {idss_ma:.4g} mA",
                },
                {
                    "name": "Bias resistors",
                    "condition": "R_D > 0 and R_S > 0",
                    "pass": rd_kohm > 0 and rs_kohm > 0,
                    "detail": f"R_D = {rd_kohm:.4g} kΩ, R_S = {rs_kohm:.4g} kΩ, R_D+R_S = {r_total_kohm:.4g} kΩ",
                },
                {
                    "name": "Physical Q-point root",
                    "condition": "V_P ≤ V_GS ≤ 0",
                    "pass": point.vgs_v is not None and (vp_v - 1e-9 <= point.vgs_v <= 1e-9),
                    "detail": "No physical root found" if point.vgs_v is None else f"V_GSQ = {point.vgs_v:.6g} V within [{vp_v:.4g}, 0] V",
                },
                {
                    "name": "Saturation region",
                    "condition": "V_DS ≥ V_GS - V_P",
                    "pass": bool(saturation_pass),
                    "detail": (
                        "Cannot evaluate (no Q-point)"
                        if point.vds_v is None or vds_sat_limit is None
                        else f"V_DS = {point.vds_v:.6g} V {'≥' if saturation_pass else '<'} V_GS - V_P = {vds_sat_limit:.6g} V"
                    ),
                },
                {
                    "name": "Gate current assumption",
                    "condition": "I_G ≈ 0 (R_G does not enter DC self-bias math)",
                    "pass": True,
                    "detail": f"R_G = {rg_kohm:.4g} kΩ (context only for this DC model)",
                },
            ]
        },
        "transfer_curve": {
            "vgs_v": vgs_values,
            "id_ma": id_transfer_ma,
            "load_line": load_line,
        },
        "output_curves": {
            "vds_v": vds_values,
            "curves": output_curves,
            "dc_load_line": dc_load_line,
            "saturation_boundary": boundary_points,
            "vds_max_v": vds_max,
        },
        "meta": {
            "equations": {
                "shockley": "I_D = I_DSS * (1 - V_GS/V_P)^2 for V_P ≤ V_GS ≤ 0; I_D = 0 for cutoff",
                "self_bias": "V_G = 0 (I_G ≈ 0), V_S = I_D*R_S, therefore V_GS = -I_D*R_S",
                "vds": "V_DS = V_DD - I_D*(R_D + R_S)",
                "saturation": "Saturation (pinch-off) when V_DS ≥ V_GS - V_P",
            },
            "python_source": "src/jfet_analyzer.py (solve_self_bias, shockley_id)",
        },
    }


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC_DIR), **kwargs)

    def log_message(self, format: str, *args) -> None:  # noqa: A003
        sys.stdout.write("%s - %s\n" % (self.address_string(), format % args))

    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        if parsed.path != "/api/analyze":
            self._send_json(HTTPStatus.NOT_FOUND, {"ok": False, "errors": ["Not found"]})
            return
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            payload = json.loads(raw.decode("utf-8"))
            if not isinstance(payload, dict):
                raise ValueError("JSON body must be an object")
        except Exception as exc:
            self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "errors": [f"Invalid JSON: {exc}"]})
            return

        try:
            result = analyze(payload)
        except ValueError as exc:
            self._send_json(HTTPStatus.BAD_REQUEST, {"ok": False, "errors": [str(exc)]})
            return
        except Exception as exc:  # pragma: no cover - defensive
            self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"ok": False, "errors": [f"Internal error: {exc}"]})
            return

        status = HTTPStatus.OK if result.get("ok") else HTTPStatus.BAD_REQUEST
        self._send_json(status, result)

    def do_GET(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        if parsed.path == "/api/health":
            self._send_json(HTTPStatus.OK, {"ok": True, "service": "jfet-virtual-lab"})
            return
        if parsed.path == "/":
            self.path = "/index.html"
        return super().do_GET()


def main() -> int:
    port = 8000
    if len(sys.argv) > 1:
        port = int(sys.argv[1])
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"JFET Virtual Lab running at http://127.0.0.1:{port}")
    print("Serving root static files and reusing calculations from src/jfet_analyzer.py")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
