# Picture over the electrical panel: design notes

The reasoning behind `project.ts`.
The model holds the numbers; this file holds the why.

## Summary

A 48″ wide × 36″ tall framed picture hung over the electrical panel on a 79″ wide, 95½″ tall wall.
A short return wall comes out 15½″ on the left, and a triangular corner bar (16″ along each wall, 36″ tall) stands in that corner.
The panel is 15½″ wide and 31″ tall, starting 25½″ from the return wall.

The picture hangs on a French cleat: half of a 1×4 ripped at 45° is screwed to the wall above the panel, and the other half to the frame's back.
A 1×2 spacer near the frame's bottom holds it the same 1½″ off the wall as the cleats, so it hangs plumb and clears the panel's cover.
To reach the breakers, lift the picture up and off.

By default the picture is centred on the wall (15½″ from the corner on the left, 15½″ from the right end), not on the panel.
The panel sits left of the wall's centre, so a picture centred on it would look off-centre on the wall; centred on the wall it still overlaps the panel by 10″ on the left and 22½″ on the right.
The option "Picture across the wall" switches to centring on the panel.

Up and down, the picture is set by the panel, not by eye level.
A 36″ frame over a 31″ panel leaves 5″ to share.
The wall cleat needs about 3½″ above the panel (1½″ from the frame's top to its cleat, plus the cleat's 1¾″ and ¼″ clear of the panel), so the frame's top is 3½″ above the panel's top and its bottom 1½″ below the panel's bottom.

## Assumptions

**Value**

- **Panel height off the floor**
  - Assumed: bottom at 40″, top at 71″
  - Why: Not given.
    **Every height in the model follows from it.**
- **Panel cover projection**
  - Assumed: ½″ off the wall
  - Why: Typical for a flush-mounted panel; a surface-mounted one stands out about 4″ and would need deeper spacers.
- **Which corner the bar is in**
  - Assumed: the left, against the return wall
  - Why: The only corner described.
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

- **How high is the panel's bottom edge off the floor?**
  The picture's height, the cleat's height and the spacer's height all follow from it.
- Is the panel flush with the wall, or surface-mounted?
  A cover more than about 1″ proud needs thicker cleats and spacer.
- Where are the studs above the panel?
  The 44″ wall cleat should cross at least two; use toggle anchors where it crosses none.
- Is there a wall or corner at the right end of the 79″ wall?

## Decisions log

- 2026-12-19: picture 48″ × 36″, landscape, hung on a French cleat so it lifts off for access to the breakers; centred on the wall across, set by the panel up and down.
