const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const solverPath = path.join(__dirname, '..', 'browser_solver.js');
const context = vm.createContext({ console });
vm.runInContext(fs.readFileSync(solverPath, 'utf8'), context, { filename: solverPath });
const solver = context.JFETBrowserSolver;

const basePayload = {
  vdd_v: 12,
  rd_kohm: 1,
  rs_kohm: 1,
  rg_kohm: 1000,
  idss_ma: 10,
  vp_v: -4,
  sweep_points: 220,
};

function near(actual, expected, tolerance = 1e-9) {
  assert.ok(actual !== null && actual !== undefined, `expected a number, got ${actual}`);
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);
}

test('default self-bias case matches the Python API Q-point', () => {
  const result = solver.analyze(basePayload);
  assert.equal(result.ok, true);
  near(result.qpoint.id_ma, 2.14670016771568);
  near(result.qpoint.vgs_v, -2.14670016771568);
  near(result.qpoint.vds_v, 7.70659966456864);
  assert.equal(result.qpoint.region, 'Saturation');
  assert.equal(result.qpoint.saturation_pass, true);
});

test('triode preset has positive V_DS but fails the saturation bound', () => {
  const result = solver.analyze({ ...basePayload, vdd_v: 5 });
  assert.equal(result.ok, true);
  assert.equal(result.qpoint.region, 'Triode');
  assert.equal(result.qpoint.saturation_pass, false);
  near(result.qpoint.vds_v, 0.70659966456864);
  near(result.qpoint.vds_saturation_limit_v, 1.85329983228432);
});

test('non-negative V_P is rejected with a clear error', () => {
  const result = solver.analyze({ ...basePayload, vp_v: 0 });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.includes('V_P')));
});

test('CSV export includes inputs, Q-point, region, and saturation check', () => {
  const result = solver.analyze(basePayload);
  const csv = solver.buildCsv(basePayload, result, '2026-12-15T00:00:00.000Z');
  assert.match(csv, /"V_DD","12","V"/);
  assert.match(csv, /"I_DQ","2\.1467","mA"/);
  assert.match(csv, /"V_GSQ","-2\.1467","V"/);
  assert.match(csv, /"V_DSQ","7\.7066","V"/);
  assert.match(csv, /"Region","Saturation",""/);
  assert.match(csv, /"Saturation check","PASS",""/);
});
