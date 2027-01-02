# TV Wall Shelves: design notes

The reasoning behind `project.ts`. The model holds the numbers; this file holds the why.

## Summary

Bought floating shelves around a 48″ wide, 29″ tall wall-mounted TV, centred on a 128″ wall that is 96″
high. There are two rows of 30″ shelves on each side of the TV and one 120″ run above it. An air
conditioner hangs from the ceiling 45″ from the left end of the wall, 35″ wide and 15″ deep.

The shelves are DIY Cartel linear floating shelves (diycartel.com, "Industrial Steel Shelves"): 14-gauge
steel bent into an L, an 8″ deep plate with a 2½″ flange turned up at the back. The flange screws to the
wall through three holes (one at each end, one in the middle); screws and drywall anchors come with each
shelf, and the maker rates the matte white powder-coated ones at over 50 lb when screwed into a stud (raw steel: over 60 lb). The listed length is the real
length. Nothing is cut: the model places the shelves, and the shopping list prices them.

- **Cost** (8″ deep, raw or powder-coated, prices on 2027-01-02): 36 + 48 + 36 comes to $656 with the four 30″ side
  shelves; 60 + 60 comes to $706.
- **Depth.** The maker also sells a 12″ depth, but only 36″ and 48″ long ($120 and $180). There is no 30″ × 12″,
  and 36″ side shelves would leave only 3″ to the TV, so only the long shelf could be 12″ deep: $736 in all.

- **Horizontal.** The shelves are sold 30, 36, 48 and 60″ long, so any run of them is a multiple of 6″.
  A 120″ run leaves 4″ at each end of the wall, and the side rows start there: 4″ to 34″ on the left,
  94″ to 124″ on the right. That leaves 6″ between each side row and the TV, and the long shelf's ends
  line up with the side rows' outer ends. With 36″ side shelves the gap to the TV would be 3″, too tight.
- **The long shelf** is 36 + 48 + 36 by default. Its two seams then fall at 40″ and 88″, on the TV's
  edges, and the 48″ shelf sits centred over the TV. The option `span` compares 60 + 60, which has
  fewer seams but puts one in the middle of the wall.
- **Vertical.** The heights come from three numbers: the height of the console's top (18″),
  the gap above it to the TV (10″) and the space left under the air conditioner (14″). The TV's bottom edge and the lowest
  shelf tops sit at 28″; the long shelf's top is 14″ under the AC at 67″; the upper side shelves split
  the height between, at 47½″, a 19½″ pitch. The TV's centre is at 42½″, the top of the usual seated
  range. The open heights between shelves are about 19⅜ / 19⅜″, there is 14″ over the long shelf, and
  the TV top is 10″ below the long shelf. Roomy for books, with 7–10″ over a row of hardcovers for
  other things. The 2½″ flange stands up behind the books.
- **Gaps around the TV** (option `gaps`). The middle column, floor up, is console, gap, TV, gap, long
  shelf, gap, AC. The objects are fixed sizes, but the console is not bought yet, so its height is free
  and the gaps can be made even. Gaps over the TV are measured to the long shelf's top line.

  | Choice | Under TV | Over TV | Over long shelf | Console space | TV centre | Shelf tops |
  |---|---|---|---|---|---|---|
  | `4-under` | 4″ | 10″ | 14″ | 24″ | 42½″ | 28, 47½, 67 |
  | `even-tv` (default, chosen) | 10″ | 10″ | 14″ | 18″ | 42½″ | 28, 47½, 67 |
  | `even-all` | 12″ | 12″ | 12″ | 16″ | 42½″ | 28, 48½, 69 |
  | `even-tv-24` | 7″ | 7″ | 14″ | 24″ | 45½″ | 31, 49, 67 |

  `even-tv` moves nothing on the wall; only the console to shop for changes, to a low 18″ one. Its 10″
  gaps are about half the 19½″ shelf pitch. `even-all` gives only 12″ over the long shelf, under the
  14″ wanted, and `even-tv-24` puts the TV's centre above 44″; each fails its design rule as a warning.
- **Media console** (a floor-standing one, the alternative to the wall-hung console below). The first layout had the TV's bottom at 22″, which left room for
  a console only 20″ tall, lower than most. With the space under the AC cut from 19″ to 14″, the TV
  and the lowest shelves move up to 28″. The drawings show the space for a console as a dashed box;
  the option `console` puts a common size in it (48 × 20, 60 × 22, 60 × 24, 70 × 22, 72 × 26) and two
  rules say whether that size fits. What to look
  for:
  - **height** 24″ or less, which leaves at least 4″ under the TV (18″ or less for the even 10″ gaps);
  - **width** up to 60″, the space between the lowest side shelves. A 60″ console's ends line up
    with the shelves' inner ends; anything wider runs under those shelves, which sit only about 4″
    above a 24″ top;
  - **depth** anything usual (16–18″); the shelves are 8″ deep.
