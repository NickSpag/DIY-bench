// Picture over the electrical panel: a large picture hung on a French cleat so it covers the panel and
// lifts straight off when someone needs the breakers.
// Axes: x from the left corner (the face of the short return wall), facing the wall with the panel; y up from
// the floor; z out from that wall into the room. Inches.
// Values marked "inferred" are placeholders, not measurements: replace them and list them in notes.md.
import { defineProject, span, box, type Range } from "../../core/model/index.ts";
import { fmtLength } from "../../core/units.ts";

export const P = {
  wall: { width: 79, height: 95.5 },
  wallT: 4.5,                                       // inferred: for drawing only
  roomDepth: 48,                                    // inferred: how much floor to draw in front of the wall
  returnWall: 15.5,                                 // the wall on the left comes out 15½″
  panel: { fromLeft: 25.5, width: 15.5, height: 31,
    fromTop: 15,                                    // its top is 15″ below the ceiling
    proud: 0.5 },                                   // inferred: how far the cover stands off the wall
  cornerBar: { leg: 16, height: 36 },               // a triangular cabinet, 16″ along each wall
  // Two ½″ corner shelves on the walls above the bar, 11¼″ and 24″ above its top.
  barShelves: { t: 0.5, above: [11.25, 24],         // inferred: to each shelf's top surface
    leg: 16,                                        // inferred: the same triangle as the bar
    post: 0.75 },                                   // inferred: the metal frame's square posts, one at each corner of the triangle
  // Common large frame sizes, width × height, and how deep the frame is.
  pictures: { "24x36": [24, 36], "30x40": [30, 40], "36x48": [36, 48], "48x36": [48, 36] } as Record<string, [number, number]>,
  pictureDepth: 1.5,                                // inferred: a usual frame depth
  minCover: 1,                                      // the picture overlaps the panel by at least this on every side
  cleat: { t: 0.75, h: 1.75,                        // half of a 1×4 ripped at 45°: ¾″ thick, about 1¾″ tall
    fromTop: 1.5,                                   // inferred: the picture's cleat sits 1½″ below the frame's top
    inset: 2 },                                     // inferred: and stops 2″ short of each side
  // A stool under the picture, right of the bar: 30″ to the seat, 43½″ to the top of its back.
  stool: { seat: 30, back: 43.5,
    fromRight: 14,                                  // about 14″ from the wall's right end, to the stool's near side (inferred: the side, not its centre)
    width: 16, depth: 16,                           // inferred: a usual counter stool's footprint
    backT: 1 },                                     // inferred: the back's thickness, for drawing
  cleatClear: 0.25,                                 // the wall cleat's underside stays at least ¼″ above the panel
  spacerUp: 1,                                      // the bottom spacer sits 1″ above the frame's bottom edge, or lower to stay off the panel
  barClear: 0.5,                                    // a picture hanging beside the corner bar stays this far right of it
};

const r16 = (x: number) => Math.round(x * 16) / 16;
const L = (x: number) => fmtLength(x, { marks: true });

