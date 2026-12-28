// Under-sink shelf cover: a flat 13″ × 13″ piece laid on the shelf at the back right of the sink cabinet, covering
// the gap the plumbing comes up through. The pipes are already in, so each cut-out is a slot open to the back edge:
// the piece slides in from the front around them. Closed holes would mean taking the plumbing apart.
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
  clearance: 0.25,                                  // each slot is this much wider than its pipe, so the piece slides in easily
  // The pipes coming up through the gap, each from the cabinet floor to the sink. x across the cabinet, z from the
  // back, both to the pipe's centre; diameter is the outside of the pipe.
  pipes: [
    { id: "drain", name: "Drain", x: 23, z: 3, diameter: 1.875 },            // inferred: a 1½″ drain is 1⅞″ outside
    { id: "supply-hot", name: "Hot supply line", x: 19.5, z: 2, diameter: 0.5 },  // inferred: braided supply lines, about ½″
    { id: "supply-cold", name: "Cold supply line", x: 26.5, z: 2, diameter: 0.5 }, // inferred
  ],
};

const r16 = (x: number) => Math.round(x * 16) / 16;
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

    // ---------- the cover ----------
    // Tight to the back and the right side, so it covers the gap and the sliver, and lies on the shelf on the left
    // and in front of the gap.
    const s = P.cover.size;
    const coverX: Range = [W - s, W], coverZ: Range = [0, s];
    const coverY: Range = span(P.shelf.top, P.cover.t);
    for (const p of P.pipes)
      b.context({ id: `pipe-${p.id}`, name: p.name, role: "fixture", color: "#d8d8d2",
        cylinder: { axis: "y", from: 0, to: H, center: [p.x, p.z], diameter: p.diameter } });
    b.panel({ id: "cover", name: "Shelf cover", material: "ply", phase: "p1", step: "p1-cut",
      box: box(coverX, coverY, coverZ), grain: "x",
      joins: [...P.pipes.map((p) => ({ to: `pipe-${p.id}`, by: "notch" as const, note: "a slot from the back edge" })),
        { to: "shelf", by: "rests-on" as const }, { to: "shelf-sliver", by: "rests-on" as const }, { to: "shelf-front", by: "rests-on" as const }] });

    // Each slot: from the back edge, as wide as the pipe plus the clearance, to the far side of the pipe.
    const slots = P.pipes.map((p) => {
      const w = r16(p.diameter + 2 * P.clearance);
      return { ...p, w, fromLeft: r16(p.x - coverX[0] - w / 2), deep: r16(p.z - coverZ[0] + w / 2) };
    });

    // The slots, drawn as dashed outlines on the cover so the plan reads as a cutting template.
    for (const x of slots)
      b.context({ id: `slot-${x.id}`, name: `Slot for the ${x.name.toLowerCase()}`, role: "space", label: false,
        box: box([coverX[0] + x.fromLeft, coverX[0] + x.fromLeft + x.w], [coverY[1], coverY[1] + 0.01], [coverZ[0], coverZ[0] + x.deep]) });

    // ---------- steps ----------
    b.step({ id: "p1-cut", phase: "p1", title: "Cut the square and the slots",
      text: `Cut a ${L(s)} square. Mark the slots on the back edge, measuring from the left edge with the back edge toward you: ${slots.map((x) => `${x.name.toLowerCase()}, ${L(x.w)} wide starting ${L(x.fromLeft)} from the left, ${L(x.deep)} deep`).join("; ")}. Drill a hole the slot's width at the end of each slot, then saw in from the edge to it. Ease the edges and seal it, since it lives under a sink.` });
    b.step({ id: "p1-fit", phase: "p1", title: "Slide it in",
      text: "Slide it in from the front, back edge first, so the slots go around the pipes, and lay it on the shelf in the back right corner." });

    // ---------- design rules ----------
    const cover = { left: gapX[0] - coverX[0], right: coverX[1] - gapX[1], front: coverZ[1] - gapZ[1] };
    b.check("covers-gap", "The cover overlaps the shelf on every side of the gap that has shelf",
      cover.left >= 0.5 && cover.front >= 0.5 && coverX[1] >= gapX[1],
      `rests ${L(cover.left)} on the shelf left of the gap and ${L(cover.front)} in front of it; covers the ${L(P.gap.sliver)} sliver on the right`);
    for (const x of slots)
      b.check(`slot-${x.id}-inside`, `The ${x.name.toLowerCase()}'s slot stays inside the cover`,
        x.fromLeft >= 0.5 && x.fromLeft + x.w <= s - 0.5 && x.deep <= s - 1,
        `${L(x.w)} wide from ${L(x.fromLeft)} to ${L(x.fromLeft + x.w)} across a ${L(s)} cover, ${L(x.deep)} deep`);
    const sorted = [...slots].sort((a, c) => a.fromLeft - c.fromLeft);
    const webs = sorted.slice(1).map((x, i) => x.fromLeft - (sorted[i].fromLeft + sorted[i].w));
    b.check("slots-apart", "At least 1″ of wood between neighbouring slots, so the fingers between them don't snap",
      webs.every((w) => w >= 1), `between slots: ${webs.map(L).join(", ")}`);

    // ---------- drawings ----------
    b.view({ id: "plan", title: "Plan", kind: "plan", look: "-y", cut: P.shelf.top + 3,
      caption: "From above: the cover in the back right corner, the pipes through its slots.",
      dims: [
        // In plan a horizontal dimension's offset runs opposite to z: positive is behind the cabinet's back.
        { from: "cabinet-left.x1", to: "cabinet-right.x0", offset: -(D + 3) },
        { from: "cover.x0", to: "cover.x1", offset: wt + 2 },
        ...slots.flatMap((x, i) => [
          { from: "cover.x0", to: `slot-${x.id}.x0`, offset: wt + 5 + 3 * i },
          { from: `slot-${x.id}.x0`, to: `slot-${x.id}.x1`, offset: wt + 5 + 3 * i },
          { from: "cover.z0", to: `slot-${x.id}.z1`, offset: W + 6 + 3 * i },
        ]),
        { from: "cover.z0", to: "cover.z1", offset: W + 3 },
      ] });
    b.view({ id: "front", title: "Front elevation", kind: "elevation", look: "-z",
      caption: "From the doors: the cover on the shelf, the pipes rising through it.",
      dims: [{ from: "cabinet-floor.y1", to: "cover.y0", offset: -3 }, { from: "cover.x0", to: "cover.x1", offset: H + 3 }] });
  },
});
