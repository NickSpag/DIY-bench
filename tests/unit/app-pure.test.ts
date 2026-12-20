// The app's pure helpers: source-map decoding, the highlight stylesheet, selection toggling,
// the viewer state for the agent, and the URL reader.
import { describe, expect, test } from "vitest";
import closet from "../../projects/closet-built-in/project.ts";
import { evaluate } from "../../core/evaluate.ts";
import { viewerState } from "../../core/viewer.ts";
import { decodeMappings, lookup } from "../../app/srcmap.ts";
import { highlightCss } from "../../app/highlight-css.ts";
import { toggleIds } from "../../app/store-pure.ts";
import { readUrl } from "../../app/url-read.ts";
import { placeBeside } from "../../app/place.ts";

test("source maps: VLQ mappings decode, and lookup takes the nearest segment at or before the column", () => {
  // line 1: col 0 → src 0:0; line 2: col 0 → src 1:0, col 2 → src 1:2 ("AACA,EAAE")
  const map = decodeMappings("AAAA;AACA,EAAE");
  expect(map).toEqual([[[0, 0, 0]], [[0, 1, 0], [2, 1, 2]]]);
  expect(lookup(map, 2, 1)).toEqual({ line: 2, col: 1 });
  expect(lookup(map, 2, 5)).toEqual({ line: 2, col: 3 });
  expect(lookup(map, 9, 1)).toBeNull();
  // negative deltas and multi-digit values: "gBAAgB" is genCol 16, src 0, line 0, col 16
  expect(decodeMappings("gBAAgB")[0][0]).toEqual([16, 0, 16]);
  expect(decodeMappings("AAAA,DAAD")[0]).toEqual([[-1, 0, -1], [0, 0, 0]]);
});

test("highlight stylesheet: one --hl rule per selected id, quotes escaped", () => {
  const css = highlightCss(["partition-left", 'odd"id'], []);
  expect(css).toContain('[data-part~="partition-left"] { --hl: var(--hl-select);');
  expect(css).toContain('[data-part~="odd\\"id"]');
  expect(highlightCss([], [])).toBe("");
});

test("shift-click toggling: adds missing ids, removes them when all are already selected", () => {
  expect(toggleIds(["a"], ["b"])).toEqual(["a", "b"]);
  expect(toggleIds(["a", "b"], ["b"])).toEqual(["a"]);
  expect(toggleIds(["a"], ["a", "b"])).toEqual(["a", "b"]);
  expect(toggleIds(["a", "b"], ["a", "b"])).toEqual([]);
});

test("viewer state: selected parts carry a display size, their box at the phase and src", () => {
  const r = evaluate(closet, { top: "1" });
  const st = viewerState(r, { phase: "p2", step: null, drawingView: "front", selected: ["center-shelf-adj-3", "nope"], display: "in", modelError: null }, new Date(0));
  expect(st).toMatchObject({ version: 1, project: "closet-built-in", title: "Closet Built-In", phase: "p2", viewTitle: "Front elevation", issues: { errors: 0, warnings: 0 } });
  expect(st.selected).toHaveLength(1);
  expect(st.selected[0]).toMatchObject({ id: "center-shelf-adj-3", size: "22⁷⁄₁₆ × 22½ × 23/32", material: "ply-pre" });
  expect(st.selected[0].box?.y[0]).toBe(59.625);
  expect(st.selected[0].src).toMatch(/^projects\/closet-built-in\/project\.ts:\d+$/);
  const mm = viewerState(r, { phase: "p1", step: null, drawingView: "front", selected: ["partition-left"], display: "mm", modelError: "x" });
  expect(mm.selected[0].size).toBe("2133.5 × 590.5 × 18.5");
  expect(mm.modelError).toBe("x");
});

test("URL state: options, phase, step, view and tab", () => {
  expect(readUrl("?project=closet-built-in&opt.top=0.75&phase=p1&step=p1-stand&view=plan&tab=sheets")).toEqual({
    project: "closet-built-in", config: { top: "0.75" }, phase: "p1", step: "p1-stand", view: "plan", tab: "sheets",
  });
  expect(readUrl("")).toEqual({ config: {} });
});

describe("placeBeside: the selection card goes beside the part, never over it", () => {
  const view = { width: 500, height: 800 }, card = { w: 200, h: 100 };
  test("to the right when it fits, centred on the part up and down", () => {
    expect(placeBeside({ x0: 50, x1: 150, y0: 300, y1: 500 }, card, view, 12, 8)).toEqual([162, 350]);
  });
  test("to the left when the right is too narrow", () => {
    expect(placeBeside({ x0: 300, x1: 420, y0: 300, y1: 500 }, card, view, 12, 8)).toEqual([88, 350]);
  });
  test("below when neither side fits, then above", () => {
    expect(placeBeside({ x0: 100, x1: 400, y0: 100, y1: 300 }, card, view, 12, 8)).toEqual([150, 312]);
    expect(placeBeside({ x0: 100, x1: 400, y0: 500, y1: 750 }, card, view, 12, 8)).toEqual([150, 388]);
  });
  test("kept inside the view: a part at the top edge does not push the card off it", () => {
    expect(placeBeside({ x0: 50, x1: 150, y0: 0, y1: 40 }, card, view, 12, 8)).toEqual([162, 8]);
  });
  test("a part filling the view: the card goes on the side with the most room, inside the view", () => {
    const [x, y] = placeBeside({ x0: 10, x1: 480, y0: 10, y1: 760 }, card, view, 12, 8);
    expect(x).toBeGreaterThanOrEqual(8); expect(x + card.w).toBeLessThanOrEqual(view.width - 8);
    expect(y).toBeGreaterThanOrEqual(8); expect(y + card.h).toBeLessThanOrEqual(view.height - 8);
  });
});
