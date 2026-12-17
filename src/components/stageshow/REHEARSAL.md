# Rehearsal: Campus Path hero

Gold: `device-pair` (the phone plus a satellite card that straddles its edge) and
`hero-demo` (the typed popup and the terminal satellite coming forward).
Kept: the phone hanging off the bottom of the stage, the satellite card
straddling its right edge over the app's own margin, the dark surface steps.
Changed: the subject is the Campus Path app itself, so the card is not a
terminal or a receipt but the Next Class Journey the app is for; the app's own
chrome (today panel, quick actions, tab bar) is drawn rather than the kit's
small parts; the card's lower half is the campus map, with the walk drawn
across it rather than named.

Beats: the journey is on screen from the first frame → the walk is measured
(6 min → 5 min → 6 min) and the leave time follows it (09:24 → 09:25 → 09:24),
because the class starts at 09:30 → the route opens under the card's figures
and holds, and the map's green walk line draws across the campus → the route
folds back and the loop snaps to where it began. Loop 16s.

Captured: widths 1280 (wide) and 390 (compact), reduced motion poster.
Gate: `rehearsal passed (necessary, not sufficient: references/verify.md and the fresh eye in review.md still stand)`
at 1280, at 390, and with `--reduced`.

## On the landing page

The hero is the landing page's second column, and the page gives it a box the
stage has to fit into. Three things follow from that, none of them the
demo's own doing:

- The column is 532px wide at `lg`, which is under the wide design's own
  560px, so left alone the stage would have drawn the narrow design — the
  phone alone, with no journey card, on a desktop screen. The page passes
  `compactBelow`, so the wide design is kept and scaled down into the column
  instead. Measured at 1280: wide, with the card at 228×370.
- The wide design's smallest type is 9px at its own 560px, so a column under
  500px would put it under 8px on screen. `compactBelow={500}` is where the
  page stops scaling the wide design down and draws the narrow one at the
  column's own width instead — a redesign, not a squeeze, so its type stays
  at the size a real phone reads. Measured: the column is 532px at 1280
  (wide, smallest type 8.5px), 494px at 1200 and 410px at 1024 (narrow,
  smallest type 22.1px and 18.3px). So the journey card is a wide-screen
  object, and it is never drawn at a size that cannot be read.
- The stage measures the box it is given, so the wrapper carries a definite
  `max-w-[560px]`. A box that shrinks to its contents measures as zero and
  the stage would never appear.

## Film

- `uneven inset: span.cp-action__icon sits 32px from the left of span.cp-action but 12px from its top and bottom`
  → the icon was a flex item in a tight column and had shrunk from 22px to
  15.4px; a rounded square that small reads as a pill with uneven insets.
  Fixed by giving the tile `flex-shrink: 0` and a size (18px) and radius (6px)
  that read as a tile rather than a pill.
- `Mathematics-I overlapping .cp-next__sub` (compact)
  → the count's digit window was shrinking inside the flex row, so the line
  box it sat in changed height when the figure changed and the subject above
  reached down into the line below it. Fixed in the kit by making the digit
  window `flex-shrink: 0`, and by giving the subject and the sub a definite
  line height.
- `vanishes with no exit: div.cp-card` (compact)
  → the card was hidden with `display: none` in the narrow layout, which
  zeroed its computed opacity in one frame. Fixed by not rendering the card
  at all in the compact layout: the app carries the journey on its own.
- `uneven gutters` on the card's rows (compact)
  → the off-stage card was still being judged against itself. Same fix.
- `uneven padding: div.cp-map has bottom 8px against 12px at the side`
  → the map's own legend needed a shallower foot, but the card pads its
  content the same all round and the legend's margin handles the gap under
  it. Fixed by making the map's padding uniform (`10px 12px`) and moving the
  gap to the legend's own `margin-top`.
- `appears with no entrance: span.ss-count "01234567890123456789"`
  → the counter's digit strip carries the whole run of figures as its text,
  but only one of them shows through the mask above it, so a check that reads
  text saw thirty characters appear in one frame. Fixed in the kit by
  marking the strip `data-crop`, the same mark the digit window already
  carries: cropped content is not text that appeared.
