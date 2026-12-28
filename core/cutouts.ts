// Cut-outs in a panel or board: notches open to an edge and holes inside it, through the full thickness.
// faceShape turns a part's face rectangle and its cut-outs into an outline with holes, in world coordinates on
// the face's two axes, for the 3D view and the drawings; throughCutout tells the overlap check that something
// passing through a cut-out does not collide with the part. Pure functions; no DOM, no Node.
import type { Axis, Box, Cutout, Face, Range } from "./model/types.ts";
import { AXES, FACE_AXIS, FACE_SIDE } from "./geometry.ts";

export type Pt = readonly [number, number];
export type FaceShape = {
  a: Axis; b: Axis; // the face's axes, in x, y, z order; points are (a, b)
  outer: Pt[]; // counter-clockwise in (a, b), with the notches cut into it
  holes: Pt[][];
  problems: { cutout: string; message: string }[]; // cut-outs that could not be made; they are left out of the shape
};

const EPS = 1e-6;
const ARC = 16; // segments in a half circle

/** The two axes of a face across the thickness axis, in x, y, z order. */
export const faceAxes = (t: Axis): [Axis, Axis] => AXES.filter((x) => x !== t) as [Axis, Axis];

/** A cut-out's rectangle on the face, moved by the part's offset from where it was declared. */
function rectOf(c: Cutout, a: Axis, b: Axis, off: Record<Axis, number>): { a: Range; b: Range } {
  return { a: [c.box[a][0] + off[a], c.box[a][1] + off[a]], b: [c.box[b][0] + off[b], c.box[b][1] + off[b]] };
}

/** Points of a half circle from `from` to `to` (both on a line through `center`), bulging toward `apex`. */
function halfCircle(center: Pt, from: Pt, apex: Pt): Pt[] {
  const r = Math.hypot(from[0] - center[0], from[1] - center[1]);
  const u = [(from[0] - center[0]) / r, (from[1] - center[1]) / r];
  const n = [(apex[0] - center[0]) / r, (apex[1] - center[1]) / r];
  const pts: Pt[] = [];
  for (let k = 0; k <= ARC; k++) {
    const th = (Math.PI * k) / ARC;   // 0 at `from`, π/2 at the apex, π at the far side
    pts.push([center[0] + r * (Math.cos(th) * u[0] + Math.sin(th) * n[0]), center[1] + r * (Math.cos(th) * u[1] + Math.sin(th) * n[1])]);
  }
  return pts;
}

/** A closed polygon for a hole: a rectangle, one end rounded, or a circle. Counter-clockwise. */
function holePolygon(c: Cutout, ra: Range, rb: Range, a: Axis, b: Axis): Pt[] {
  if (c.circle) {
    const cx = (ra[0] + ra[1]) / 2, cy = (rb[0] + rb[1]) / 2, r = (ra[1] - ra[0]) / 2;
    return Array.from({ length: 2 * ARC }, (_, k) => [cx + r * Math.cos((Math.PI * k) / ARC), cy + r * Math.sin((Math.PI * k) / ARC)] as const);
  }
  const corners: Pt[] = [[ra[0], rb[0]], [ra[1], rb[0]], [ra[1], rb[1]], [ra[0], rb[1]]];
  if (!c.round) return corners;
  // Replace the rounded side with a half circle as wide as the cut-out.
  const ax = FACE_AXIS[c.round], side = FACE_SIDE[c.round];
  if (ax === a) {
    const w = rb[1] - rb[0], x = side ? ra[1] : ra[0], cxr = x + (side ? -w / 2 : w / 2), cy = (rb[0] + rb[1]) / 2;
    const arc = halfCircle([cxr, cy], [cxr, side ? rb[0] : rb[1]], [x, cy]);
    return side ? [[ra[0], rb[0]], ...arc, [ra[0], rb[1]]] : [[ra[1], rb[1]], ...arc, [ra[1], rb[0]]];
  }
  const w = ra[1] - ra[0], y = side ? rb[1] : rb[0], cyr = y + (side ? -w / 2 : w / 2), cx = (ra[0] + ra[1]) / 2;
  const arc = halfCircle([cx, cyr], [side ? ra[1] : ra[0], cyr], [cx, y]);
  return side ? [[ra[0], rb[0]], [ra[1], rb[0]], ...arc] : [[ra[1], rb[1]], [ra[0], rb[1]], ...arc];
}

