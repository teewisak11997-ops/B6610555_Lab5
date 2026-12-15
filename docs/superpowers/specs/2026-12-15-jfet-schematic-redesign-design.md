# Design: JFET Schematic SVG Redesign

## Intent

Redraw the N-channel JFET schematic in the web app as a clean textbook-style figure: light background, dark slate `#2c4c5e` strokes, rectangular IEC-style resistor blocks, proper three-bar GND symbols, and uncluttered label spacing. All live Q-point readouts must keep updating.

## Goals

- Clean, neat engineering-figure appearance matching the described reference style.
- Preserve the self-bias circuit topology and every existing live element ID.
- Keep `kΩ` and `I_G ≈ 0` rendered as real UTF-8 characters; no `?` placeholders.
- Keep the Q-point box readable and spatially clear of the circuit.

## Non-goals

- No changes to solver math, API payloads, validation logic, charts, or CSS outside the SVG block.
- No new dependencies or web framework.
- No attempt to reproduce an unseen reference image beyond the traits described by the user.

## Constraints

- Modify only `web/index.html`, specifically the inline schematic SVG.
- Keep `viewBox="0 0 760 430"`.
- Preserve every existing SVG ID: `svgVdd`, `svgRd`, `svgRs`, `svgId`, `svgVgs`, `svgVds`, `svgVd`, `svgVs`, `svgQ_id`, `svgQ_vgs`, `svgQ_vds`, `svgQ_region`.
- Live values are written by `updateSchematic()` in `web/app.js`; do not change that function.
- Stroke color must be `#2c4c5e`; background must remain light.

## Approaches

1. **Restyle the existing inline SVG in place (chosen).** Lowest risk: IDs and bindings stay untouched; only drawing elements and static label coordinates change.
2. Rebuild the SVG from scratch with the same IDs. More visual freedom but higher risk of dropping an ID or changing the live bindings.
3. CSS-only recolor. Too limited: cannot add rectangular resistors, GND symbols, or new spacing.

## Design

- Background: white or very light `#fbfdff` panel inside the SVG.
- Wires/symbols: `#2c4c5e`, 2 px, crisp joins; JFET channel/gate in the same slate.
- Resistors: rectangular blocks for `R_D` (vertical drain), `R_S` (vertical source), and `R_G` (horizontal gate).
- Grounds: three-bar GND symbols at the source return and gate return, fully inside the viewBox.
- Transistor: vertical channel at `x≈520`, gate line at `x≈495`, gate terminal entering from the left; label `Q1 (N-JFET)`.
- Pin/component labels: `D`, `G`, `S`, `Q1`, `R_D`, `R_S`, `R_G`, `V_DD` in dedicated columns with at least 8 px rendered clearance from wires and other text.
- Current label: `I_D = …` placed well to the right of the blue drain arrow and clear of `V_D` / `9.8533 V`.
- Voltage markers: compact dashed `V_GS` and `V_DS` brackets with label/value rows clear of wires.
- Q-point box: retained at the left with the same IDs, restyled with the same slate/light palette and clear spacing.

## Left to builder

None. Implement directly from `docs/superpowers/plans/2026-12-15-jfet-schematic-redesign.md`.
