// Under-sink shelf cover: a flat 13″ × 13″ piece laid on the shelf at the back right of the sink cabinet, covering
// the gap the plumbing comes up through. The pipes are already in, so each cut-out is open to an edge: two slots
// from the back edge for the water hoses, and a notch from the left edge for the drain. The piece slides in around
// them. Closed holes would mean taking the plumbing apart.
// Axes: x from the cabinet's left side, facing its back; y up from the cabinet floor; z out from the back toward the
// doors. Inches.
// Values marked "inferred" are placeholders, not measurements: replace them and list them in notes.md.
import { defineProject, span, box, type Range } from "../../core/model/index.ts";
import { fmtLength } from "../../core/units.ts";

export const P = {
  cabinet: { width: 30, depth: 21, height: 30 },   // inferred: inside the cabinet
  wallT: 0.75,                                      // inferred: cabinet sides and back, for drawing only
  shelf: { top: 10, t: 0.75 },                      // inferred: the shelf's top surface off the cabinet floor, and its thickness
  // The gap in the shelf, at the back right: about 10″ wide, with a 2″ sliver of shelf between it and the right side.
  gap: { width: 10, sliver: 2,
    depth: 10 },                                    // inferred: front to back
  cover: { size: 13,                                // 13″ × 13″
    t: 0.5 },                                       // inferred: ½″ plywood
  // The water hoses' slots, from the back edge: 1½″ wide, 2″ deep in all with a round end, each centred this far
  // from the cover's right edge.
  hoseSlot: { width: 1.5, depth: 2, fromRight: { right: 4.1875, left: 9.375 } },
  hoseDiameter: 0.625,                              // inferred: a braided supply hose, for drawing only
  // The drain's notch, from the left edge: 2″ wide, starting 8″ from the back.
  // The drain's notch, from the left edge: 2″ wide around the drain, starting 8″ from the back, 3½″ deep, and then
  // widened toward the back by the distance the piece slides back over the hoses (see `slide` in build).
  drainNotch: { fromBack: 8, width: 2, depth: 3.5 },
  slideClear: 0.125,                                // the back edge clears the hoses by this before the piece slides back
  drainDiameter: 1.5,                               // inferred: a 1½″ sink drain tube, for drawing only
};

const L = (x: number) => fmtLength(x, { marks: true });

