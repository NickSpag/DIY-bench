// Placing a floating card beside something on screen (the 3D view's selection card), never over it.

/**
 * Where a card of size `card` goes beside `rect`, `gap` away from it and `margin` inside the view: right, left,
 * below or above, the first side it fits on; if none, the side with the most room, kept inside the view.
 */
export function placeBeside(rect: { x0: number; x1: number; y0: number; y1: number }, card: { w: number; h: number },
  view: { width: number; height: number }, gap: number, margin: number): [number, number] {
  const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), Math.max(lo, hi));
  const midY = clamp((rect.y0 + rect.y1) / 2 - card.h / 2, margin, view.height - card.h - margin);
  const midX = clamp((rect.x0 + rect.x1) / 2 - card.w / 2, margin, view.width - card.w - margin);
  const room = { right: view.width - margin - rect.x1 - gap, left: rect.x0 - gap - margin, below: view.height - margin - rect.y1 - gap, above: rect.y0 - gap - margin };
  if (room.right >= card.w) return [rect.x1 + gap, midY];
  if (room.left >= card.w) return [rect.x0 - gap - card.w, midY];
  if (room.below >= card.h) return [midX, rect.y1 + gap];
  if (room.above >= card.h) return [midX, rect.y0 - gap - card.h];
  // The part fills the view: the side with the most room, the card kept inside the view even if it overlaps.
  const best = (Object.entries({ right: room.right / card.w, left: room.left / card.w, below: room.below / card.h, above: room.above / card.h }) as [keyof typeof room, number][])
    .sort((a, b) => b[1] - a[1])[0][0];
  if (best === "right") return [clamp(rect.x1 + gap, margin, view.width - card.w - margin), midY];
  if (best === "left") return [clamp(rect.x0 - gap - card.w, margin, view.width - card.w - margin), midY];
  if (best === "below") return [midX, clamp(rect.y1 + gap, margin, view.height - card.h - margin)];
  return [midX, clamp(rect.y0 - gap - card.h, margin, view.height - card.h - margin)];
}