export default defineProject({
  id: "picture-over-panel",
  title: "Picture over the electrical panel",
  units: "in",
  options: {
    picture: {
      label: "Picture size",
      choices: { "24x36": "24″ × 36″", "30x40": "30″ × 40″", "36x48": "36″ × 48″", "48x36": "48″ × 36″, landscape" },
      default: "48x36",
    },
    align: {
      label: "Picture across the wall",
      choices: { between: "Centred between the corner bar and the wall's end", wall: "Centred on the wall", panel: "Centred on the panel" },
      default: "between",
    },
  },
  phases: [{ id: "p1", title: "Hang" }],
  materials: {
    "pine-cleat": { type: "board", name: "1×4 pine, ripped at 45° into two cleats", nominal: "1×4", thickness: 0.75, finish: "none" },
    "pine-1x2": { type: "board", name: "1×2 pine", nominal: "1×2", thickness: 0.75, width: 1.5, finish: "none" },
  },
  banding: {},
  hardware: {
    picture: { name: "Framed picture", unit: "each" },
    "wall-screw": { name: "2½″ wood screws, into studs (or toggle anchors where there is no stud)", unit: "each" },
    "short-screw": { name: "1″ wood screws, into the frame", unit: "each" },
  },

  build(b, opt) {
    const W = P.wall.width, H = P.wall.height, wt = P.wallT;
    const [pw, ph] = P.pictures[opt.picture];

    // ---------- the room ----------
    b.context({ id: "wall", name: "Wall with the panel", role: "wall", box: box([-wt, W], [0, H], [-wt, 0]) });
    b.context({ id: "wall-left", name: "Return wall", where: "left", role: "wall", box: box([-wt, 0], [0, H], [0, P.returnWall]) });
    b.context({ id: "floor", name: "Floor", role: "floor", box: box([-wt, W], [-1, 0], [-wt, P.roomDepth]) });
    b.context({ id: "ceiling", name: "Ceiling", role: "wall", box: box([-wt, W], [H, H + 1], [-wt, P.roomDepth]) });
    const panelX: Range = span(P.panel.fromLeft, P.panel.width);
    const panelY: Range = [H - P.panel.fromTop - P.panel.height, H - P.panel.fromTop];
    b.context({ id: "panel", name: "Electrical panel", role: "fixture", color: "#b9bec4", box: box(panelX, panelY, [0, P.panel.proud]) });
    const leg = P.cornerBar.leg;
    // The corner bar, a triangular cabinet in the left corner (inferred), and its two shelves on the walls above it.
    const barH = P.cornerBar.height, sl = P.barShelves.leg;
    b.context({ id: "corner-bar", name: "Corner bar", where: "left corner", role: "fixture", color: "#7a5c43",
      outline: { from: 0, to: barH, points: [[0, 0], [leg, 0], [0, leg]] } });
    P.barShelves.above.forEach((up, i) =>
      b.context({ id: `bar-shelf-${i + 1}`, name: "Shelf above the bar", where: `${up}″ above it`, role: "fixture", color: "#7a5c43", label: false,
        outline: { from: barH + up - P.barShelves.t, to: barH + up, points: [[0, 0], [sl, 0], [0, sl]] } }));
    // The shelves' metal frame: a post at each corner of the triangle, from the cabinet's top to the top shelf.
    const pp = P.barShelves.post, frameY: Range = [barH, barH + Math.max(...P.barShelves.above)];
    const posts: [string, Range, Range][] = [["back", [0, pp], [0, pp]], ["right", [sl - pp, sl], [0, pp]], ["front", [0, pp], [sl - pp, sl]]];
    for (const [where, x, z] of posts)
      b.context({ id: `bar-shelf-post-${where}`, name: "Shelf frame post", where, role: "fixture", color: "#2b2d30", label: false, box: box(x, frameY, z) });
    const cornerTop = frameY[1];                                    // the highest thing in the corner
    const cornerW = Math.max(leg, sl);                              // how far along the wall the corner's things reach

    // ---------- where the picture hangs ----------
    // Centred on the wall or on the panel across it, and on the panel up and down; raised if that would put the
    // wall cleat on the panel's cover, and moved right if it would hang down beside the corner bar.
    const cy = panelY[0] + P.panel.height / 2;
    const cx = opt.align === "between" ? (cornerW + W) / 2 : opt.align === "wall" ? W / 2 : P.panel.fromLeft + P.panel.width / 2;
    const stack = 2 * P.cleat.t;                                     // the two cleats nested: the frame's back sits this far off the wall
    const cleatBelowTop = P.cleat.fromTop + P.cleat.h;               // frame top to the wall cleat's underside
    const top = r16(Math.max(cy + ph / 2, panelY[1] + P.cleatClear + cleatBelowTop));
    const picY: Range = [top - ph, top];
    const besideBar = picY[0] < cornerTop;
    const left = r16(Math.max(cx - pw / 2, besideBar ? cornerW + P.barClear : -Infinity));
    const picX: Range = [left, left + pw];
    b.hardware({ id: "picture", name: `Framed picture, ${pw}″ × ${ph}″`, item: "picture", qty: 1, phase: "p1", step: "p1-hang",
      box: box(picX, picY, span(stack, P.pictureDepth)) });

    // The stool, pushed back until its back touches the frame.
    const st = P.stool, stoolX: Range = [W - st.fromRight - st.width, W - st.fromRight];
    const stoolZ = stack + P.pictureDepth;
    b.context({ id: "stool", name: "Stool", role: "fixture", color: "#3c4a57", box: box(stoolX, [0, st.seat], span(stoolZ, st.depth)) });
    b.context({ id: "stool-back", name: "Stool back", role: "fixture", color: "#3c4a57", label: false, box: box(stoolX, [st.seat, st.back], span(stoolZ, st.backT)) });

    // ---------- the French cleat and the bottom spacer ----------
    const cleatX: Range = [picX[0] + P.cleat.inset, picX[1] - P.cleat.inset];
    const cleatY: Range = [top - cleatBelowTop, top - P.cleat.fromTop];
    b.board({ id: "wall-cleat", name: "Wall cleat", material: "pine-cleat", phase: "p1", step: "p1-wall-cleat",
      box: box(cleatX, cleatY, [0, P.cleat.t]), exposure: "hidden",
      notes: "Long edge against the wall, 45° edge on top sloping down toward the wall: it makes a hook the picture's cleat drops into." });
    b.board({ id: "picture-cleat", name: "Picture cleat", material: "pine-cleat", phase: "p1", step: "p1-picture",
      box: box(cleatX, cleatY, [P.cleat.t, stack]), exposure: "hidden",
      joins: [{ to: "wall-cleat", by: "rests-on", note: "the 45° bevels hook together" }],
      notes: "Long edge against the frame, 45° edge at the bottom sloping up toward the frame, screwed to the frame's back." });
    const spacerY: Range = span(Math.min(picY[0] + P.spacerUp, panelY[0] - P.cleat.t), P.cleat.t);
    b.board({ id: "bottom-spacer", name: "Bottom spacer", material: "pine-1x2", phase: "p1", step: "p1-picture",
      box: box(cleatX, spacerY, [0, stack]), exposure: "hidden",
      notes: "Holds the frame's bottom the same distance off the wall as the cleats hold its top, so it hangs plumb." });
    b.hardware({ id: "wall-screws", name: "Wall screws", item: "wall-screw", qty: 3, phase: "p1", step: "p1-wall-cleat" });
    b.hardware({ id: "frame-screws", name: "Frame screws", item: "short-screw", qty: 6, phase: "p1", step: "p1-picture" });

    // ---------- steps ----------
    b.step({ id: "p1-wall-cleat", phase: "p1", title: "Rip the cleats and fix the wall cleat",
      text: `Rip a 1×4 down the middle with the blade at 45°. Find the studs above the panel. Screw one cleat to the wall, level, long edge against the wall and the 45° edge on top sloping down toward it, with its top edge ${L(cleatY[1])} off the floor, into every stud it crosses. Use a toggle anchor where it crosses none.` });
    b.step({ id: "p1-picture", phase: "p1", title: "Cleat and spacer on the frame",
      text: `On the frame's back, screw the other cleat with its 45° edge at the bottom sloping up toward the frame, its top edge ${L(P.cleat.fromTop)} below the frame's top and ${L(P.cleat.inset)} in from each side. Glue and screw the 1×2 spacer on edge ${L(P.spacerUp)} above the bottom edge.` });
    b.step({ id: "p1-hang", phase: "p1", title: "Hang it",
      text: "Lower the frame so its cleat hooks over the wall cleat. To reach the breakers, lift it up and off." });

    // ---------- design rules ----------
    const cover = { left: P.panel.fromLeft - picX[0], right: picX[1] - panelX[1], bottom: panelY[0] - picY[0], top: picY[1] - panelY[1] };
    const least = Math.min(cover.left, cover.right, cover.bottom, cover.top);
    b.check("covers-panel", "The picture covers the electrical panel on every side", least >= P.minCover,
      `overlap left ${L(cover.left)}, right ${L(cover.right)}, bottom ${L(cover.bottom)}, top ${L(cover.top)}; at least ${L(P.minCover)} wanted`);
    b.check("cleat-above-panel", "The wall cleat is screwed to the wall above the panel, not through its cover",
      cleatY[0] >= panelY[1] + P.cleatClear - 1e-9, `cleat underside ${L(cleatY[0])}, panel top ${L(panelY[1])}`);
    b.check("clears-panel-cover", "The picture's back clears the panel's cover, so it hangs flat and lifts off",
      stack - P.panel.proud >= 0.5, `frame back ${L(stack)} off the wall, cover ${L(P.panel.proud)} proud: ${L(stack - P.panel.proud)} clear`);
    b.check("spacer-below-panel", "The bottom spacer bears on the wall below the panel, not on its cover",
      spacerY[1] <= panelY[0], `spacer top ${L(spacerY[1])}, panel bottom ${L(panelY[0])}`);
    b.check("clears-corner-bar", "The picture clears the corner bar and its shelves",
      !besideBar || picX[0] >= cornerW + P.barClear - 1e-9,
      `frame bottom ${L(picY[0])} (top shelf ${L(cornerTop)}); frame left edge ${L(picX[0])}, bar and shelves ${L(cornerW)} along the wall`);
    b.check("spacer-on-frame", "The bottom spacer is on the frame",
      spacerY[0] >= picY[0], `spacer bottom ${L(spacerY[0])}, frame bottom ${L(picY[0])}`);
    b.check("stool-below-picture", "The stool's back stays below the picture, rather than covering its bottom edge",
      st.back <= picY[0], `stool back ${L(st.back)} tall, frame bottom ${L(picY[0])} off the floor`);
    b.check("on-the-wall", "The picture fits between the corner and the ceiling",
      picX[0] >= 0 && picX[1] <= W && picY[1] <= H, `frame ${L(picX[0])} to ${L(picX[1])} across a ${L(W)} wall, top ${L(picY[1])} under a ${L(H)} ceiling`);

    // ---------- drawings ----------
    b.view({ id: "front", title: "Elevation", kind: "elevation", look: "-z",
      caption: "The wall with the panel, from the room. The picture is drawn over the panel.",
      dims: [
        { from: "wall-left.x1", to: "wall.x1", offset: -6 },
        { from: "wall-left.x1", to: "panel.x0", offset: H + 3 },
        { from: "panel.x0", to: "panel.x1", offset: H + 3 },
        { from: "wall-left.x1", to: "picture.x0", offset: H + 8 },
        { from: "picture.x0", to: "picture.x1", offset: H + 8 },
        { from: "floor.y1", to: "panel.y0", offset: W + 4 },
        { from: "panel.y0", to: "panel.y1", offset: W + 4 },
        { from: "floor.y1", to: "picture.y0", offset: W + 10 },
        { from: "picture.y0", to: "picture.y1", offset: W + 10 },
        { from: "floor.y1", to: "picture.y1", offset: W + 16 },
        { from: "floor.y1", to: "wall-cleat.y1", offset: -10 },
        { from: "floor.y1", to: "corner-bar.y1", offset: -4 },
        { from: "floor.y1", to: "stool-back.y1", offset: -16 },
        { from: "corner-bar.y1", to: "bar-shelf-1.y1", offset: -4 },
        { from: "bar-shelf-1.y1", to: "bar-shelf-2.y1", offset: -4 },
      ] });
    b.view({ id: "section", title: "Section through the panel", kind: "section", look: "+x", cut: P.panel.fromLeft + P.panel.width / 2,
      caption: "Cut through the middle of the panel: the cleats at the top, the spacer at the bottom, the wall on the left.",
      dims: [
        { from: "wall.z1", to: "picture.z0", offset: picY[1] + 3 },
        { from: "picture.y0", to: "picture.y1", offset: 12 },
      ] });
    b.view({ id: "plan", title: "Plan", kind: "plan", look: "-y", cut: 30,
      caption: "Seen from above, cut 30″ up: the return wall, the corner bar and the panel.",
      dims: [{ from: "wall-left.z0", to: "wall-left.z1", offset: -8 }, { from: "wall-left.x1", to: "picture.x0", offset: 20 }] });
  },
});
