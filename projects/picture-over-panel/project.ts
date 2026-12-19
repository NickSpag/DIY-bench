// Picture over the electrical panel: a 48″ × 36″ picture hung so it covers the panel and lifts straight off when
// someone needs the breakers.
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
  picture: { width: 48, height: 36,
    depth: 1.5,                                     // inferred: its depth front to back
    standoff: 0.75 },                               // inferred: its back held off the wall (bumpers or a hollow back) to clear the panel's cover
  minCover: 1,                                      // the picture overlaps the panel by at least this on every side
  // A stool under the picture, right of the bar: 30″ to the seat, 43½″ to the top of its back.
  stool: { seat: 30, back: 43.5,
    fromRight: 14,                                  // about 14″ from the wall's right end, to the stool's near side (inferred: the side, not its centre)
    width: 16, depth: 16,                           // inferred: a usual counter stool's footprint
    backT: 1 },                                     // inferred: the back's thickness, for drawing
  barClear: 0.5,                                    // a picture hanging beside the corner bar stays this far right of it
};

const r16 = (x: number) => Math.round(x * 16) / 16;
const L = (x: number) => fmtLength(x, { marks: true });

export default defineProject({
  id: "picture-over-panel",
  title: "Picture over the electrical panel",
  units: "in",
  options: {
    align: {
      label: "Picture across the wall",
      choices: { between: "Centred between the corner bar and the wall's end", wall: "Centred on the wall", panel: "Centred on the panel" },
      default: "between",
    },
  },
  phases: [{ id: "p1", title: "Hang" }],
  materials: {},
  banding: {},
  hardware: {
    picture: { name: "Picture, 48″ × 36″", unit: "each" },
  },

  build(b, opt) {
    const W = P.wall.width, H = P.wall.height, wt = P.wallT;
    const pw = P.picture.width, ph = P.picture.height;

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
    // Across: centred between the corner bar and the wall's end (or as the option says), moved right if it would hang
    // beside the bar's shelves. Up and down: as high as it can go while still covering the panel's bottom edge, which
    // leaves the most air over the stool's back; the 5″ it is taller than the panel all goes above.
    const cx = opt.align === "between" ? (cornerW + W) / 2 : opt.align === "wall" ? W / 2 : P.panel.fromLeft + P.panel.width / 2;
    const picY: Range = [panelY[0] - P.minCover, panelY[0] - P.minCover + ph];
    const besideBar = picY[0] < cornerTop;
    const left = r16(Math.max(cx - pw / 2, besideBar ? cornerW + P.barClear : -Infinity));
    const picX: Range = [left, left + pw];
    b.hardware({ id: "picture", name: "Picture", item: "picture", qty: 1, phase: "p1", step: "p1-hang",
      box: box(picX, picY, span(P.picture.standoff, P.picture.depth)) });

    // The stool, pushed back until its back touches the picture's plane.
    const st = P.stool, stoolX: Range = [W - st.fromRight - st.width, W - st.fromRight];
    const stoolZ = P.picture.standoff + P.picture.depth;
    b.context({ id: "stool", name: "Stool", role: "fixture", color: "#3c4a57", box: box(stoolX, [0, st.seat], span(stoolZ, st.depth)) });
    b.context({ id: "stool-back", name: "Stool back", role: "fixture", color: "#3c4a57", label: false, box: box(stoolX, [st.seat, st.back], span(stoolZ, st.backT)) });

    // ---------- steps ----------
    b.step({ id: "p1-hang", phase: "p1", title: "Hang it",
      text: `Its left edge ${L(picX[0])} from the corner, its bottom edge ${L(picY[0])} off the floor and its top ${L(picY[1])}. Hang it so it lifts straight off: the panel has to stay reachable.` });

    // ---------- design rules ----------
    const cover = { left: P.panel.fromLeft - picX[0], right: picX[1] - panelX[1], bottom: panelY[0] - picY[0], top: picY[1] - panelY[1] };
    const least = Math.min(cover.left, cover.right, cover.bottom, cover.top);
    b.check("covers-panel", "The picture covers the electrical panel on every side", least >= P.minCover,
      `overlap left ${L(cover.left)}, right ${L(cover.right)}, bottom ${L(cover.bottom)}, top ${L(cover.top)}; at least ${L(P.minCover)} wanted`);
    b.check("clears-panel-cover", "The picture's back clears the panel's cover, so it hangs flat",
      P.picture.standoff >= P.panel.proud, `back ${L(P.picture.standoff)} off the wall, cover ${L(P.panel.proud)} proud`);
    b.check("clears-corner-bar", "The picture clears the corner bar and its shelves",
      !besideBar || picX[0] >= cornerW + P.barClear - 1e-9,
      `frame bottom ${L(picY[0])} (top shelf ${L(cornerTop)}); frame left edge ${L(picX[0])}, bar and shelves ${L(cornerW)} along the wall`);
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
        { from: "picture.y1", to: "ceiling.y0", offset: W + 10 },
        { from: "floor.y1", to: "corner-bar.y1", offset: -4 },
        { from: "floor.y1", to: "stool-back.y1", offset: -16 },
        { from: "corner-bar.y1", to: "bar-shelf-1.y1", offset: -4 },
        { from: "bar-shelf-1.y1", to: "bar-shelf-2.y1", offset: -4 },
      ] });
    b.view({ id: "section", title: "Section through the panel", kind: "section", look: "+x", cut: P.panel.fromLeft + P.panel.width / 2,
      caption: "Cut through the middle of the panel: the picture in front of it, the wall on the left.",
      dims: [
        { from: "wall.z1", to: "picture.z0", offset: picY[1] + 3 },
        { from: "picture.y0", to: "picture.y1", offset: 12 },
      ] });
    b.view({ id: "plan", title: "Plan", kind: "plan", look: "-y", cut: 30,
      caption: "Seen from above, cut 30″ up: the return wall, the corner bar and the panel.",
      dims: [{ from: "wall-left.z0", to: "wall-left.z1", offset: -8 }, { from: "wall-left.x1", to: "picture.x0", offset: 20 }] });
  },
});
