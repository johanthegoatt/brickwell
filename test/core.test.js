"use strict";
const test = require("node:test");
const assert = require("node:assert");
const B = require("../src/core.js");

test("perM2 comes from the brick plus its joint, about 60 for a single skin", () => {
  // 225 x 75 mm coordinating face -> 59.26, shown as 60.
  assert.strictEqual(B.UNIT.half.perM2 > 59 && B.UNIT.half.perM2 < 60, true);
  assert.strictEqual(Math.round(B.UNIT.half.perM2), 59);
  assert.strictEqual(Math.round(B.UNIT.one.perM2), Math.round(B.UNIT.half.perM2 * 2));
});

test("plan: a half-brick wall, 5 x 2.4 m, 5% waste", () => {
  const r = B.plan({ length: 5, height: 2.4, unit: "m", type: "half" });
  assert.strictEqual(r.netM2, 12);
  assert.strictEqual(r.wastePct, 5);
  assert.strictEqual(r.unitName, "bricks");
  // 12 * 59.26 = 711 bricks, * 1.05 = 747.
  assert.strictEqual(r.units, 747);
  assert.strictEqual(r.courses, 32); // 2400 / 75
  assert.strictEqual(r.mortarM3, 0.28);
});

test("plan: a one-brick wall takes about twice the bricks", () => {
  const half = B.plan({ length: 5, height: 2.4, unit: "m", type: "half" });
  const one = B.plan({ length: 5, height: 2.4, unit: "m", type: "one" });
  assert.strictEqual(one.units, 1494); // 747 * 2
  assert.ok(one.units >= half.units * 2 - 2);
  assert.strictEqual(one.thickMm, 215);
});

test("plan: a block wall counts blocks, about ten per square metre", () => {
  const r = B.plan({ length: 5, height: 2.4, unit: "m", type: "block" });
  assert.strictEqual(r.isBlock, true);
  assert.strictEqual(r.unitName, "blocks");
  assert.strictEqual(r.perM2, 10);
  assert.strictEqual(r.units, 125);   // 12 * 9.88 * 1.05
  assert.strictEqual(r.courses, 11);  // 2400 / 225
});

test("plan: openings come off the wall area", () => {
  const r = B.plan({ length: 5, height: 2.4, unit: "m", type: "half", openingsM2: 2, waste: 0 });
  assert.strictEqual(r.grossM2, 12);
  assert.strictEqual(r.netM2, 10);
  assert.strictEqual(r.units, 593); // 10 * 59.26, no waste, rounded up
});

test("plan: an opening bigger than the wall clamps the area to zero", () => {
  const r = B.plan({ length: 2, height: 1, unit: "m", type: "half", openingsM2: 5 });
  assert.strictEqual(r.netM2, 0);
  assert.strictEqual(r.units, 0);
});

test("plan: a custom waste margin overrides the default", () => {
  const r = B.plan({ length: 5, height: 2.4, unit: "m", type: "half", waste: 10 });
  assert.strictEqual(r.wastePct, 10);
  const base = B.plan({ length: 5, height: 2.4, unit: "m", type: "half" });
  assert.ok(r.units > base.units, "more waste means more bricks");
});

test("plan: a silly waste value falls back to 5%", () => {
  assert.strictEqual(B.plan({ length: 5, height: 2.4, unit: "m", waste: 200 }).wastePct, 5);
  assert.strictEqual(B.plan({ length: 5, height: 2.4, unit: "m", waste: -3 }).wastePct, 5);
});

test("materials: a stronger mix needs more cement, the same sand", () => {
  const strong = B.materials(0.3, "1:4");
  const soft = B.materials(0.3, "1:6");
  assert.strictEqual(strong.sandT, soft.sandT);           // sand set by mortar volume
  assert.ok(strong.cementBags > soft.cementBags, "1:4 uses more cement than 1:6");
  assert.strictEqual(strong.cementBags, 6);
  assert.strictEqual(soft.cementBags, 4);
});

test("materials: an unknown mix falls back to 1:5", () => {
  assert.strictEqual(B.materials(0.3, "1:9").mix, "1:5");
  assert.strictEqual(B.materials(0.3).mix, "1:5");
});

test("materials: sand and cement are never below one unit", () => {
  const m = B.materials(0.001, "1:5");
  assert.ok(m.sandBulkBags >= 1);
  assert.ok(m.cementBags >= 1);
});

test("courses: block courses are 225 mm, brick courses 75 mm", () => {
  assert.strictEqual(B.courses(2250, "block"), 10);
  assert.strictEqual(B.courses(2250, "half"), 30);
  assert.strictEqual(B.courses(10, "half"), 1); // never below one
});

test("plan: feet convert the same as metres", () => {
  const m = B.plan({ length: 3.048, height: 3.048, unit: "m", type: "half" });
  const ft = B.plan({ length: 10, height: 10, unit: "ft", type: "half" });
  assert.strictEqual(m.units, ft.units);
  assert.strictEqual(m.courses, ft.courses);
});

test("plan returns null on missing or bad inputs", () => {
  assert.strictEqual(B.plan({ length: 5 }), null);           // no height
  assert.strictEqual(B.plan({ height: 2.4 }), null);         // no length
  assert.strictEqual(B.plan({ length: -1, height: 2 }), null);
  assert.strictEqual(B.plan({}), null);
});

