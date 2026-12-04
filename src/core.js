// Brickwell core: what a brick or block wall needs to buy, from the wall size
// and the way it's built. No DOM in here, so the same file runs in the page
// and under `node --test`.
//
// A wall is bricks (or blocks) plus the mortar between them, and the mortar
// joint is why you can't just divide the wall area by a brick face. Every
// brick carries half a joint all round, so what actually repeats across the
// wall is the brick plus its 10 mm joint, the "coordinating" size. That one
// fact drives the counts:
//
//   1) How many. A UK brick is 215 x 102.5 x 65 mm; with a 10 mm joint it
//      repeats every 225 x 75 mm, so a half-brick (single skin) wall takes
//      about 60 bricks per square metre, a one-brick (double skin) wall twice
//      that, and a standard 440 x 215 mm block about 10 per square metre. On
//      top goes a wastage margin for cuts, breakages and a few spares.
//   2) The mortar. Published trade figures put a single-skin brick wall at
//      about 0.022 m3 of mortar per square metre, a one-brick wall at double,
//      and blockwork at about 0.010 m3. That wet mortar is mostly sand, mixed
//      with cement to a chosen ratio, so the volume turns into tonnes of sand
//      and 25 kg bags of cement.
//   3) The courses. Height divided by the 75 mm brick course (or 225 mm block
//      course) tells you the number of courses, handy for setting out and for
//      seeing the wall drawn to scale.
//
// Figures follow the common UK merchant and trade guidance (Travis Perkins,
// Brickhunter, Engineering ToolBox) and the standard metric brick and block
// sizes. They're a buying guide; a structural wall wants an engineer's spec.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Brickwell = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var IN = 25.4; // mm per inch
  var TO_MM = { mm: 1, cm: 10, m: 1000, in: IN, ft: 304.8 };

  function toMm(value, unit) {
    var n = typeof value === "number" ? value : parseFloat(String(value == null ? "" : value).replace(",", "."));
    var k = TO_MM[unit];
    if (!isFinite(n) || !k) return NaN;
    return n * k;
  }

  function round1(x) { return Math.round(x * 10) / 10; }
  function round2(x) { return Math.round(x * 100) / 100; }

  var JOINT_MM = 10; // standard mortar joint

  // The repeating "coordinating" face of each unit: the unit plus one joint.
  // Bricks per square metre falls straight out of it.
  var UNIT = {
    half:  { label: "half-brick (single skin)", faceWmm: 225, faceHmm: 75,  thickMm: 102.5, perM2: 1 / (0.225 * 0.075),       mortar: 0.022, courseMm: 75,  bondOffset: 0.5 },
    one:   { label: "one-brick (double skin)",  faceWmm: 225, faceHmm: 75,  thickMm: 215,   perM2: 2 / (0.225 * 0.075),       mortar: 0.044, courseMm: 75,  bondOffset: 0.5 },
    block: { label: "block wall",               faceWmm: 450, faceHmm: 225, thickMm: 100,   perM2: 1 / (0.450 * 0.225),       mortar: 0.010, courseMm: 225, bondOffset: 0.5 }
  };

  // Mortar mixes as sand : cement by volume. 1:4 is a strong mix, 1:6 a soft
  // one for weaker blocks; 1:5 is a sensible general bricklaying default.
  var MIX = { "1:4": 4, "1:5": 5, "1:6": 6 };

  // Movement joints. A long wall can't be one unbroken run: clay brick slowly
  // expands and concrete block slowly shrinks, so a vertical joint is left at
  // intervals to take the movement without cracking. Clay brickwork goes about
  // 12 m between joints (a ~15 mm joint); concrete blockwork about 6 m (~10 mm).
  // The first joint should sit near a corner, and a panel between joints
  // shouldn't be much more than three times as long as it is tall. Figures from
  // NHBC Standards 6.1 / LABC Warranty guidance (PD 6697 for the exact design).
  var MOVEMENT = {
    half:  { spacingMm: 12000, jointMm: 15, material: "clay brickwork" },
    one:   { spacingMm: 12000, jointMm: 15, material: "clay brickwork" },
    block: { spacingMm: 6000,  jointMm: 10, material: "concrete blockwork" }
  };

  // Wall ties. A modern external wall is usually two leaves with a cavity
  // between them, and the two leaves are pinned together with wall ties so they
  // act as one. The standard spacing is 900 mm across by 450 mm up, which works
  // out at about 2.5 ties per square metre; extra ties go in at 300 mm vertical
  // centres within 225 mm of every opening reveal and movement joint. Figures
  // from NHBC Standards 6.1 / PD 6697 for a cavity up to 100 mm.
  var TIE_DENSITY = 2.5;     // ties per m2 at 900 x 450 mm
  var TIE_REVEAL_MM = 300;   // vertical spacing of the extra ties at a reveal

  function wallTies(areaM2, opts) {
    opts = opts || {};
    var density = opts.density > 0 ? opts.density : TIE_DENSITY;
    var base = Math.max(0, Math.ceil(areaM2 * density - 1e-9));
    // Extra ties at the opening reveals: both sides of each opening, up its
    // height at 300 mm centres. Given the total reveal height to tie (metres).
    var revealM = opts.revealM > 0 ? opts.revealM : 0;
    var revealTies = revealM > 0 ? Math.ceil((revealM * 1000) / TIE_REVEAL_MM - 1e-9) : 0;
    var total = base + revealTies;
    return {
      density: density,
      hSpacingMm: 900,
      vSpacingMm: 450,
      baseTies: base,
      revealTies: revealTies,
      ties: total,
      revealSpacingMm: TIE_REVEAL_MM
    };
  }

  // Vertical movement joints a wall of this length and type needs: the run
  // split into panels no longer than the spacing needs ceil(length/spacing) - 1
  // joints between them. Also reports the panel length that leaves and whether
  // it breaks the 3:1 length-to-height guide.
  function movementJoints(lengthMm, heightMm, type) {
    var m = MOVEMENT[type] || MOVEMENT.half;
    var joints = Math.max(0, Math.ceil(lengthMm / m.spacingMm - 1e-9) - 1);
    var panels = joints + 1;
    var panelLenMm = lengthMm / panels;
    var ratioOver = heightMm > 0 && panelLenMm / heightMm > 3;
    return {
      material: m.material,
      spacingMm: m.spacingMm,
      spacingM: m.spacingMm / 1000,
      jointMm: m.jointMm,
      joints: joints,
      needed: joints > 0,
      panelLenM: round1(panelLenMm / 1000),
      firstFromCornerM: round1(m.spacingMm / 2 / 1000),
      ratioOver: ratioOver
    };
  }

  // Weep holes and the damp-proof course. A cavity wall lets some rain through
  // the outer leaf and down the cavity, so there's a damp-proof course along the
  // base, and open perp joints (weep holes) just above it to let that water
  // drain back out instead of bridging across to the inner leaf. The same goes
  // above every cavity tray over a door or window. Weeps go at about 450 mm
  // centres (every other perp joint), the NHBC good-practice figure; the Regs
  // allow up to 900 mm. The base DPC runs the length of the wall, one strip per
  // leaf. (NHBC Standards / Approved Document C.)
  var WEEP_SPACING_MM = 450;
  function weepHoles(lengthMm, spacingMm) {
    var L = Number(lengthMm);
    if (!(L > 0)) return { ok: false };
    var spacing = spacingMm > 0 ? spacingMm : WEEP_SPACING_MM;
    var base = Math.max(2, Math.ceil(L / spacing - 1e-9));
    return {
      ok: true,
      spacingMm: Math.round(spacing),
      baseWeeps: base,
      dpcLengthM: round2(L / 1000)
    };
  }

  // Damp sand bulks up and has voids, so a batch of wet mortar needs a bit
  // more loose sand than its own volume. Densities are the usual merchant
  // figures (building sand ~1.6 t/m3, cement powder ~1.44 t/m3).
  var SAND_BULKING = 1.25;
  var SAND_T_PER_M3 = 1.6;
  var CEMENT_T_PER_M3 = 1.44;
  var BULK_BAG_T = 0.8;   // a merchant's bulk bag of sand
  var BAG_KG = 25;        // a cement / small sand bag

  // Mortar volume (m3) turned into the sand and cement to order. The sand is
  // the whole mortar volume (plus bulking); the cement is that sand over the
  // mix ratio.
  function materials(mortarM3, mix) {
    var ratio = MIX[mix] || MIX["1:5"];
    var sandM3 = mortarM3 * SAND_BULKING;
    var sandKg = sandM3 * SAND_T_PER_M3 * 1000;
    var cementKg = (sandM3 / ratio) * CEMENT_T_PER_M3 * 1000;
    return {
      mix: MIX[mix] ? mix : "1:5",
      sandKg: Math.round(sandKg),
      sandT: round2(sandKg / 1000),
      sandBulkBags: Math.max(1, Math.ceil(sandKg / 1000 / BULK_BAG_T - 1e-9)),
      cementKg: Math.round(cementKg),
      cementBags: Math.max(1, Math.ceil(cementKg / BAG_KG - 1e-9))
    };
  }

  // Courses up the wall: the height over the unit's course (brick 75 mm,
  // block 225 mm). Rounded to whole courses, which is how a wall is set out.
  function courses(heightMm, type) {
    var u = UNIT[type] || UNIT.half;
    return Math.max(1, Math.round(heightMm / u.courseMm));
  }

  // The concrete strip footing the wall is built on. Approved Document A section
  // 2E and NHBC guidance for a low masonry wall: the footing is at least twice
  // the wall thickness wide and never less than 300 mm, and the concrete is at
  // least 150 mm thick. The key unreinforced-concrete rule is that the footing
  // must project no further each side than the concrete is thick, so a wide,
  // thin strip is flagged. The trench depth down to firm ground is left to the
  // site (deeper on clay, below any frost or tree roots), so this sizes the
  // concrete, not how far down to dig. A 20 kg bag of ready-mixed concrete makes
  // about 0.009 m3.
  function footing(opts) {
    opts = opts || {};
    var unit = TO_MM[opts.unit] ? opts.unit : "m";
    var L = toMm(opts.length, unit);
    if (!(L > 0)) return { ok: false };
    var thickMm = (UNIT[opts.type] ? UNIT[opts.type] : UNIT.half).thickMm;

    var minWidthMm = Math.max(300, 2 * thickMm);
    var widthMm = parseFloat(opts.footWidthMm) > 0 ? parseFloat(opts.footWidthMm) : minWidthMm;
    var depthMm = parseFloat(opts.footDepthMm) > 0 ? parseFloat(opts.footDepthMm) : 150;
    var projMm = (widthMm - thickMm) / 2;

    var volM3 = (widthMm / 1000) * (depthMm / 1000) * (L / 1000);
    var BAG_YIELD_M3 = 0.009;

    return {
      ok: true,
      unit: unit,
      wallThickMm: Math.round(thickMm),
      widthMm: Math.round(widthMm),
      depthMm: Math.round(depthMm),
      minWidthMm: Math.round(minWidthMm),
      narrow: widthMm < minWidthMm - 1e-9,
      projectionMm: Math.round(projMm),
      projectionOk: projMm <= depthMm + 1e-9,
      concreteM3: round2(volM3),
      bags20kg: Math.max(1, Math.ceil(volM3 / BAG_YIELD_M3 - 1e-9))
    };
  }

  // --------------------------------------------------------------- main

  // Everything arrives as strings from the form. Returns null when the wall
  // size is missing or not positive, so the page shows its own prompt instead
  // of a wall of NaNs.
  function plan(input) {
    input = input || {};
    var unit = TO_MM[input.unit] ? input.unit : "m";
    var type = UNIT[input.type] ? input.type : "half";
    var u = UNIT[type];

    var L = toMm(input.length, unit); // wall length
    var H = toMm(input.height, unit); // wall height
    if (!(L > 0) || !(H > 0)) return null;

    var grossM2 = (L * H) / 1e6;

    // Openings (doors, windows) come off the area. Given straight in square
    // metres, summed, so a window schedule can be totalled into one figure.
    var openings = parseFloat(input.openingsM2);
    if (!isFinite(openings) || openings < 0) openings = 0;
    var netM2 = Math.max(0, grossM2 - openings);

    // Wastage for cuts, breakages and spares. 5% is the usual allowance; a
    // wall full of openings and returns wants more.
    var waste = parseFloat(input.waste);
    if (!(isFinite(waste) && waste >= 0 && waste <= 50)) waste = 5;

    var unitsRaw = netM2 * u.perM2;
    var units = Math.max(0, Math.ceil(unitsRaw * (1 + waste / 100) - 1e-9));

    var mortarM3 = round2(netM2 * u.mortar * (1 + waste / 100));
    var mats = materials(netM2 * u.mortar * (1 + waste / 100), input.mix);

    return {
      unit: unit,
      type: type,
      typeLabel: u.label,
      thickMm: u.thickMm,
      grossM2: round2(grossM2),
      openingsM2: round2(openings),
      netM2: round2(netM2),
      wastePct: waste,
      isBlock: type === "block",
      unitName: type === "block" ? "blocks" : "bricks",
      perM2: Math.round(u.perM2),
      units: units,
      courses: courses(H, type),
      courseMm: u.courseMm,
      jointMm: JOINT_MM,
      movement: movementJoints(L, H, type),
      cavity: (input.cavity === true || input.cavity === "1" || input.cavity === "on"),
      ties: wallTies(grossM2, {}),
      weep: weepHoles(L, parseFloat(input.weepSpacingMm) > 0 ? parseFloat(input.weepSpacingMm) : 0),
      mortarM3: mortarM3,
      mix: mats.mix,
      sandT: mats.sandT,
      sandKg: mats.sandKg,
      sandBulkBags: mats.sandBulkBags,
      cementBags: mats.cementBags,
      cementKg: mats.cementKg,
      footing: footing(input)
    };
  }

  return {
    toMm: toMm,
    materials: materials,
    footing: footing,
    courses: courses,
    movementJoints: movementJoints,
    wallTies: wallTies,
    weepHoles: weepHoles,
    plan: plan,
    UNIT: UNIT,
    MIX: MIX,
    MOVEMENT: MOVEMENT,
    JOINT_MM: JOINT_MM
  };
});
