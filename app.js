
/**
 * JFET Virtual Lab (Lab 05) frontend - light UI.
 * Uses existing Python API (/api/analyze) which reuses src/jfet_analyzer.py.
 */
(() => {
  'use strict';

  const DEFAULTS = { vdd: 12, rd: 1, rs: 1, idss: 10, vp: -4 };
  const PRESETS = {
    saturation: { ...DEFAULTS },
    triode: { vdd: 5, rd: 1, rs: 1, idss: 10, vp: -4 },
  };

  const els = {
    vdd: document.getElementById('vdd'),
    rd: document.getElementById('rd'),
    rs: document.getElementById('rs'),
    idss: document.getElementById('idss'),
    vp: document.getElementById('vp'),
    vddSlider: document.getElementById('vdd_slider'),
    rdSlider: document.getElementById('rd_slider'),
    rsSlider: document.getElementById('rs_slider'),
    idssSlider: document.getElementById('idss_slider'),
    vpSlider: document.getElementById('vp_slider'),
    btnRun: document.getElementById('btnRun'),
    btnValidate: document.getElementById('btnValidate'),
    btnReset: document.getElementById('btnReset'),
    btnExport: document.getElementById('btnExport'),
    btnExportCsv: document.getElementById('btnExportCsv'),
    btnPresetSaturation: document.getElementById('btnPresetSaturation'),
    btnPresetTriode: document.getElementById('btnPresetTriode'),
    regionPill: document.getElementById('regionPill'),
    kpiIdq: document.getElementById('kpiIdq'),
    kpiVgsq: document.getElementById('kpiVgsq'),
    kpiVdsq: document.getElementById('kpiVdsq'),
    kpiRegion: document.getElementById('kpiRegion'),
    kpiRegionNote: document.getElementById('kpiRegionNote'),
    // SVG
    svgVdd: document.getElementById('svgVdd'),
    svgRd: document.getElementById('svgRd'),
    svgRs: document.getElementById('svgRs'),
    svgId: document.getElementById('svgId'),
    svgVgs: document.getElementById('svgVgs'),
    svgVds: document.getElementById('svgVds'),
    svgVd: document.getElementById('svgVd'),
    svgVs: document.getElementById('svgVs'),
    svgQ_id: document.getElementById('svgQ_id'),
    svgQ_vgs: document.getElementById('svgQ_vgs'),
    svgQ_vds: document.getElementById('svgQ_vds'),
    svgQ_region: document.getElementById('svgQ_region'),
    // validation
    validationBadge: document.getElementById('validationBadge'),
    saturationCard: document.getElementById('saturationCard'),
    satValues: document.getElementById('satValues'),
    satResult: document.getElementById('satResult'),
    checkList: document.getElementById('checkList'),
    messageArea: document.getElementById('messageArea'),
    transferChart: document.getElementById('transferChart'),
    outputChart: document.getElementById('outputChart'),
  };

  let lastResult = null;
  let lastPayload = null;
  let runTimer = null;

  function fmtFixed(value, digits = 4) {
    if (value === null || value === undefined || Number.isNaN(value)) return '—';
    return Number(value).toFixed(digits);
  }
  function fmt(value, digits = 4) {
    if (value === null || value === undefined || Number.isNaN(value)) return '—';
    const abs = Math.abs(value);
    if (abs !== 0 && (abs >= 10000 || abs < 0.001)) return Number(value).toExponential(3);
    return Number(value).toFixed(digits).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '.0');
  }

  function normalizeRegion(region) {
    if (window.JFETBrowserSolver?.normalizeRegion) {
      return window.JFETBrowserSolver.normalizeRegion(region);
    }
    if (region === 'Ohmic' || region === 'Triode') return 'Triode';
    if (region === 'Cutoff') return 'Cut-off';
    return region || '—';
  }

  function getPayload() {
    return {
      vdd_v: Number(els.vdd.value),
      rd_kohm: Number(els.rd.value),
      rs_kohm: Number(els.rs.value),
      rg_kohm: 1000,
      idss_ma: Number(els.idss.value),
      vp_v: Number(els.vp.value),
      sweep_points: 220,
    };
  }

  function syncSliderPair(numberEl, sliderEl) {
    if (!numberEl || !sliderEl) return;
    const min = parseFloat(sliderEl.min);
    const max = parseFloat(sliderEl.max);
    let v = parseFloat(numberEl.value);
    if (Number.isNaN(v)) v = parseFloat(sliderEl.value);
    if (!Number.isNaN(min)) v = Math.max(min, v);
    if (!Number.isNaN(max)) v = Math.min(max, v);
    numberEl.value = String(v);
    sliderEl.value = String(v);
    const pct = (max > min) ? ((v - min) / (max - min)) * 100 : 0;
    sliderEl.style.setProperty('--fill', pct + '%');
  }
  function syncAllSliders() {
    syncSliderPair(els.vdd, els.vddSlider);
    syncSliderPair(els.rd, els.rdSlider);
    syncSliderPair(els.rs, els.rsSlider);
    syncSliderPair(els.idss, els.idssSlider);
    syncSliderPair(els.vp, els.vpSlider);
  }
  function bindSliderPair(numberEl, sliderEl) {
    if (!numberEl || !sliderEl) return;
    numberEl.addEventListener('input', () => { sliderEl.value = numberEl.value; scheduleAutoRun(); });
    numberEl.addEventListener('change', () => { syncSliderPair(numberEl, sliderEl); scheduleAutoRun(); });
    sliderEl.addEventListener('input', () => { numberEl.value = sliderEl.value; syncSliderPair(numberEl, sliderEl); scheduleAutoRun(); });
  }

  function setMessages(items) {
    els.messageArea.innerHTML = '';
    items.forEach((item) => {
      const div = document.createElement('div');
      div.className = `msg ${item.type || ''}`.trim();
      div.textContent = item.text;
      els.messageArea.appendChild(div);
    });
  }

  function setBadge(el, text, kind) {
    el.textContent = text;
    el.className = 'status-badge' + (kind ? ` ${kind}` : '');
  }
  function setPill(el, text, kind) {
    el.textContent = text;
    el.className = 'pill' + (kind ? ` ${kind}` : '');
  }

  function updateSchematic(payload, result) {
    const q = result?.qpoint || {};
    const idMa = q.id_ma;
    const vgs = q.vgs_v;
    const vds = q.vds_v;
    els.svgVdd.textContent = `${fmt(payload.vdd_v, 3)} V`;
    els.svgRd.textContent = `${fmt(payload.rd_kohm, 3)} kΩ`;
    els.svgRs.textContent = `${fmt(payload.rs_kohm, 3)} kΩ`;
    els.svgId.textContent = `I_D = ${idMa == null ? '—' : fmtFixed(idMa, 4) + ' mA'}`;
    els.svgVgs.textContent = vgs == null ? '—' : `${fmtFixed(vgs, 4)} V`;
    els.svgVds.textContent = vds == null ? '—' : `${fmtFixed(vds, 4)} V`;
    if (idMa != null) {
      const idA = idMa / 1000;
      const vs = idA * payload.rs_kohm * 1000;
      const vd = payload.vdd_v - idA * payload.rd_kohm * 1000;
      els.svgVs.textContent = `${fmtFixed(vs, 4)} V`;
      els.svgVd.textContent = `${fmtFixed(vd, 4)} V`;
    } else {
      els.svgVs.textContent = '—';
      els.svgVd.textContent = '—';
    }
    els.svgQ_id.textContent = idMa == null ? '—' : fmtFixed(idMa, 4) + ' mA';
    els.svgQ_vgs.textContent = vgs == null ? '—' : fmtFixed(vgs, 4) + ' V';
    els.svgQ_vds.textContent = vds == null ? '—' : fmtFixed(vds, 4) + ' V';
    const regionLabel = normalizeRegion(q.region);
    els.svgQ_region.textContent = regionLabel;
    const regionKind = regionLabel === 'Saturation' && q.is_valid ? 'good' : (regionLabel === 'Triode' ? 'warn' : (regionLabel === 'Cut-off' ? 'warn' : ''));
    els.svgQ_region.setAttribute('fill', regionKind === 'good' ? '#166534' : regionKind === 'warn' ? '#92400e' : '#0f766e');
    setPill(els.regionPill, `Region: ${regionLabel}`, regionKind);
  }

  function renderValidation(result) {
    const q = result.qpoint;
    const checks = result.validation?.checks || [];
    els.checkList.innerHTML = '';
    checks.forEach((c) => {
      const row = document.createElement('div');
      row.className = 'check-item';
      const badgeClass = c.pass ? 'badge-pass' : 'badge-fail';
      const badgeText = c.pass ? 'PASS' : 'FAIL';
      row.innerHTML = `
        <div class="check-name"><strong>${escapeHtml(c.name)}</strong>${escapeHtml(c.condition)}<br><span style="color:#64748b">${escapeHtml(c.detail)}</span></div>
        <span class="badge ${badgeClass}">${badgeText}</span>`;
      els.checkList.appendChild(row);
    });

    const allPass = checks.length > 0 && checks.every(c => c.pass);
    const hasFail = checks.some(c => !c.pass);
    setBadge(els.validationBadge, allPass ? 'PASS' : (hasFail ? 'FAIL / WARNING' : 'PENDING'), allPass ? 'pass' : (hasFail ? 'warn' : ''));

    const vgs = q.vgs_v, vds = q.vds_v, limit = q.vds_saturation_limit_v, pass = q.saturation_pass;
    if (vds == null || limit == null || vgs == null) {
      els.saturationCard.className = 'validation-main warn';
      els.satValues.textContent = `V_GSQ = ${vgs == null ? '—' : fmtFixed(vgs,4) + ' V'}\nV_P   = ${fmtFixed(result.inputs.vp_v,4)} V\nV_DSQ = ${vds == null ? '—' : fmtFixed(vds,4) + ' V'}\nLimit (V_GS - V_P) = ${limit == null ? '—' : fmtFixed(limit,4) + ' V'}`;
      els.satResult.textContent = 'Cannot evaluate saturation (no valid operating point).';
    } else {
      const passBool = !!pass;
      els.saturationCard.className = 'validation-main ' + (passBool ? 'pass' : 'fail');
      els.satValues.textContent =
        `V_GSQ = ${fmtFixed(vgs,4)} V\n` +
        `V_P   = ${fmtFixed(result.inputs.vp_v,4)} V\n` +
        `V_DSQ = ${fmtFixed(vds,4)} V\n` +
        `Limit (V_GS - V_P) = ${fmtFixed(limit,4)} V`;
      els.satResult.textContent = passBool
        ? `PASS: V_DS (${fmtFixed(vds,4)} V) ≥ ${fmtFixed(limit,4)} V. The Q-point is in saturation.`
        : `FAIL: V_DS (${fmtFixed(vds,4)} V) < ${fmtFixed(limit,4)} V. Not a valid saturation Q-point (ohmic/invalid).`;
    }
  }

  function renderResults(payload, result) {
    const q = result.qpoint;
    const good = q.is_valid;
    els.kpiIdq.textContent = q.id_ma == null ? '—' : fmtFixed(q.id_ma, 4);
    els.kpiVgsq.textContent = q.vgs_v == null ? '—' : fmtFixed(q.vgs_v, 4);
    els.kpiVdsq.textContent = q.vds_v == null ? '—' : fmtFixed(q.vds_v, 4);
    const regionLabel = normalizeRegion(q.region);
    els.kpiRegion.textContent = regionLabel;
    els.kpiRegionNote.textContent = good ? 'Valid DC operating point' : (q.reason || 'Check validation warnings');
    els.kpiRegion.style.color = good ? '#166534' : (regionLabel === 'Triode' ? '#b45309' : '#b91c1c');

    const msgs = [];
    msgs.push({ type: good ? 'good' : 'warn', text: `${q.status}: ${q.reason}` });
    if (q.vds_v != null && q.vds_saturation_limit_v != null) {
      msgs.push({
        type: q.saturation_pass ? 'good' : 'warn',
        text: `Saturation check: V_DS = ${fmtFixed(q.vds_v,4)} V ${q.saturation_pass ? '≥' : '<'} V_GS - V_P = ${fmtFixed(q.vds_saturation_limit_v,4)} V (${q.saturation_pass ? 'PASS' : 'FAIL'}).`
      });
    }
    msgs.push({ type: '', text: 'Model: I_D = I_DSS(1 - V_GS/V_P)^2 (V_P ≤ V_GS ≤ 0), V_GS = -I_D*R_S, V_DS = V_DD - I_D*(R_D+R_S). R_G ignored (I_G ≈ 0).' });
    setMessages(msgs);

    updateSchematic(payload, result);
    renderValidation(result);
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function downloadJson(filename, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }

  function downloadText(filename, text, type) {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }

  function applyPreset(name) {
    const preset = PRESETS[name];
    if (!preset) return;
    els.vdd.value = preset.vdd;
    els.rd.value = preset.rd;
    els.rs.value = preset.rs;
    els.idss.value = preset.idss;
    els.vp.value = preset.vp;
    syncAllSliders();
    runSimulation();
  }

  function exportCsv(retry = true) {
    if (!lastResult || !lastPayload) {
      if (!retry) {
        setMessages([{ type: 'bad', text: 'Run the simulation before exporting CSV.' }]);
        return;
      }
      runSimulation().then(() => exportCsv(false));
      return;
    }
    const csv = window.JFETBrowserSolver?.buildCsv
      ? window.JFETBrowserSolver.buildCsv(lastPayload, lastResult, new Date().toISOString())
      : '';
    if (!csv) {
      setMessages([{ type: 'bad', text: 'CSV helper is not available.' }]);
      return;
    }
    downloadText('jfet-lab05-qpoint.csv', '\ufeff' + csv, 'text/csv;charset=utf-8');
  }

  function canUseApi() {
    return ['localhost', '127.0.0.1', '0.0.0.0'].includes(window.location.hostname);
  }

  async function computeResult(payload) {
    if (canUseApi() && typeof fetch === 'function') {
      try {
        const res = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return { errors: data.errors || ['Unknown error'], source: 'api' };
        }
        return { data, source: 'api' };
      } catch (err) {
        // A stopped local server should not break the lab: fall through to JS.
        if (!window.JFETBrowserSolver) {
          return { errors: [String(err), 'Browser solver is not loaded.'], source: 'unavailable' };
        }
      }
    }

    if (!window.JFETBrowserSolver) {
      return { errors: ['Browser solver is not loaded. Make sure browser_solver.js is available.'], source: 'unavailable' };
    }
    try {
      return { data: window.JFETBrowserSolver.analyze(payload), source: 'browser' };
    } catch (err) {
      return { errors: [String(err)], source: 'browser' };
    }
  }

  function appendSolverNote(source) {
    const note = document.createElement('div');
    note.className = 'msg';
    note.textContent = source === 'browser'
      ? 'Solver: built-in browser engine (static/GitHub Pages mode).'
      : 'Solver: local Python API (/api/analyze).';
    els.messageArea.appendChild(note);
  }

  async function runSimulation({ scrollToValidation = false } = {}) {
    const payload = getPayload();
    lastPayload = payload;
    syncAllSliders();
    setMessages([{ type: '', text: 'Running simulation...' }]);

    const outcome = await computeResult(payload);
    if (outcome.errors) {
      setMessages(outcome.errors.map(e => ({ type: 'bad', text: e })));
      setBadge(els.validationBadge, 'INPUT ERROR', 'warn');
      return;
    }

    const data = outcome.data;
    const sourceMeta = outcome.source === 'browser'
      ? { browser_solver: 'browser_solver.js (static/GitHub Pages mode)' }
      : { python_solver: 'src/jfet_analyzer.py', web_api: 'web/server.py (/api/analyze)' };
    lastResult = {
      ...data,
      export: {
        lab: 'ENG29 2121 Lab 05 - JFET Circuit Virtual Lab',
        timestamp: new Date().toISOString(),
        mode: 'Self-Bias DC (N-channel JFET)',
        inputs: payload,
        result: { qpoint: data.qpoint, validation: data.validation, equations: data.meta?.equations || {} },
        source: sourceMeta,
      },
      solverSource: outcome.source,
    };
    renderResults(payload, data);
    appendSolverNote(outcome.source);
    drawCharts(payload, data);
    if (scrollToValidation) {
      document.getElementById('saturationCard')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function scheduleAutoRun() {
    clearTimeout(runTimer);
    runTimer = setTimeout(() => runSimulation(), 250);
  }

  // ---------- Charts ----------
  function setupCanvas(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(300, Math.floor(rect.width * dpr));
    const height = Math.max(260, Math.floor(rect.height * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width; canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, width: rect.width, height: rect.height };
  }

  function drawAxes(ctx, box, xMin, xMax, yMin, yMax, xLabel, yLabel, xTicks = 6, yTicks = 6) {
    const { x, y, w, h } = box;
    ctx.save();
    ctx.font = '12px IBM Plex Sans, sans-serif';
    for (let i = 0; i <= xTicks; i++) {
      const t = i / xTicks;
      const xv = xMin + t * (xMax - xMin);
      const px = x + t * w;
      ctx.strokeStyle = '#e8eef6'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px, y + h); ctx.stroke();
      ctx.strokeStyle = '#94a3b8';
      ctx.beginPath(); ctx.moveTo(px, y + h); ctx.lineTo(px, y + h + 5); ctx.stroke();
      ctx.fillStyle = '#64748b'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(formatTick(xv), px, y + h + 8);
    }
    for (let i = 0; i <= yTicks; i++) {
      const t = i / yTicks;
      const yv = yMax - t * (yMax - yMin);
      const py = y + t * h;
      ctx.strokeStyle = '#e8eef6'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, py); ctx.lineTo(x + w, py); ctx.stroke();
      ctx.strokeStyle = '#94a3b8';
      ctx.beginPath(); ctx.moveTo(x - 5, py); ctx.lineTo(x, py); ctx.stroke();
      ctx.fillStyle = '#64748b'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(formatTick(yv), x - 8, py);
    }
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + h); ctx.lineTo(x + w, y + h); ctx.stroke();
    ctx.fillStyle = '#334155'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText(xLabel, x + w / 2, y + h + 40);
    ctx.save();
    ctx.translate(x - 44, y + h / 2); ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(yLabel, 0, 0); ctx.restore();
    ctx.restore();
    const mapX = (v) => x + ((v - xMin) / (xMax - xMin || 1)) * w;
    const mapY = (v) => y + h - ((v - yMin) / (yMax - yMin || 1)) * h;
    return { mapX, mapY };
  }
  function formatTick(v) {
    const a = Math.abs(v);
    if (a >= 100) return v.toFixed(0);
    if (a >= 10) return v.toFixed(1).replace(/\.0$/, '');
    if (a >= 1) return v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
    if (a === 0) return '0';
    return v.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  }
  function drawLine(ctx, points, mapX, mapY, color, width = 2, dash = []) {
    if (!points.length) return;
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash);
    ctx.beginPath();
    points.forEach((p, i) => { const x = mapX(p.x), y = mapY(p.y); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.stroke(); ctx.restore();
  }
  function drawPoint(ctx, x, y, color, radius = 4.5, label) {
    ctx.save();
    ctx.fillStyle = color; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    if (label) {
      ctx.fillStyle = '#1e293b'; ctx.font = '12px IBM Plex Mono, monospace';
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillText(label, x + 8, y - 6);
    }
    ctx.restore();
  }

  function drawTransferChart(canvas, result, payload) {
    const { ctx, width, height } = setupCanvas(canvas);
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#fcfdff'; ctx.fillRect(0, 0, width, height);

    const box = { x: 62, y: 24, w: width - 86, h: height - 78 };
    const curve = result.transfer_curve || {};
    const vgs = curve.vgs_v || [];
    const idm = curve.id_ma || [];
    const load = (curve.load_line || []).map(p => ({ x: p.vgs_v, y: p.id_ma }));
    const shockley = vgs.map((x, i) => ({ x, y: idm[i] }));
    const q = result.qpoint || {};

    const yMaxCandidates = [payload.idss_ma, 1];
    shockley.forEach(p => yMaxCandidates.push(p.y));
    load.forEach(p => { if (p.x >= payload.vp_v - 0.5 && p.x <= 0.5) yMaxCandidates.push(p.y); });
    if (q.id_ma != null) yMaxCandidates.push(q.id_ma);
    const yMax = Math.max(...yMaxCandidates) * 1.15;
    const xMin = Math.min(payload.vp_v, -0.1) * 1.05;
    const xMax = 0.5;
    const { mapX, mapY } = drawAxes(ctx, box, xMin, xMax, 0, yMax, 'V_GS (V)', 'I_D (mA)', 6, 6);

    // VP marker
    ctx.save();
    const vpPx = mapX(payload.vp_v);
    ctx.strokeStyle = '#fca5a5'; ctx.setLineDash([4,4]);
    ctx.beginPath(); ctx.moveTo(vpPx, box.y); ctx.lineTo(vpPx, box.y + box.h); ctx.stroke();
    ctx.fillStyle = '#b91c1c'; ctx.font = '11px IBM Plex Sans, sans-serif';
    ctx.fillText('V_P', vpPx + 4, box.y + 14);
    ctx.restore();

    const loadClipped = load.filter(p => p.x >= xMin && p.x <= xMax && p.y >= 0 && p.y <= yMax * 1.2);
    drawLine(ctx, loadClipped, mapX, mapY, '#10b981', 2, [7,5]);
    drawLine(ctx, shockley, mapX, mapY, '#3b82f6', 2.5, []);

    if (q.vgs_v != null && q.id_ma != null) {
      drawPoint(ctx, mapX(q.vgs_v), mapY(q.id_ma), q.is_valid ? '#f59e0b' : '#ef4444', 5,
        `Q (${fmtFixed(q.vgs_v,3)} V, ${fmtFixed(q.id_ma,3)} mA)`);
    }
  }

  function drawOutputChart(canvas, result, payload) {
    const { ctx, width, height } = setupCanvas(canvas);
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#fcfdff'; ctx.fillRect(0, 0, width, height);

    const box = { x: 62, y: 24, w: width - 86, h: height - 78 };
    const out = result.output_curves || {};
    const curves = out.curves || [];
    const dcLoad = (out.dc_load_line || []).map(p => ({ x: p.vds_v, y: p.id_ma }));
    const boundary = (out.saturation_boundary || []).map(p => ({ x: p.vds_v, y: p.id_ma }));
    const q = result.qpoint || {};

    const xMin = 0;
    const xMax = Math.max(out.vds_max_v || payload.vdd_v * 1.1, 1);
    let yMax = Math.max(payload.idss_ma * 1.1, 1);
    curves.forEach(c => (c.points || []).forEach(p => { if (p.id_ma > yMax) yMax = p.id_ma; }));
    dcLoad.forEach(p => { if (p.id_ma > yMax) yMax = p.id_ma; });
    if (q.id_ma != null) yMax = Math.max(yMax, q.id_ma);
    yMax = yMax * 1.15;
    const { mapX, mapY } = drawAxes(ctx, box, xMin, xMax, 0, yMax, 'V_DS (V)', 'I_D (mA)', 6, 6);

    const blues = ['#93c5fd', '#60a5fa', '#3b82f6', '#2563eb', '#1d4ed8'];
    curves.forEach((c, i) => {
      const pts = (c.points || []).map(p => ({ x: p.vds_v, y: p.id_ma }));
      const color = blues[Math.min(i, blues.length - 1)];
      drawLine(ctx, pts, mapX, mapY, color, 1.8, []);
      const last = pts[pts.length - 1];
      if (last) {
        ctx.save();
        ctx.fillStyle = '#475569'; ctx.font = '10px IBM Plex Mono, monospace';
        ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
        ctx.fillText(c.label, mapX(last.x) - 4, mapY(last.y) - 2);
        ctx.restore();
      }
    });

    drawLine(ctx, boundary, mapX, mapY, '#ef4444', 1.8, [5,4]);
    const dcVisible = dcLoad.filter(p => p.y >= -0.1 && p.y <= yMax * 1.2);
    drawLine(ctx, dcVisible, mapX, mapY, '#10b981', 2.2, [7,5]);

    if (q.vds_v != null && q.id_ma != null) {
      drawPoint(ctx, mapX(q.vds_v), mapY(q.id_ma), q.is_valid ? '#f59e0b' : '#ef4444', 5,
        `Q (${fmtFixed(q.vds_v,3)} V, ${fmtFixed(q.id_ma,3)} mA)`);
    }
  }

  function drawCharts(payload, result) {
    drawTransferChart(els.transferChart, result, payload);
    drawOutputChart(els.outputChart, result, payload);
  }

  function bindEvents() {
    bindSliderPair(els.vdd, els.vddSlider);
    bindSliderPair(els.rd, els.rdSlider);
    bindSliderPair(els.rs, els.rsSlider);
    bindSliderPair(els.idss, els.idssSlider);
    bindSliderPair(els.vp, els.vpSlider);

    els.btnRun.addEventListener('click', () => runSimulation());
    els.btnValidate.addEventListener('click', () => runSimulation({ scrollToValidation: true }));
    els.btnPresetSaturation.addEventListener('click', () => applyPreset('saturation'));
    els.btnPresetTriode.addEventListener('click', () => applyPreset('triode'));
    els.btnExportCsv.addEventListener('click', exportCsv);
    els.btnReset.addEventListener('click', () => {
      els.vdd.value = DEFAULTS.vdd; els.rd.value = DEFAULTS.rd; els.rs.value = DEFAULTS.rs;
      els.idss.value = DEFAULTS.idss; els.vp.value = DEFAULTS.vp;
      syncAllSliders();
      runSimulation();
    });
    els.btnExport.addEventListener('click', () => {
      if (!lastResult?.export) { runSimulation().then(() => { if (lastResult?.export) downloadJson('jfet-lab05-result.json', lastResult.export); }); return; }
      downloadJson('jfet-lab05-result.json', lastResult.export);
    });

    window.addEventListener('resize', () => {
      if (lastResult && lastPayload) drawCharts(lastPayload, lastResult);
    });
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runSimulation(); }
    });
  }

  function init() {
    bindEvents();
    syncAllSliders();
    runSimulation();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