- **A wall-hung console** (chosen; not designed yet, only its space). The `console` choice `wall-60x10` shows the space for one
  hung on the wall instead of standing on the floor: 60″ wide, 10″ tall, 14″ deep, its top at the console
  space's top. With `even-tv` its top is at 18″ and its bottom 8″ off the floor, with 10″ under the TV and 10″
  over it. It would have to hang from studs. The sides of the TV stay 6″ from the shelves.
- **The air conditioner** sits entirely over the TV and the 48″ middle shelf, so the outer ends of the
  long shelf have 34″ clear to the ceiling. Put tall things there. Its midpoint is 1½″ left of the
  wall's centre, so it is the one thing on the wall that is slightly off the symmetry.

## Assumptions

| Value | Assumed | Why |
|---|---|---|
| `shelf.t` | 0.075″ | 14-gauge steel, from the maker's listing |
| `shelf.depth`, `shelf.flange` | 8″, 2½″ | the maker's listing (8″ D × 2½″ H); 8″ holds most hardcovers, oversized art books may overhang |
| `price` | $79 / 110 / 120 / 195 | prices for 30, 36, 48, 60″ on 2027-01-02; powder-coated cost the same |
| `tv.standoff`, `tv.depth` | 1½″ off the wall, 2½″ deep | a flat wall mount; for drawing only |
| `ac.depth` | 9″ | a typical wall-mounted mini-split head; for drawing and overlap checks |
| `wallT` | 4½″ | for drawing only |
| side walls | walls at both ends of the 128″ | the layout's 4″ end margins read as distance from corners |
| `minTvGap` | 4″ | the least gap to the TV that still looks deliberate; the design has 6″ |
| `consoleDepth` | 18″ | a usual depth for the space kept for the console. Its width is the 60″ between the lowest side shelves; its height comes from the `gaps` option |
| `wallConsole` | 60 × 10 × 14″ | a suggested size: as wide as the space between the side shelves, deep enough for a streaming box or game console; an AV receiver needs about 16″ |
| `maxTvCentre` | 44″ | above this a seated viewer looks up at the TV |
| `consoles` | 16″ deep (18″ for the 72″) | common sizes to try; depths are typical, not from a particular product |
| `gapPlans` `4-under` | 4″ under the TV | 2″ was too tight; 4–6″ is the usual advice |

## Open questions

- Stud spacing: assumed 16″, so every 30″ shelf crosses at least one stud and usually two. Confirm when marking out.
- Is the TV centre at 42½″ comfortable from the sofa?
- What goes in the wall-hung console? That sets its depth, and whether it needs doors or ventilation.
- Which way does the air conditioner blow? Straight down onto the long shelf would argue for dropping it.

## Decisions log

- 2026-10-04: Project created from an earlier conversation. Two rows of 30″ side shelves, a 120″ long
  shelf of 36 + 48 + 36, shelf tops at 22, 42 and 62″, TV bottom at 22″.
- 2026-10-04: Shelves are DIY Cartel linear floating shelves, 8″ deep. Modelled as bought items
  (steel plate plus back flange) instead of 1½″ boards; shelf tops kept where they were.
- 2026-10-04: Room for a media console. TV and lowest shelves up from 22″ to 26″, pitch from 20″ to
  18½″, long shelf from 62″ to 63″: 18″ under the AC instead of 19″, and a console up to 24″ tall fits.
- 2026-10-04: 14″ under the AC is plenty (`acHeadroom`), and 2″ over the console was too tight
  (`consoleGap` now 4″). The stack is now derived from those two and the console height: TV and lowest
  shelves at 28″, long shelf at 67″, 19½″ pitch. The rule for even open heights now covers the spaces
  between shelves only, since the space over the long shelf is set by the AC.
- 2026-10-04: The console is drawn as the space for one (dashed), with an option to try common sizes in it.
  The space, not the console, sets the TV height.
- 2026-10-04: The gaps around the TV became an option (`gaps`) with four ways to set them, so they can be
  compared; the current design stays the default. A rule now warns if the TV's centre goes above 44″.
- 2027-01-02: A wall-hung console added to the `console` option as a space only, to see it with even 10″ gaps. The
  default design is unchanged.
- 2027-01-02: Chosen: even 10″ gaps over and under the TV, with the wall-hung console. Both are now the defaults.
  The TV stays 6″ from the side shelves, which keeps their ends in line with the long shelf's.
- 2027-01-02: The shelf flanges are drilled where the studs are, so the maker's hole positions no longer matter.
- 2027-01-02: Every shelf is 8″ deep, in matte white powder coat to match the wall. Drilling the flanges cuts through
  the coating, so each hole gets white touch-up paint.
