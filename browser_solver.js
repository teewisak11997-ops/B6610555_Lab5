/**
 * Browser-side port of web/server.py:analyze for GitHub Pages.
 *
 * The local Python server remains the preferred solver at localhost origins;
 * this file lets the exact same UI work as a static site with no backend.
 */
(function (root) {
  'use strict';

  const ZERO_TOL = 1e-12;
  const DEFAULT_SWEEP_POINTS = 200;

  function number(value, name) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) {
      throw new Error(`${name} must be a finite number`);
    }
    return parsed;
  }

  function g6(value) {
    if (!Number.isFinite(value)) return String(value);
    const text = Number(value).toPrecision(6);
    if (text.includes('e')) return text.replace(/\.?0+e/, 'e');
    return text.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  }

  function shockleyIdMa(idssMa, vpV, vgsV) {
    const factor = 1 - vgsV / vpV;
    return idssMa * factor * factor;
  }

  function classifyRegion(vgsV, vdsV, vpV) {
    if (vgsV <= vpV) return 'Cut-off';
    const boundary = vgsV - vpV;
    if (vdsV + 1e-9 >= boundary) return 'Saturation';
    return 'Triode';
  }

  function solveSelfBias(idssMa, vpV, vddV, rdKohm, rsKohm) {
    const idssA = idssMa * 1e-3;
    const rdOhm = rdKohm * 1e3;
    const rsOhm = rsKohm * 1e3;
    const vpAbs = Math.abs(vpV);

    const aCoeff = idssA;
    const bCoeff = -(2 * idssA + vpAbs / rsOhm);
    const cCoeff = idssA;
    let discriminant = bCoeff * bCoeff - 4 * aCoeff * cCoeff;

    if (discriminant < -ZERO_TOL) {
      return {
        id_a: null,
        vgs_v: null,
        vds_v: null,
        is_valid: false,
        status: 'NO VALID ROOT',
        reason: 'ไม่มีรากจริงจากสมการ self-bias (discriminant < 0)',
      };
    }
    discriminant = Math.max(discriminant, 0);

    const sqrtDisc = Math.sqrt(discriminant);
    const candidates = [];
    for (const numerator of [-bCoeff + sqrtDisc, -bCoeff - sqrtDisc]) {
      if (Math.abs(aCoeff) <= ZERO_TOL) continue;
      const rootX = numerator / (2 * aCoeff);
      const rootId = (rootX * vpAbs) / rsOhm;
      if (rootId > 0 && Number.isFinite(rootId)) candidates.push(rootId);
    }

    const physical = [];
    for (const rootId of candidates) {
      const rootVgs = -rootId * rsOhm;
      if (vpV - ZERO_TOL <= rootVgs && rootVgs <= ZERO_TOL) {
        physical.push({ id_a: rootId, vgs_v: rootVgs });
      }
    }

    if (!physical.length) {
      return {
        id_a: null,
        vgs_v: null,
        vds_v: null,
        is_valid: false,
        status: 'NO PHYSICAL ROOT/CUTOFF',
        reason: 'ไม่มีรากทางฟิสิกส์ในช่วง V_P <= V_GS <= 0 หรืออยู่ในย่าน cutoff',
      };
    }

    // Prefer the ordinary Shockley-region root: larger V_GS (closer to 0 V).
    const chosen = physical.reduce((best, item) => (item.vgs_v > best.vgs_v ? item : best));
    const idA = chosen.id_a;
    const vgsV = chosen.vgs_v;
    const vdsV = vddV - idA * (rdOhm + rsOhm);
    const limit = vgsV - vpV;

    if (vdsV + ZERO_TOL < limit) {
      return {
        id_a: idA,
        vgs_v: vgsV,
        vds_v: vdsV,
        is_valid: false,
        status: 'SATURATION FAIL',
        reason: `Saturation/pinch-off ไม่ผ่าน: V_DS (${g6(vdsV)} V) < V_GS - V_P (${g6(limit)} V)`,
      };
    }

    return {
      id_a: idA,
      vgs_v: vgsV,
      vds_v: vdsV,
      is_valid: true,
      status: 'VALID SATURATION Q-POINT',
      reason: 'ผ่านเงื่อนไข V_DS >= V_GS - V_P',
    };
  }

  function analyze(payload) {
    let idssMa;
    let vpV;
    let vddV;
    let rdKohm;
    let rsKohm;
    let rgKohm;
    let sweepPoints;

    try {
      idssMa = number(payload.idss_ma, 'I_DSS');
      vpV = number(payload.vp_v, 'V_P / V_GS(off)');
      vddV = number(payload.vdd_v, 'V_DD');
      rdKohm = number(payload.rd_kohm, 'R_D');
      rsKohm = number(payload.rs_kohm, 'R_S');
      rgKohm = number(payload.rg_kohm, 'R_G');
      sweepPoints = Math.trunc(number(payload.sweep_points, 'Sweep points'));
    } catch (error) {
      return { ok: false, errors: [error.message] };
    }

    const errors = [];
    if (idssMa <= 0) errors.push('I_DSS must be > 0 mA');
    if (vpV >= 0) errors.push('V_P (V_GS(off)) must be < 0 V for an N-channel JFET');
    if (vddV <= 0) errors.push('V_DD must be > 0 V');
    if (rdKohm <= 0) errors.push('R_D must be > 0 kΩ');
    if (rsKohm <= 0) errors.push('R_S must be > 0 kΩ');
    if (rgKohm < 0) errors.push('R_G must be ≥ 0 kΩ');
    if (sweepPoints < 20 || sweepPoints > 1000) {
      errors.push('Sweep points must be between 20 and 1000');
    }
    if (errors.length) return { ok: false, errors };

    const rTotalKohm = rdKohm + rsKohm;
    const point = solveSelfBias(idssMa, vpV, vddV, rdKohm, rsKohm);
    const region = classifyRegion(point.vgs_v, point.vds_v, vpV);
    const limit = point.vgs_v === null ? null : point.vgs_v - vpV;
    const saturationPass = point.vds_v === null || limit === null
      ? null
      : point.vds_v + 1e-9 >= limit;

    const vgsValues = [];
    for (let i = 0; i < sweepPoints; i += 1) {
      vgsValues.push(vpV + (0 - vpV) * i / (sweepPoints - 1));
    }

    const transferId = vgsValues.map((vgs) => (vgs <= vpV ? 0 : shockleyIdMa(idssMa, vpV, vgs)));
    const loadLine = vgsValues.map((vgs) => ({
      vgs_v: vgs,
      id_ma: Math.max(-vgs / rsKohm, 0),
    }));

    const vdsMax = Math.max(vddV * 1.1, 1);
    const vdsValues = [];
    for (let i = 0; i < sweepPoints; i += 1) {
      vdsValues.push((vdsMax * i) / (sweepPoints - 1));
    }

    const rawLevels = [0, -0.25 * Math.abs(vpV), -0.5 * Math.abs(vpV), -0.75 * Math.abs(vpV), vpV];
    const seen = new Set();
    const levels = [];
    for (const raw of rawLevels) {
      const key = Math.round(raw * 1e6);
      if (seen.has(key)) continue;
      seen.add(key);
      levels.push(Math.max(Math.min(raw, 0), vpV));
    }

    const curves = levels.map((vgsLevel) => {
      const levelIdMa = vgsLevel <= vpV ? 0 : shockleyIdMa(idssMa, vpV, vgsLevel);
      const satBoundary = Math.max(vgsLevel - vpV, 0);
      const points = vdsValues.map((vds) => {
        if (vgsLevel <= vpV) return { vds_v: vds, id_ma: 0 };
        if (vds < satBoundary) {
          if (satBoundary <= 1e-12) return { vds_v: vds, id_ma: levelIdMa };
          const ratio = Math.max(vds / satBoundary, 0);
          return { vds_v: vds, id_ma: levelIdMa * (2 * ratio - ratio * ratio) };
        }
        return { vds_v: vds, id_ma: levelIdMa };
      });
      return {
        vgs_v: vgsLevel,
        label: `V_GS = ${vgsLevel.toFixed(2)} V`,
        points,
      };
    });

    const dcLoadLine = vdsValues.map((vds) => ({
      vds_v: vds,
      id_ma: (vddV - vds) / rTotalKohm,
    }));

    const saturationBoundary = [];
    for (const vgs of vgsValues) {
      if (vgs < vpV) continue;
      const vdsBoundary = Math.max(vgs - vpV, 0);
      if (vdsBoundary > vdsMax) continue;
      const idMa = vgs <= vpV ? 0 : shockleyIdMa(idssMa, vpV, vgs);
      saturationBoundary.push({ vds_v: vdsBoundary, id_ma: idMa, vgs_v: vgs });
    }

    return {
      ok: true,
      inputs: {
        idss_ma: idssMa,
        vp_v: vpV,
        vdd_v: vddV,
        rd_kohm: rdKohm,
        rs_kohm: rsKohm,
        rg_kohm: rgKohm,
        r_total_kohm: rTotalKohm,
      },
      qpoint: {
        id_ma: point.id_a === null ? null : point.id_a * 1000,
        vgs_v: point.vgs_v,
        vds_v: point.vds_v,
        is_valid: point.is_valid,
        status: point.status,
        reason: point.reason,
        region,
        vds_saturation_limit_v: limit,
        saturation_pass: saturationPass,
      },
      validation: {
        checks: [
          {
            name: 'N-channel JFET input',
            condition: 'V_P < 0 and I_DSS > 0',
            pass: vpV < 0 && idssMa > 0,
            detail: `V_P = ${g6(vpV)} V, I_DSS = ${g6(idssMa)} mA`,
          },
          {
            name: 'Bias resistors',
            condition: 'R_D > 0 and R_S > 0',
            pass: rdKohm > 0 && rsKohm > 0,
            detail: `R_D = ${g6(rdKohm)} kΩ, R_S = ${g6(rsKohm)} kΩ, R_D+R_S = ${g6(rTotalKohm)} kΩ`,
          },
          {
            name: 'Physical Q-point root',
            condition: 'V_P ≤ V_GS ≤ 0',
            pass: point.vgs_v !== null && vpV - 1e-9 <= point.vgs_v && point.vgs_v <= 1e-9,
            detail: point.vgs_v === null
              ? 'No physical root found'
              : `V_GSQ = ${g6(point.vgs_v)} V within [${g6(vpV)}, 0] V`,
          },
          {
            name: 'Saturation region',
            condition: 'V_DS ≥ V_GS - V_P',
            pass: Boolean(saturationPass),
            detail: point.vds_v === null || limit === null
              ? 'Cannot evaluate (no Q-point)'
              : `V_DS = ${g6(point.vds_v)} V ${saturationPass ? '≥' : '<'} V_GS - V_P = ${g6(limit)} V`,
          },
          {
            name: 'Gate current assumption',
            condition: 'I_G ≈ 0 (R_G does not enter DC self-bias math)',
            pass: true,
            detail: `R_G = ${g6(rgKohm)} kΩ (context only for this DC model)`,
          },
        ],
      },
      transfer_curve: {
        vgs_v: vgsValues,
        id_ma: transferId,
        load_line: loadLine,
      },
      output_curves: {
        vds_v: vdsValues,
        curves,
        dc_load_line: dcLoadLine,
        saturation_boundary: saturationBoundary,
        vds_max_v: vdsMax,
      },
      meta: {
        equations: {
          shockley: 'I_D = I_DSS * (1 - V_GS/V_P)^2 for V_P ≤ V_GS ≤ 0; I_D = 0 for cutoff',
          self_bias: 'V_G = 0 (I_G ≈ 0), V_S = I_D*R_S, therefore V_GS = -I_D*R_S',
          vds: 'V_DS = V_DD - I_D*(R_D + R_S)',
          saturation: 'Saturation (pinch-off) when V_DS ≥ V_GS - V_P',
        },
        python_source: 'browser_solver.js (JavaScript parity port of web/server.py)',
      },
    };
  }

  function normalizeRegion(region) {
    if (region === 'Ohmic' || region === 'Triode') return 'Triode';
    if (region === 'Cut-off' || region === 'Cutoff') return 'Cut-off';
    return region || '—';
  }

  function csvCell(value) {
    return `"${String(value ?? '').replace(/"/g, '""')}"`;
  }

  function csvRow(label, value, unit) {
    return [label, value, unit].map(csvCell).join(',') + '\r\n';
  }

  function numberCell(value, digits) {
    return value === null || value === undefined || !Number.isFinite(Number(value))
      ? '—'
      : Number(value).toFixed(digits);
  }

  function buildCsv(payload, data, timestamp) {
    const q = data.qpoint || {};
    const rows = [
      csvRow('Lab', 'ENG29 2121 Lab 05 - JFET Circuit Virtual Lab', ''),
      csvRow('Timestamp', timestamp || new Date().toISOString(), ''),
      csvRow('Mode', 'Self-Bias DC (N-channel JFET)', ''),
      csvRow('V_DD', String(payload.vdd_v), 'V'),
      csvRow('R_D', String(payload.rd_kohm), 'kΩ'),
      csvRow('R_S', String(payload.rs_kohm), 'kΩ'),
      csvRow('I_DSS', String(payload.idss_ma), 'mA'),
      csvRow('V_P', String(payload.vp_v), 'V'),
      csvRow('I_DQ', numberCell(q.id_ma, 4), 'mA'),
      csvRow('V_GSQ', numberCell(q.vgs_v, 4), 'V'),
      csvRow('V_DSQ', numberCell(q.vds_v, 4), 'V'),
      csvRow('Region', normalizeRegion(q.region), ''),
      csvRow('Saturation check', q.saturation_pass ? 'PASS' : 'FAIL', ''),
      csvRow('V_DS limit', numberCell(q.vds_saturation_limit_v, 4), 'V'),
      csvRow('Status', q.status || '', ''),
    ];
    return rows.join('');
  }

  root.JFETBrowserSolver = { analyze, buildCsv, normalizeRegion };
})(typeof globalThis !== 'undefined' ? globalThis : this);