- The leave time did not follow the walking time
  → the two numbers were separate state, so the card could show "5 min" and
  "09:24" at once, in the one app whose whole promise is that it does not.
  The leave time is now derived from the walk (`leaveAt(n)`), so the screen
  cannot show the two disagreeing, and both move on the same beat.
- The card's route overlapped the card's own foot line
  → the route opened in a reserved band with the foot below it, and a `drop`
  reveal hangs over whatever is under it. Fixed by making the route the card's
  last element, so nothing sits below it to land on, and letting the card grow
  to hold it: the card's bottom then lands where the phone is cut, so the
  stage reads as one picture.
- The card held a void in its closed state
  → the card was a fixed height with the route's space reserved inside it.
  Fixed by sizing the card to what it holds.
- The muted ink on the card was below WCAG AA
  → `#7e93ae` on the card's `#16325a` is 4.07:1 where body text needs 4.5:1, and
  seven elements used it. Raised to `#8a9db8`, which is 4.64:1 on the card and
  higher on every other surface it sits on.

## Review

A fresh-eye review returned fourteen findings. All were applied:

1. Dead bottom-right quadrant in the wide hero — the card now runs to the
   crop with the phone.
2. The compact poster cut "Basic Electricity" mid-word — the LATER TODAY list
   was cut to three rows so it runs to the crop instead of ending in air.
3. Gray placeholder blobs in the quick actions and the tab bar — replaced with
   real lucide glyphs.
4. The leave time did not follow the walking time — see above.
5. The loop did not close — the route folds back and the walk returns to six.
6. The route had no visible exit — the collapse fades and folds it.
7. The eye landed on 09:18, not on the leave time — 09:18 is now one step
   quieter than 09:30, and the leave time is the largest figure on the card.
8. The LATER TODAY list was loose and ended in air — three rows, running to
   the crop.
9. The walk and leave figures were not on one baseline — both now sit on a
   19px baseline, and the leave time is the larger of the two.
10. "Routine + campus map distances" was a throwaway — replaced with "From the
    campus map · 280 m", which says where the walk came from and how far it
    is.
11. The stage was boxed — the hero sat on the landing page as a floating
    rectangle with air on all four sides. Fixed by giving it a transparent
    canvas and letting the page's own gradient be the ground; the stage now
    has no edge of its own, only the objects in it.
    The transparent canvas alone did not close this: the ice wash behind the
    phone still carried a `linear-gradient(200deg, …)` whose start point sat on
    the box's own top-left corner, so it was still painting at the stage's edge
    and drew a visible line along it (measured: a pixel delta of 2–3 at 1280
    and 4–5 at 390 across the top and left edges). Both stops now end inside
    the box, so the wash reaches zero before the edge and the delta is 0.
12. The app's type was too small to read at the landing page's width — the
    phone is drawn at half life size on the narrow stage, so a point of app
    type would land under 10px. Fixed by setting the app's type at the size
    a real phone uses (16 for a caption, 17 for body, 22 for a heading), so
    what the viewer reads is the size iOS reads it at.
13. The card's lower half was a list of route steps with nothing under them —
    the picture ended in words. Fixed by putting the campus map there: the
    ground, the blocks, the walk drawn across it, and where the student is
    going, so the card shows the walk rather than naming it.
14. The first map was an unreadable squiggle — the walk was drawn in the
    ground's own grid. Fixed by redrawing it on the campus's own plan: the
    tree line, the paths between the blocks, the destination in the green of
    the walk, and the legend that reads the map without a caption.

## Assumptions

- The subject and the room are the seeded Rajshahi Govt. Polytechnic ones
  (Physics-I in 2106, Mathematics-I in 2302, teachers from the seed data). No
  user counts, testimonials or prices appear anywhere.
- The class starts at 09:30 and the walk is six minutes, so the leave time is
  09:24. The card shows the walk as measured from the campus map's own
  distances, which is what the product promises.

## Not checked

- Safari and Firefox rendering. The film ran in Chromium only.
- Print and high-contrast modes.

## Unresolved

- None in the demo itself.
