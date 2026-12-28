// Cut-outs: notches and holes through a panel's thickness, in its shape, the overlap check, the drawings and
// the cut list.
import { describe, expect, test } from "vitest";
import { box } from "../../core/model/index.ts";
import { faceShape, throughCutout, type Pt } from "../../core/cutouts.ts";
import { evaluate } from "../../core/evaluate.ts";
import { drawView } from "../../core/drawings/index.ts";
import { cutList } from "../../core/cutlist.ts";
import { mini } from "./helpers.ts";

/** The signed area of a polygon (positive counter-clockwise). */
const area = (pts: readonly Pt[]) => pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

// A 10 × 10 face lying flat (thickness along y): the face's axes are x and z.
const flat = box([0, 10], [0, 0.5], [0, 10]);

describe("faceShape", () => {
  test("no cut-outs: the face rectangle, counter-clockwise", () => {
    const s = faceShape(flat, "y", []);
    expect([s.a, s.b]).toEqual(["x", "z"]);
    expect(area(s.outer)).toBeCloseTo(100, 9);
    expect(s.holes).toEqual([]);
  });

  test("a notch from one edge is cut into the outline", () => {
    const s = faceShape(flat, "y", [{ id: "n", name: "Notch", box: box([0, 3], [0, 0.5], [4, 6]) }]);
    expect(s.problems).toEqual([]);
    expect(s.holes).toEqual([]);
    expect(area(s.outer)).toBeCloseTo(100 - 6, 9);
    expect(s.outer).toContainEqual([3, 4]);
    expect(s.outer).toContainEqual([3, 6]);
  });

  test("a slot from the back with a round inner end: a half circle as wide as the slot", () => {
    const s = faceShape(flat, "y", [{ id: "s", name: "Slot", box: box([4, 6], [0, 0.5], [0, 3]), round: "front" }]);
    expect(s.problems).toEqual([]);
    const removed = 2 * 2 + Math.PI * 1 * 1 / 2;   // a 2 × 2 rectangle and a half circle of radius 1
    expect(area(s.outer)).toBeCloseTo(100 - removed, 1);
    expect(Math.max(...s.outer.filter(([x]) => x > 4 && x < 6).map(([, z]) => z))).toBeCloseTo(3, 9);   // the round end reaches 3″ in
  });

  test("a cut-out touching no edge is a hole; a circle is round", () => {
    const s = faceShape(flat, "y", [
      { id: "h", name: "Hole", box: box([2, 4], [0, 0.5], [2, 4]) },
      { id: "c", name: "Round hole", box: box([6, 8], [0, 0.5], [6, 8]), circle: true },
    ]);
    expect(s.problems).toEqual([]);
    expect(s.holes).toHaveLength(2);
    expect(Math.abs(area(s.holes[0]))).toBeCloseTo(4, 9);
    expect(Math.abs(area(s.holes[1]))).toBeCloseTo(Math.PI, 1);
    expect(area(s.outer)).toBeCloseTo(100, 9);
  });

  test("cut-outs that cannot be made are reported and left out", () => {
    const s = faceShape(flat, "y", [
      { id: "corner", name: "Corner", box: box([0, 2], [0, 0.5], [0, 2]) },
      { id: "outside", name: "Outside", box: box([20, 22], [0, 0.5], [2, 4]) },
      { id: "side-round", name: "Round on a side", box: box([0, 3], [0, 0.5], [4, 6]), round: "back" },
      { id: "a", name: "A", box: box([4, 6], [0, 0.5], [4, 6]) },
      { id: "b", name: "B", box: box([5, 7], [0, 0.5], [5, 7]) },
      { id: "short", name: "Short", box: box([8, 9], [0, 0.5], [0, 0.25]), round: "front" },
    ]);
    expect(s.problems.map((p) => p.cutout)).toEqual(["corner", "outside", "side-round", "b", "short"]);
    expect(s.holes).toHaveLength(1);
  });

  test("cut-outs move with the part", () => {
    const moved = box([5, 15], [0, 0.5], [0, 10]);
    const s = faceShape(moved, "y", [{ id: "n", name: "Notch", box: box([0, 3], [0, 0.5], [4, 6]) }], flat);
    expect(s.outer).toContainEqual([8, 4]);
  });
});