test("plan: an unknown type falls back to half-brick", () => {
  const r = B.plan({ length: 5, height: 2.4, unit: "m", type: "nonsense" });
  assert.strictEqual(r.type, "half");
});

test("movementJoints: clay goes 12 m, block 6 m between joints", () => {
  const B = require("../src/core.js");
  const clay = B.movementJoints(13000, 2400, "half");
  assert.strictEqual(clay.spacingM, 12);
  assert.strictEqual(clay.jointMm, 15);
  assert.strictEqual(clay.joints, 1);      // 13 m in two panels
  assert.strictEqual(clay.needed, true);
  const block = B.movementJoints(13000, 2400, "block");
  assert.strictEqual(block.spacingM, 6);
  assert.strictEqual(block.joints, 2);     // 13 m in three 6 m panels
  const short = B.movementJoints(10000, 2400, "half");
  assert.strictEqual(short.joints, 0);     // under 12 m, no joint
  assert.strictEqual(short.needed, false);
});

test("movementJoints flags a panel more than three times as long as tall", () => {
  const B = require("../src/core.js");
  const squat = B.movementJoints(10000, 1500, "half"); // 10 m x 1.5 m, no joint
  assert.strictEqual(squat.joints, 0);
  assert.strictEqual(squat.ratioOver, true);
  const ok = B.movementJoints(6000, 2400, "half");
  assert.strictEqual(ok.ratioOver, false);
});

test("plan carries the movement-joint advice", () => {
  const B = require("../src/core.js");
  const r = B.plan({ length: "25", height: "2.4", unit: "m", type: "half" });
  assert.ok(r.movement);
  assert.strictEqual(r.movement.joints, 2); // 25 m clay in three panels
  assert.strictEqual(r.movement.material, "clay brickwork");
});

test("wallTies spaces a cavity wall at about 2.5 ties per m2", () => {
  const B = require("../src/core.js");
  const t = B.wallTies(10, {});
  assert.strictEqual(t.density, 2.5);
  assert.strictEqual(t.hSpacingMm, 900);
  assert.strictEqual(t.vSpacingMm, 450);
  assert.strictEqual(t.baseTies, 25);   // 10 m2 x 2.5
  assert.strictEqual(t.ties, 25);
});

test("wallTies adds extra ties up the opening reveals", () => {
  const B = require("../src/core.js");
  const t = B.wallTies(10, { revealM: 4.2 }); // a 2.1 m door, both reveals
  assert.strictEqual(t.revealTies, 14);  // 4200 mm / 300
  assert.strictEqual(t.ties, 39);        // 25 + 14
});

test("plan carries the tie count and the cavity flag", () => {
  const B = require("../src/core.js");
  const r = B.plan({ length: "5", height: "2.4", unit: "m", type: "half", cavity: "1" });
  assert.strictEqual(r.cavity, true);
  assert.ok(r.ties && r.ties.ties === Math.ceil(r.grossM2 * 2.5));
});

test("weep holes sit at 450 mm centres with a base DPC the wall length", () => {
  const w = B.weepHoles(5000);
  assert.strictEqual(w.spacingMm, 450);
  assert.strictEqual(w.baseWeeps, 12);   // ceil(5000 / 450)
  assert.strictEqual(w.dpcLengthM, 5);
});

test("a wider weep spacing means fewer weeps", () => {
  const w = B.weepHoles(5000, 900);
  assert.strictEqual(w.baseWeeps, 6);    // ceil(5000 / 900)
  assert.ok(w.baseWeeps < B.weepHoles(5000).baseWeeps);
});

test("plan carries the weep holes and DPC through", () => {
  const r = B.plan({ length: 5, height: 2.4, unit: "m", type: "half" });
  assert.ok(r.weep && r.weep.ok);
  assert.strictEqual(r.weep.baseWeeps, 12);
  assert.strictEqual(r.weep.dpcLengthM, 5);
});

// --- The concrete strip footing (Approved Document A 2E / NHBC) ---

test("the footing is at least twice the wall thickness and never under 300mm", () => {
  const half = B.footing({ length: 5, unit: "m", type: "half" }); // 102.5mm wall
  assert.strictEqual(half.minWidthMm, 300);
  assert.strictEqual(half.widthMm, 300);
  const one = B.footing({ length: 5, unit: "m", type: "one" });   // 215mm wall
  assert.strictEqual(one.minWidthMm, 430);
});

test("the footing concrete volume and bags come from width x depth x length", () => {
  const f = B.footing({ length: 5, unit: "m", type: "half" }); // 0.3 x 0.15 x 5 = 0.225 m3
  assert.strictEqual(f.concreteM3, 0.22); // 0.225 rounds to 0.22 at this precision
  assert.strictEqual(f.bags20kg, 25); // ceil(0.225 / 0.009)
});

test("a footing wider than it is thick fails the projection rule", () => {
  const ok = B.footing({ length: 5, unit: "m", type: "half", footWidthMm: 300, footDepthMm: 150 });
  assert.strictEqual(ok.projectionOk, true);  // projection ~99mm <= 150mm
  const bad = B.footing({ length: 5, unit: "m", type: "half", footWidthMm: 700, footDepthMm: 150 });
  assert.strictEqual(bad.projectionOk, false); // projection ~299mm > 150mm
});

test("the footing waits for a wall length", () => {
  assert.strictEqual(B.footing({ type: "half" }).ok, false);
});