export default defineProject({
  id: "sink-shelf-cover",
  title: "Under-sink shelf cover",
  units: "in",
  options: {},
  phases: [{ id: "p1", title: "Make and fit" }],
  materials: {
    ply: { type: "sheet", name: "15/32″ plywood (sold as ½″)", thickness: P.cover.t, grained: true, finish: "clear", kerf: 0.125,
      stock: [{ id: "2x2", length: 24, width: 24, buy: true }] },   // inferred: a 2×2 project panel, or any scrap 13″ square
  },
  banding: {},
  hardware: {},

  build(b) {
    const W = P.cabinet.width, D = P.cabinet.depth, H = P.cabinet.height, wt = P.wallT;
    const shelfY: Range = [P.shelf.top - P.shelf.t, P.shelf.top];

    // ---------- the cabinet ----------
    b.context({ id: "cabinet-back", name: "Cabinet back", role: "wall", box: box([-wt, W + wt], [0, H], [-wt, 0]) });
    b.context({ id: "cabinet-left", name: "Cabinet side", where: "left", role: "wall", box: box([-wt, 0], [0, H], [0, D]) });
    b.context({ id: "cabinet-right", name: "Cabinet side", where: "right", role: "wall", box: box([W, W + wt], [0, H], [0, D]) });
    b.context({ id: "cabinet-floor", name: "Cabinet floor", role: "floor", box: box([-wt, W + wt], [-wt, 0], [-wt, D]) });

    // The shelf, drawn as the three pieces around its gap: everything left of the gap, the sliver right of it, and
    // the part in front of it.
    const gapX: Range = [W - P.gap.sliver - P.gap.width, W - P.gap.sliver];
    const gapZ: Range = [0, P.gap.depth];
    const shelf = { role: "fixture" as const, color: "#c9b48f" };
    b.context({ id: "shelf", name: "Shelf", ...shelf, box: box([0, gapX[0]], shelfY, [0, D]) });
    b.context({ id: "shelf-sliver", name: "Shelf, sliver right of the gap", ...shelf, label: false, box: box([gapX[1], W], shelfY, [0, D]) });
    b.context({ id: "shelf-front", name: "Shelf, in front of the gap", ...shelf, label: false, box: box(gapX, shelfY, [gapZ[1], D]) });

    // ---------- the cover and its cut-outs ----------
    // Tight to the back and the right side, so it covers the gap and the sliver, and lies on the shelf on the left
    // and in front of the gap.
    const s = P.cover.size;
    const coverX: Range = [W - s, W], coverZ: Range = [0, s];
    const coverY: Range = span(P.shelf.top, P.cover.t);
    const hs = P.hoseSlot, dn = P.drainNotch;
    // It goes in in two moves: held forward with its back edge in front of the hoses, slid right onto the drain, then
    // pushed straight back so the hoses go up their slots. The slide back is the hoses' centres from the back edge,
    // plus half a hose, plus a little clearance; the drain notch is widened toward the back by that much, so the
    // drain stays in it the whole way.
    const hoseCentre = hs.depth - hs.width / 2;   // the hoses sit in the slots' round ends
    const slide = Math.ceil((hoseCentre + P.hoseDiameter / 2 + P.slideClear) * 16) / 16;
    const notchZ: Range = [coverZ[0] + dn.fromBack - slide, coverZ[0] + dn.fromBack + dn.width];
    const cuts = [
      ...(["right", "left"] as const).map((side) => {
        const c = coverX[1] - hs.fromRight[side];
        return { id: `hose-${side}`, name: `${side === "right" ? "Right" : "Left"} hose slot`, pipe: `Water hose, ${side}`,
          x: [c - hs.width / 2, c + hs.width / 2] as Range, z: [coverZ[0], coverZ[0] + hs.depth] as Range,
          // the hose sits in the slot's round end
          pipeAt: [c, coverZ[0] + hs.depth - hs.width / 2] as const, pipeD: P.hoseDiameter, round: "front" as const };   // round at its inner end
      }),
      { id: "drain", name: "Drain notch", pipe: "Drain",
        x: [coverX[0], coverX[0] + dn.depth] as Range, z: notchZ,
        pipeAt: [coverX[0] + dn.depth - dn.width / 2, coverZ[0] + dn.fromBack + dn.width / 2] as const, pipeD: P.drainDiameter, round: undefined },
    ];
    for (const c of cuts)
      b.context({ id: `pipe-${c.id}`, name: c.pipe, role: "fixture", color: "#d8d8d2",
        cylinder: { axis: "y", from: 0, to: H, center: c.pipeAt, diameter: c.pipeD } });
    b.panel({ id: "cover", name: "Shelf cover", material: "ply", phase: "p1", step: "p1-cut",
      box: box(coverX, coverY, coverZ), grain: "x",
      cutouts: cuts.map((c) => ({ id: c.id, name: c.name, box: box(c.x, coverY, c.z), ...(c.round ? { round: c.round } : {}) })),
      joins: [{ to: "shelf", by: "rests-on" }, { to: "shelf-sliver", by: "rests-on" }, { to: "shelf-front", by: "rests-on" }] });

    // ---------- steps ----------
    b.step({ id: "p1-cut", phase: "p1", title: "Cut the square and the cut-outs",
      text: `Cut a ${L(s)} square. Hose slots, from the back edge: ${L(hs.width)} wide and ${L(hs.depth)} deep, centred ${L(hs.fromRight.right)} and ${L(hs.fromRight.left)} from the right edge. Drill a ${L(hs.width)} hole with its centre ${L(hs.depth - hs.width / 2)} in from the back edge on each centre line, then saw in from the edge to each side of it; that gives the round end. Drain notch, from the left edge: ${L(notchZ[0] - coverZ[0])} to ${L(notchZ[1] - coverZ[0])} from the back (${L(notchZ[1] - notchZ[0])} wide), ${L(dn.depth)} deep. Ease the edges and seal it, since it lives under a sink.` });
    b.step({ id: "p1-fit", phase: "p1", title: "Slide it in",
      text: `Hold it on the shelf ${L(slide)} forward of the back, so its back edge is in front of the hoses, and slide it right until the drain is in its notch and the right edge is at the cabinet side. Then push it straight back ${L(slide)}: the hoses go up their slots and the drain moves back along the notch.` });

    // ---------- design rules ----------
    const lap = { left: gapX[0] - coverX[0], front: coverZ[1] - gapZ[1] };
    b.check("covers-gap", "The cover overlaps the shelf on every side of the gap that has shelf",
      lap.left >= 0.5 && lap.front >= 0.5 && coverX[1] >= gapX[1],
      `rests ${L(lap.left)} on the shelf left of the gap and ${L(lap.front)} in front of it; covers the ${L(P.gap.sliver)} sliver on the right`);
    for (const c of cuts)
      b.check(`cut-${c.id}-inside`, `The ${c.name.toLowerCase()} stays inside the cover, with wood left beyond it`,
        c.x[0] >= coverX[0] - 1e-9 && c.x[1] <= coverX[1] - 1 && c.z[1] <= coverZ[1] - 1,
        `${L(c.x[0] - coverX[0])} to ${L(c.x[1] - coverX[0])} from the left edge, ${L(c.z[0])} to ${L(c.z[1])} from the back`);
    const hoses = cuts.filter((c) => c.id.startsWith("hose")).sort((a, c) => a.x[0] - c.x[0]);
    const web = hoses[1].x[0] - hoses[0].x[1];
    b.check("hose-slots-apart", "At least 1″ of wood between the two hose slots, so the piece between them doesn't snap",
      web >= 1, `${L(web)} between them`);
    b.check("drain-fits-notch", "The drain fits its notch with room to slide",
      P.drainDiameter <= dn.width - 0.125, `drain ${L(P.drainDiameter)} across, ${L(dn.width)} of notch around it`);
    const drainBack = cuts[2].pipeAt[1] - P.drainDiameter / 2;
    b.check("slides-in", "It goes in in one piece: slid right onto the drain with its back edge in front of the hoses, then pushed back",
      drainBack - slide >= notchZ[0] - 1e-9 && hoseCentre + P.hoseDiameter / 2 + P.slideClear <= slide + 1e-9,
      `slides back ${L(slide)}; the drain's back starts ${L(drainBack - slide - coverZ[0])} from the back edge, the notch ${L(notchZ[0] - coverZ[0])}`);
    b.check("wood-between-cuts", "At least 1″ of wood between the hose slots and the drain notch",
      notchZ[0] - (coverZ[0] + hs.depth) >= 1, `${L(notchZ[0] - coverZ[0] - hs.depth)} between them`);

    // ---------- drawings ----------
    b.view({ id: "plan", title: "Plan", kind: "plan", look: "-y", cut: P.shelf.top + 3,
      caption: "From above: the cover in the back right corner, cut around the pipes.",
      dims: [
        // In plan a horizontal dimension's offset runs opposite to z: positive is behind the cabinet's back.
        { from: "cabinet-left.x1", to: "cabinet-right.x0", offset: -(D + 3) },
        { from: "cover.x0", to: "cover.x1", offset: wt + 2 },
        // the hose slots' centre lines, measured from the right edge as on site
        { from: coverX[1] - hs.fromRight.left, to: "cover.x1", offset: wt + 5 },
        { from: coverX[1] - hs.fromRight.right, to: "cover.x1", offset: wt + 8 },
        { from: cuts[1].x[0], to: cuts[1].x[1], offset: wt + 11, axis: "x" },   // a hose slot's width
        { from: "cover.x0", to: cuts[2].x[1], offset: -(s + 2) },     // the drain notch's depth
        { from: "cover.z0", to: "cover.z1", offset: W + 3 },
        { from: "cover.z0", to: cuts[0].z[1], offset: W + 6 },        // the hose slots' depth
        { from: "cover.z0", to: cuts[2].z[0], offset: coverX[0] - 3 },
        { from: cuts[2].z[0], to: cuts[2].z[1], offset: coverX[0] - 3, axis: "z" },   // the drain notch's width
      ] });
    // The cover alone, for marking out: every cut-out edge from the left edge across and from the back edge down,
    // as a tape hooked on the board reads them (each from one edge, so small errors do not add up).
    const fromLeft = (x: number) => ({ from: "cover.x0", to: x, axis: "x" as const });
    const fromBack = (z: number) => ({ from: "cover.z0", to: z, axis: "z" as const });
    const xMarks = [...new Set([...cuts.slice(0, 2).flatMap((c) => c.x)].map((x) => x))].sort((p, q) => p - q);
    const holeCentre = coverZ[0] + hs.depth - hs.width / 2;
    b.view({ id: "cover-marking", title: "Cover, for marking out", kind: "plan", look: "-y", parts: ["cover"], scale: 0.2,
      caption: `The cover from above, back edge at the top. Hose slots: drill a ${L(hs.width)} hole on each slot's centre line ${L(holeCentre - coverZ[0])} from the back edge, then saw in from the back edge to its sides. Drain notch: from the left edge, ${L(dn.depth)} deep.`,
      dims: [
        // across, from the left edge (positive offsets sit behind the back edge)
        ...xMarks.map((x, i) => ({ ...fromLeft(x), offset: 1.5 + 1.6 * i })),
        { from: "cover.x0", to: "cover.x1", offset: 1.5 + 1.6 * xMarks.length },
        { ...fromLeft(cuts[2].x[1]), offset: -(coverZ[1] + 1.5) },                     // the drain notch's depth
        // down, from the back edge (offsets are x: right of the board)
        { ...fromBack(holeCentre), offset: coverX[1] + 1.5 },                          // the hose holes' centres
        { ...fromBack(cuts[0].z[1]), offset: coverX[1] + 3.1 },
        { from: "cover.z0", to: "cover.z1", offset: coverX[1] + 4.7 },
        { ...fromBack(notchZ[0]), offset: coverX[0] - 1.5 },
        { ...fromBack(notchZ[1]), offset: coverX[0] - 3.1 },
      ] });
    b.view({ id: "front", title: "Front elevation", kind: "elevation", look: "-z",
      caption: "From the doors: the cover on the shelf, the pipes rising through it.",
      dims: [{ from: "cabinet-floor.y1", to: "cover.y0", offset: -3 }, { from: "cover.x0", to: "cover.x1", offset: H + 3 }] });
  },
});