/**
 * The outline of a part's face with its cut-outs. `box` is where the part is now; `declared` is the box its
 * cut-outs were given against (they move with the part). A cut-out reaching one edge is a notch in the outline,
 * one reaching none is a hole; one reaching two edges, lying outside the face, overlapping another or rounded on
 * a side that is not its inner end is reported in `problems` and left out.
 */
export function faceShape(box: Box, tAxis: Axis, cutouts: readonly Cutout[], declared: Box = box): FaceShape {
  const [a, b] = faceAxes(tAxis);
  const off = { x: box.x[0] - declared.x[0], y: box.y[0] - declared.y[0], z: box.z[0] - declared.z[0] } as Record<Axis, number>;
  const A = box[a], B = box[b];
  const problems: FaceShape["problems"] = [];
  const holes: Pt[][] = [];
  // Notches per edge, as (from, to) along the edge in the direction of travel and depth in from it.
  type Notch = { s0: number; s1: number; d: number; round: boolean };
  const edges: Record<"b0" | "a1" | "b1" | "a0", Notch[]> = { b0: [], a1: [], b1: [], a0: [] };
  const kept: { id: string; ra: Range; rb: Range }[] = [];

  for (const c of cutouts) {
    const { a: ra, b: rb } = rectOf(c, a, b, off);
    const name = `cut-out "${c.id}"`;
    if (!(ra[0] < ra[1] && rb[0] < rb[1])) { problems.push({ cutout: c.id, message: `${name} has a range with from ≥ to` }); continue; }
    if (ra[1] <= A[0] + EPS || ra[0] >= A[1] - EPS || rb[1] <= B[0] + EPS || rb[0] >= B[1] - EPS) {
      problems.push({ cutout: c.id, message: `${name} lies outside the part's face` }); continue;
    }
    if (c.round && FACE_AXIS[c.round] === tAxis) { problems.push({ cutout: c.id, message: `${name} is rounded on the ${c.round}, a broad face; round an end across the face` }); continue; }
    if (c.circle && Math.abs((ra[1] - ra[0]) - (rb[1] - rb[0])) > EPS) { problems.push({ cutout: c.id, message: `${name} is a circle but not square on the face` }); continue; }
    const touches = { a0: ra[0] <= A[0] + EPS, a1: ra[1] >= A[1] - EPS, b0: rb[0] <= B[0] + EPS, b1: rb[1] >= B[1] - EPS };
    const n = Object.values(touches).filter(Boolean).length;
    if (n >= 2) { problems.push({ cutout: c.id, message: `${name} reaches two edges; a cut-out can be a notch from one edge or a hole, not a corner or a cut right across` }); continue; }
    const clash = kept.find((k) => Math.min(k.ra[1], ra[1]) - Math.max(k.ra[0], ra[0]) > EPS && Math.min(k.rb[1], rb[1]) - Math.max(k.rb[0], rb[0]) > EPS);
    if (clash) { problems.push({ cutout: c.id, message: `${name} overlaps cut-out "${clash.id}"` }); continue; }
    if (c.round) {
      // A round end is a half circle as wide as the cut-out, so the cut-out must be at least half its width long.
      const along = FACE_AXIS[c.round] === a ? ra : rb, across = FACE_AXIS[c.round] === a ? rb : ra;
      if (along[1] - along[0] < (across[1] - across[0]) / 2 - EPS) { problems.push({ cutout: c.id, message: `${name} is too short for its round end: it must be at least half as long as it is wide` }); continue; }
    }
    if (n === 0) { holes.push(holePolygon(c, ra, rb, a, b)); kept.push({ id: c.id, ra, rb }); continue; }
    if (c.circle) { problems.push({ cutout: c.id, message: `${name} is a circle reaching an edge; make it a notch with a round end` }); continue; }
    const edge = (Object.keys(touches) as (keyof typeof touches)[]).find((k) => touches[k]) as keyof typeof touches;
    // The inner end is the side opposite the edge it opens from.
    const inner: Face | undefined = c.round;
    const innerOk = !inner || (FACE_AXIS[inner] === (edge[0] === "a" ? a : b) && FACE_SIDE[inner] === (edge[1] === "0" ? 1 : 0));
    if (!innerOk) { problems.push({ cutout: c.id, message: `${name} opens from an edge, so only its inner end can be round` }); continue; }
    const round = !!inner;
    // Travel: b0 runs a up, a1 runs b up, b1 runs a down, a0 runs b down (counter-clockwise).
    if (edge === "b0") edges.b0.push({ s0: ra[0] - A[0], s1: ra[1] - A[0], d: rb[1] - B[0], round });
    if (edge === "a1") edges.a1.push({ s0: rb[0] - B[0], s1: rb[1] - B[0], d: A[1] - ra[0], round });
    if (edge === "b1") edges.b1.push({ s0: A[1] - ra[1], s1: A[1] - ra[0], d: B[1] - rb[0], round });
    if (edge === "a0") edges.a0.push({ s0: B[1] - rb[1], s1: B[1] - rb[0], d: ra[1] - A[0], round });
    kept.push({ id: c.id, ra, rb });
  }

  // Walk the rectangle counter-clockwise, cutting each notch in as it comes.
  const frames = [
    { key: "b0" as const, p0: [A[0], B[0]] as Pt, u: [1, 0] as Pt, n: [0, 1] as Pt },
    { key: "a1" as const, p0: [A[1], B[0]] as Pt, u: [0, 1] as Pt, n: [-1, 0] as Pt },
    { key: "b1" as const, p0: [A[1], B[1]] as Pt, u: [-1, 0] as Pt, n: [0, -1] as Pt },
    { key: "a0" as const, p0: [A[0], B[1]] as Pt, u: [0, -1] as Pt, n: [1, 0] as Pt },
  ];
  const outer: Pt[] = [];
  for (const f of frames) {
    const at = (s: number, d: number): Pt => [f.p0[0] + s * f.u[0] + d * f.n[0], f.p0[1] + s * f.u[1] + d * f.n[1]];
    outer.push(f.p0);
    for (const nt of [...edges[f.key]].sort((x, y) => x.s0 - y.s0)) {
      outer.push(at(nt.s0, 0));
      if (nt.round) {
        const r = (nt.s1 - nt.s0) / 2, mid = (nt.s0 + nt.s1) / 2;
        outer.push(...halfCircle(at(mid, nt.d - r), at(nt.s0, nt.d - r), at(mid, nt.d)));
      } else {
        outer.push(at(nt.s0, nt.d), at(nt.s1, nt.d));
      }
      outer.push(at(nt.s1, 0));
    }
  }
  return { a, b, outer, holes, problems };
}

/**
 * True when `other` passes through one of the part's cut-outs: its footprint on the face lies inside the
 * cut-out's rectangle. Used by the overlap check, so a pipe through a notch is not a collision.
 */
export function throughCutout(box: Box, tAxis: Axis, cutouts: readonly Cutout[], other: Box, declared: Box = box): boolean {
  const [a, b] = faceAxes(tAxis);
  const off = { x: box.x[0] - declared.x[0], y: box.y[0] - declared.y[0], z: box.z[0] - declared.z[0] } as Record<Axis, number>;
  return cutouts.some((c) => {
    const { a: ra, b: rb } = rectOf(c, a, b, off);
    return other[a][0] >= ra[0] - EPS && other[a][1] <= ra[1] + EPS && other[b][0] >= rb[0] - EPS && other[b][1] <= rb[1] + EPS;
  });
}
