import { describe, expect, test } from "vitest";
import closet from "../../projects/closet-built-in/project.ts";
import { evaluate } from "../../core/evaluate.ts";
import { planBoards, shoppingList, suggestBoards, useOwnedBoards } from "../../core/shopping.ts";
import { box } from "../../core/model/index.ts";
import { mini, SHEET } from "./helpers.ts";
import { shoppingText } from "../../core/export/text.ts";

describe.each(["1", "0.75"])("closet shopping list, top=%s", (top) => {
  const s = shoppingList(evaluate(closet, { top }));

  test("sheets to buy and owned pieces used", () => {
    expect(s.sheets.map((x) => [x.material, x.stock, x.count])).toEqual([
      ["ply-pre", "4x8", 1], ["ply-pre", "2x4", 2], ["ply-half", "4x8", 1], ["ply-quarter", "2x4", 2],
    ]);
    expect(s.owned.map((x) => [x.material, x.stock, x.used])).toEqual([["ply-raw", "owned-56x48", 1]]);
  });

  test("banding with 10% waste, hardware, no costs", () => {
    expect(s.banding[0].withWaste).toBeCloseTo(257.875 * 1.1, 9);
    expect(s.hardware.map((h) => [h.item, h.qty])).toEqual([["rod", 3], ["rod-socket", 3], ["shelf-pin", 12], ["hamper", 1], ["slide-21", 4], ["pull", 4]]);
    expect(s.total).toBeUndefined();
  });

  test("board totals; no suggestions without stock lengths", () => {
    const pine = s.boards.find((b) => b.material === "pine-1x4");
    expect(pine?.pieces).toBe(8);
    expect(pine?.totalLength).toBeCloseTo(6 * 10.5 + 22.5625 + 6, 9);
    expect(pine?.suggested).toEqual([]);
  });
});

test("suggestBoards: first-fit decreasing, then each board shortened to the shortest stock length that holds it", () => {
  expect(suggestBoards([50, 40, 30, 20], [96, 120], 0.125)).toEqual([{ length: 96, count: 1 }, { length: 120, count: 1 }]);
  expect(suggestBoards([10, 10, 10], [96], 0.125)).toEqual([{ length: 96, count: 1 }]);
  expect(suggestBoards([130], [96, 120], 0.125)).toEqual([{ length: 130, count: 1 }]);
  expect(suggestBoards([], [96], 0.125)).toEqual([]);
});

test("planBoards: owned boards first with their cuts by part, then boards to buy, shortened to fit", () => {
  const cuts = [{ id: "post-1", name: "Post", l: 95 }, { id: "post-2", name: "Post", l: 95 }, { id: "tie", name: "Tie", l: 40 }];
  expect(planBoards(cuts, [100, 30], [96, 120], 0.125)).toEqual([
    { length: 100, owned: true, cuts: [{ id: "post-1", name: "Post", l: 95 }] },
    { length: 96, owned: false, cuts: [{ id: "post-2", name: "Post", l: 95 }] },
    { length: 96, owned: false, cuts: [{ id: "tie", name: "Tie", l: 40 }] },
  ]);
  expect(planBoards(cuts, [], [], 0.125)).toEqual([]);
});

test("end trim: a board must hold its pieces plus the trim, so a 95⅞″ post needs a 10 ft board", () => {
  expect(suggestBoards([95.875, 95.875, 69], [96, 120], 0.125, 1)).toEqual([{ length: 96, count: 1 }, { length: 120, count: 2 }]);
  expect(suggestBoards([95.875], [96, 120], 0.125)).toEqual([{ length: 96, count: 1 }]);   // no trim: the 8 ft board holds it
  expect(suggestBoards([130], [96, 120], 0.125, 1)).toEqual([{ length: 131, count: 1 }]);   // longer than any stock: its own length plus the trim
  const cuts = [{ id: "post", name: "Post", l: 95.875 }, { id: "beam", name: "Beam", l: 69 }];
  expect(planBoards(cuts, [], [96, 120], 0.125, 1).map((b) => [b.length, b.cuts.map((c) => c.id)])).toEqual([[120, ["post"]], [96, ["beam"]]]);
  expect(useOwnedBoards([95.875], [96], 0.125, 1).rest).toEqual([95.875]);   // an owned 96″ board is too short once trimmed
});

test("useOwnedBoards: longest piece first, each into the owned board with the least room that holds it", () => {
  const { fromOwned, rest } = useOwnedBoards([95.875, 95.875, 72, 72, 46, 46], [52, 52, 68, 88, 120], 0.125);
  expect(fromOwned).toEqual([{ length: 120, cuts: [95.875] }, { length: 88, cuts: [72] }, { length: 52, cuts: [46] }, { length: 52, cuts: [46] }]);
  expect(rest).toEqual([95.875, 72]);
  expect(useOwnedBoards([40, 40], [81], 0.125).fromOwned).toEqual([{ length: 81, cuts: [40, 40] }]);
  expect(useOwnedBoards([40, 40], [80], 0.125).rest).toEqual([40]);
});

test("costs add up when stock and hardware have them", () => {
  const p = mini((b) => {
    b.panel({ id: "a", name: "A", material: "ply", phase: "p1", step: "s1", box: box([0, 90], [0, 40], [0, 0.75]), grain: "x" });
    b.hardware({ id: "pins", name: "Pins", item: "pin", qty: 4, phase: "p1", step: "s1" });
  }, {
    materials: { ply: { ...SHEET, stock: [{ id: "4x8", length: 96, width: 48, buy: true, cost: 80 }] } },
    hardware: { pin: { name: "Shelf pins", unit: "each", cost: 0.25 } },
  });
  const s = shoppingList(evaluate(p));
  expect(s.sheets).toEqual([{ material: "ply", materialName: "¾ ply", stock: "4x8", count: 1, cost: 80 }]);
  expect(s.total).toBe(81);
});

test("owned hardware is marked owned, has no cost, and is listed under ALREADY HAVE in the text", () => {
  const p = mini((b) => {
    b.hardware({ id: "pins", name: "Pins", item: "pin", qty: 4, phase: "p1", step: "s1" });
    b.hardware({ id: "lift", name: "Lift", item: "lift", qty: 1, phase: "p1", step: "s1" });
  }, {
    hardware: { pin: { name: "Shelf pins", unit: "each", cost: 0.25 }, lift: { name: "Ceiling lift", unit: "each", cost: 200, owned: true } },
  });
  const r = evaluate(p);
  const s = shoppingList(r);
  expect(s.hardware.map((h) => [h.item, h.owned ?? false, h.cost])).toEqual([["pin", false, 1], ["lift", true, undefined]]);
  expect(s.total).toBe(1);
  const text = shoppingText(r, s);
  expect(text.indexOf("Shelf pins")).toBeLessThan(text.indexOf("ALREADY HAVE"));
  expect(text.slice(text.indexOf("ALREADY HAVE"))).toContain("1 × Ceiling lift");
});
