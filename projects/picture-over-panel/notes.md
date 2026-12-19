# Picture over the electrical panel: design notes

The reasoning behind `project.ts`.
The model holds the numbers; this file holds the why.

## Summary

A 48″ wide × 36″ tall framed picture hung over the electrical panel on a 79″ wide, 95½″ tall wall.
A short return wall comes out 15½″ on the left, and a triangular corner bar cabinet (16″ along each wall, 36″ tall) stands in that corner.
Above the cabinet, a metal frame holds two ½″ corner shelves, 11¼″ and 24″ above the cabinet's top (47¼″ and 60″ off the floor).
The panel is 15½″ wide and 31″ tall, starting 25½″ from the return wall, with its top 15″ below the ceiling (49½″ to 80½″ off the floor).
At the right end the wall turns back into an opening at the start of the apartment, almost an entryway, where mudroom-style built-ins could go later.
A stool (30″ to the seat, 43½″ to the top of its back) stands under the picture, right of the bar.

The picture hangs on a French cleat: half of a 1×4 ripped at 45° is screwed to the wall above the panel, and the other half to the frame's back.
A 1×2 spacer near the frame's bottom holds it the same 1½″ off the wall as the cleats, so it hangs plumb and clears the panel's cover.
To reach the breakers, lift the picture up and off.

By default the picture is centred in the open wall between the corner bar and the wall's right end: 23½″ from the corner, with 7½″ of wall either side of it (to the bar and shelves on the left, to the wall's end on the right).
The bar and its shelves fill the corner up to 60″, so a picture centred on the whole wall would crowd them; this way the picture reads as centred on the wall you can see.
It still overlaps the panel by 2″ on the left and 30½″ on the right.
The option "Picture across the wall" also offers centring on the whole wall, or on the panel.

Up and down, the picture is set by the panel, not by eye level.
A 36″ frame over a 31″ panel leaves 5″ to share.
The wall cleat needs about 3½″ above the panel (1½″ from the frame's top to its cleat, plus the cleat's 1¾″ and ¼″ clear of the panel), so the frame's top is 3½″ above the panel's top and its bottom 1½″ below the panel's bottom.

## Assumptions

**Value**

- **Panel cover projection**
  - Assumed: ½″ off the wall
  - Why: Typical for a flush-mounted panel; a surface-mounted one stands out about 4″ and would need deeper spacers.
- **Which corner the bar is in**
  - Assumed: the left, against the return wall
  - Why: The only corner described.
- **The shelves above the bar**
  - Assumed: the same 16″ triangle as the bar; 11¼″ and 24″ measured to each shelf's top; ¾″ square metal posts at the three corners
  - Why: Only the heights and the ½″ thickness were given.
- **The stool**
  - Assumed: 16″ wide and deep; "about 14″ off the right wall" measured to its near side, so it stands 49″ to 65″ from the corner; pushed back until its back touches the frame; drawn as a solid block
  - Why: Only the seat and back heights were given.
- **Frame depth**
  - Assumed: 1½″
  - Why: A usual frame.
- **Cleat placement on the frame**
  - Assumed: 1½″ below the top, 2″ in from each side
  - Why: Usual for a French cleat.
- **Cleat size**
  - Assumed: ¾″ × 1¾″, half a 1×4 ripped at 45°
  - Why: The usual way to make one.
- **Wall thickness**
  - Assumed: 4½″
  - Why: For drawing only.

## Open questions

- Is the panel flush with the wall, or surface-mounted?
  A cover more than about 1″ proud needs thicker cleats and spacer.
- Where are the studs above the panel?
  The 44″ wall cleat should cross at least two; use toggle anchors where it crosses none.
- Is there a wall or corner at the right end of the 79″ wall?
- How wide is the stool?
- How far along the wall do the shelves above the bar reach? If they are wider than 16″, the picture's default position moves right.

## Decisions log

- 2026-12-19: picture 48″ × 36″, landscape, hung on a French cleat so it lifts off for access to the breakers; centred on the wall across, set by the panel up and down.
- 2026-12-19: the corner bar is a cabinet with two metal-framed shelves above it; the picture moves right, centred between the bar and the wall's end.
- 2026-12-19: the stool is in the model; its 43½″ back rises 5″ past the frame's bottom (with the panel's bottom assumed at 40″), and the check `stool-below-picture` fails until the panel height is known.
- 2026-12-19: measured: the panel's top is 15″ below the ceiling. The frame now runs 48″ to 84″ off the floor, 4½″ above the stool's back, and the stool check passes.
- 2026-12-19: the stool stands about 14″ from the wall's right end.