test("throughCutout: something inside a cut-out's footprint passes through it", () => {
  const cuts = [{ id: "s", name: "Slot", box: box([4, 6], [0, 0.5], [0, 3]) }];
  expect(throughCutout(flat, "y", cuts, box([4.5, 5.5], [-10, 10], [1, 2]))).toBe(true);
  expect(throughCutout(flat, "y", cuts, box([3.5, 5.5], [-10, 10], [1, 2]))).toBe(false);
});

describe("a panel with cut-outs in a model", () => {
  const model = (cutouts: { id: string; name: string; box: ReturnType<typeof box>; round?: "front" }[]) => mini((b) => {
    b.context({ id: "pipe", name: "Pipe", role: "fixture", cylinder: { axis: "y", from: -5, to: 5, center: [5, 1.5], diameter: 1 } });
    b.panel({ id: "top", name: "Top", material: "ply", phase: "p1", step: "s1", box: box([0, 10], [0, 0.75], [0, 10]), grain: "x", cutouts });
  });

  test("a pipe through a slot is not an overlap; without the slot it is", () => {
    const withSlot = evaluate(model([{ id: "s", name: "Pipe slot", box: box([4, 6], [0, 0.75], [0, 3]), round: "front" }]));
    expect(withSlot.issues.filter((i) => i.code === "overlap" || i.code === "cutout")).toEqual([]);
    const without = evaluate(model([]));
    expect(without.issues.map((i) => i.code)).toContain("overlap");
  });

  test("a cut-out that cannot be made is a cutout error", () => {
    const r = evaluate(model([{ id: "c", name: "Corner", box: box([0, 6], [0, 0.75], [0, 3]) }]));
    expect(r.issues.find((i) => i.code === "cutout")?.message).toMatch(/top: cut-out "c" reaches two edges/);
  });

  test("the plan draws the true shape; the cut list names the cut-out", () => {
    const p = mini((b) => {
      b.panel({ id: "top", name: "Top", material: "ply", phase: "p1", step: "s1", box: box([0, 10], [0, 0.75], [0, 10]), grain: "x",
        cutouts: [{ id: "h", name: "Cable hole", box: box([4, 6], [0, 0.75], [4, 6]), circle: true }] });
      b.view({ id: "plan", title: "Plan", kind: "plan", look: "-y" });
    });
    const r = evaluate(p);
    const svg = drawView(r, "plan", { phase: "p1", display: "in" });
    expect(svg).toContain('fill-rule="evenodd"');
    expect((svg.match(/data-part="top"[^>]*d="([^"]*)"/)?.[1].match(/Z/g) ?? []).length).toBe(2);   // the outline and one hole
    expect(cutList(r).rows.find((row) => row.name === "Top")?.tags).toContain("cut-out: cable hole");
  });
});

test("a dimension between two numbers needs an axis", () => {
  const p = mini((b) => {
    b.panel({ id: "top", name: "Top", material: "ply", phase: "p1", step: "s1", box: box([0, 10], [0, 0.75], [0, 10]), grain: "x" });
    b.view({ id: "plan", title: "Plan", kind: "plan", look: "-y", dims: [{ from: 2, to: 4, offset: 3 }, { from: 2, to: 4, offset: 6, axis: "x" }] });
  });
  const r = evaluate(p);
  expect(r.issues.filter((i) => i.code === "unknown-ref").map((i) => i.message)).toEqual([expect.stringMatching(/dimension 1 measures between two numbers/)]);
  expect(drawView(r, "plan", { phase: "p1", display: "in" })).toContain(">2<");
});

test("a view can draw only some parts: one piece alone, for marking out", () => {
  const p = mini((b) => {
    b.panel({ id: "top", name: "Top", material: "ply", phase: "p1", step: "s1", box: box([0, 10], [0, 0.75], [0, 10]), grain: "x" });
    b.panel({ id: "side", name: "Side", material: "ply", phase: "p1", step: "s1", box: box([10, 10.75], [-5, 0], [0, 10]), grain: "z" });
    b.view({ id: "alone", title: "Top alone", kind: "plan", look: "-y", parts: ["top"] });
    b.view({ id: "typo", title: "Typo", kind: "plan", look: "-y", parts: ["tpo"] });
  });
  const r = evaluate(p);
  const svg = drawView(r, "alone", { phase: "p1", display: "in" });
  expect(svg).toContain('data-part="top"');
  expect(svg).not.toContain('data-part="side"');
  expect(r.issues.find((i) => i.code === "unknown-ref")?.message).toMatch(/view typo: parts names unknown part "tpo"/);
});
