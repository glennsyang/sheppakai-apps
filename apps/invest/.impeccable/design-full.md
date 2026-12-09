---
name: Sheppakai Invest
description: A personal portfolio published once a day and read like a railway public timetable.
colors:
  rail-green-band: 'oklch(0.31 0.05 170)'
  band-ink: 'oklch(0.975 0.006 150)'
  band-muted: 'oklch(0.8 0.035 165)'
  band-accent: 'oklch(0.37 0.055 170)'
  depot-green: 'oklch(0.335 0.052 170)'
  depot-green-foreground: 'oklch(0.975 0.006 150)'
  signal-red: 'oklch(0.55 0.19 27)'
  gain-green: 'oklch(0.47 0.1 158)'
  loss-oxide: 'oklch(0.52 0.16 32)'
  lamp-amber: 'oklch(0.58 0.13 68)'
  table-paper: 'oklch(0.974 0.004 150)'
  card-paper: 'oklch(0.988 0.003 150)'
  timetable-ink: 'oklch(0.205 0.008 165)'
  ink-rule: 'oklch(0.205 0.008 165)'
  muted-ink: 'oklch(0.45 0.012 165)'
  hairline: 'oklch(0.885 0.008 155)'
  field-stroke: 'oklch(0.84 0.01 160)'
  secondary-paper: 'oklch(0.935 0.008 160)'
  muted-paper: 'oklch(0.94 0.006 155)'
  accent-wash: 'oklch(0.925 0.018 165)'
  focus-ring: 'oklch(0.48 0.08 170)'
  track: 'oklch(0.92 0.006 155)'
  account-1: 'oklch(0.52 0.085 175)'
  account-2: 'oklch(0.64 0.12 75)'
  account-3: 'oklch(0.5 0.12 275)'
  account-4: 'oklch(0.56 0.14 35)'
  account-5: 'oklch(0.56 0.09 235)'
  account-6: 'oklch(0.52 0.12 340)'
  account-7: 'oklch(0.6 0.1 125)'
  account-8: 'oklch(0.55 0.02 160)'
typography:
  display-lg:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '5.75rem'
    fontWeight: 300
    lineHeight: 1
    letterSpacing: '-0.03em'
    fontFeature: 'tnum'
  display-md:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '4.5rem'
    fontWeight: 300
    lineHeight: 1
    letterSpacing: '-0.03em'
    fontFeature: 'tnum'
  display-sm:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '3.5rem'
    fontWeight: 300
    lineHeight: 1
    letterSpacing: '-0.03em'
    fontFeature: 'tnum'
  cover-lg:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '3.5rem'
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: '-0.02em'
    fontVariation: "'wdth' 78"
  cover:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '2.5rem'
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: '-0.02em'
    fontVariation: "'wdth' 78"
  headline-lg:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '2.25rem'
    fontWeight: 700
    lineHeight: 1
    letterSpacing: '-0.01em'
    fontVariation: "'wdth' 80"
  headline:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.875rem'
    fontWeight: 700
    lineHeight: 1
    letterSpacing: '-0.01em'
    fontVariation: "'wdth' 80"
  figure:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.75rem'
    fontWeight: 500
    lineHeight: 1.2
    fontFeature: 'tnum'
  wordmark:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.375rem'
    fontWeight: 800
    lineHeight: 1
    letterSpacing: '0.02em'
    fontVariation: "'wdth' 62"
  title:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.125rem'
    fontWeight: 700
    lineHeight: 1.25
    fontVariation: "'wdth' 80"
  line:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '0.9375rem'
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: 'tnum'
  body:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '0.875rem'
    fontWeight: 400
    lineHeight: 1.43
    fontFeature: 'tnum'
  tab:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '0.8125rem'
    fontWeight: 650
    lineHeight: 1
    letterSpacing: '0.08em'
    fontVariation: "'wdth' 72"
  label:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '0.75rem'
    fontWeight: 650
    lineHeight: 1
    letterSpacing: '0.09em'
    fontVariation: "'wdth' 72"
  stamp:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '0.6875rem'
    fontWeight: 650
    lineHeight: 1.375
    letterSpacing: '0.09em'
    fontVariation: "'wdth' 85"
  micro:
    fontFamily: 'Archivo Variable, ui-sans-serif, system-ui, sans-serif'
    fontSize: '0.625rem'
    fontWeight: 650
    lineHeight: 1.375
    letterSpacing: '0.09em'
    fontVariation: "'wdth' 85"
rounded:
  none: '0px'
  sm: '0px'
  md: '2px'
  lg: '4px'
  xl: '8px'
spacing:
  gutter-phone: '16px'
  gutter-tablet: '24px'
  gutter-desktop: '32px'
  section: '24px'
  row: '12px'
  container: '80rem'
components:
  app-band:
    backgroundColor: '{colors.rail-green-band}'
    textColor: '{colors.band-ink}'
    height: '64px'
  band-action:
    backgroundColor: '{colors.band-ink}'
    textColor: '{colors.rail-green-band}'
    rounded: '{rounded.sm}'
    height: '36px'
    padding: '0 12px'
  button-primary:
    backgroundColor: '{colors.depot-green}'
    textColor: '{colors.depot-green-foreground}'
    rounded: '{rounded.md}'
    height: '36px'
    padding: '8px 16px'
  button-outline:
    backgroundColor: '{colors.table-paper}'
    textColor: '{colors.timetable-ink}'
    rounded: '{rounded.md}'
    height: '36px'
    padding: '8px 16px'
  account-chip:
    backgroundColor: '{colors.table-paper}'
    textColor: '{colors.timetable-ink}'
    rounded: '{rounded.md}'
    height: '32px'
    padding: '0 12px'
  account-chip-selected:
    backgroundColor: '{colors.depot-green}'
    textColor: '{colors.depot-green-foreground}'
  input:
    backgroundColor: '{colors.table-paper}'
    textColor: '{colors.timetable-ink}'
    rounded: '{rounded.md}'
    height: '36px'
    padding: '0 12px'
  table-head:
    textColor: '{colors.muted-ink}'
    typography: '{typography.label}'
  tab:
    textColor: '{colors.muted-ink}'
    typography: '{typography.tab}'
    padding: '6px 0 4px'
  tab-active:
    textColor: '{colors.timetable-ink}'
  reference-mark:
    textColor: '{colors.signal-red}'
  mobile-tab-bar:
    backgroundColor: '{colors.table-paper}'
    textColor: '{colors.muted-ink}'
    height: '64px'
---

# Design System: Sheppakai Invest

## Overview

**Creative North Star: "The Rail Timetable"**

The portfolio is published once a day and read like a railway public timetable. A rail-green band
runs across the top carrying the wordmark in condensed caps, the sections, the publication stamp
("Published … · closes of …") and the one primary action. Under it is cool table paper with black
ink: the CAD value set large and light, then a 2px ink rule, then any fired-alert lines, then
Holdings set as a timetable whose Accounts are coloured column groups. Notes are not badges or
banners; they are printed reference marks († ‡ §) with a key at the foot of the table.

The density is a timetable's, not a terminal's: fixed tabular cells, one hairline rule system,
generous row height (rows of about 52px on desktop), figures at normal width and labels in condensed
caps. Nothing is live, nothing pulses, nothing is padded into a tile. Depth comes from rules, not
shadows. Dark mode is the night timetable: the paper turns green-black, the band stays rail green,
the rules and marks keep their jobs.

Invest has its own identity inside the Sheppakai family. It explicitly rejects the
sidebar-plus-KPI-cards dashboard and the pill tabs that budget ships, and it never uses a cream or
warm paper ground.

**Key Characteristics:**

- Rail-green top band; cool table paper; black ink; signal red only for reference marks.
- One family, Archivo Variable: condensed width (62–85%) for wordmark, labels, column heads and page
  titles; normal width for every figure; tabular numerals on the body.
- Hairline rules between rows, a 2px ink rule under every page head and above every timetable, a 3px
  underline for the current tab or nav item.
- Each Account owns one hue from an eight-hue wheel, everywhere it appears.
- Missing data is marked, never hidden: † alert fired, ‡ awaiting price or USD/CAD, § stale close,
  each explained in a printed key.

## Colors

A cool green-grey world: rail-green band and ink on near-white table paper, with signal red held
back for the reference marks and an eight-hue wheel reserved for Accounts. Every token is defined in
`src/app.css` as OKLCH, with a light set on `:root` and a night set on `.dark`; the frontmatter
records the light set.

### Primary

- **Rail-Green Band** (`--band`): the top band on every app page and the landing page, the only
  large field of colour in the system. Its text is **Band Ink** (`--band-foreground`); inactive nav
  and the stamp's quiet words use **Band Muted** (`--band-muted`); hover wells in the band use
  **Band Accent** (`--band-accent`).
- **Depot Green** (`--primary`): the primary button, the selected Account chip, the mobile tab bar's
  active top bar, the value line in the Portfolio value chart and the dashboard sparkline, the text
  caret. In dark mode it lifts to a pale sage (`oklch(0.82 0.07 160)`) and its foreground goes dark.

### Secondary

- **Signal Red** (`--mark`): reference marks († ‡ §) and nothing else. Set with the `ref-mark`
  utility: bold, proportional numerals.

### Tertiary

- **Gain Green** (`--positive`) and **Loss Oxide** (`--destructive`): signed amounts only, through
  `tone()` in `src/lib/tone.ts`, which rounds first so a figure shown as zero is never coloured.
  Loss Oxide is also the destructive action colour.
- **Lamp Amber** (`--warning`): the armed-alert bell, the pending-split icon and the stale-close
  line. A status lamp, never a fill.
- **The Account Wheel** (`--chart-1` … `--chart-8`): eight hues of matched lightness (teal, ochre,
  indigo, brick, steel blue, plum, moss, grey). `accountHue(index)` in `src/lib/account-hue.ts`
  gives an Account `var(--chart-((index % 8) + 1))` by its place in the portfolio's account list.
  That hue marks the Account's column-group head (3px underline), its filter chip swatch, its
  Holdings-row swatch (a 10px square, 1px corners) and its chart series. Dark mode lifts each hue to
  L ≈ 0.72–0.80.

### Neutral

- **Table Paper** (`--background`): the ground of every page. Cool, faintly green, never warm.
  **Card Paper** (`--card`) and the popover tone sit a hair lighter for dialogs, sheets and menus.
- **Timetable Ink** (`--foreground`): all body text and figures. **Ink Rule** (`--rule`) has the
  same value and draws every 2px head rule, timetable header underline and active-tab underline.
- **Muted Ink** (`--muted-foreground`): column heads, currency codes, cost, captions, the printed
  key.
- **Hairline** (`--border`): row dividers, column-group separators, the vertical rule between the
  headline figures. **Field Stroke** (`--input`) outlines inputs and outline buttons.
- **Secondary Paper**, **Muted Paper**, **Accent Wash** and **Track**: quiet fills for hover,
  selected menu items and chart tracks.
- **Focus Ring** (`--ring`): focus rings at 50% alpha, 3px wide.

### Named Rules

**The Signal Red Rule.** Signal red marks a note that has a line in the printed key. It never
colours a loss, a button or a banner.

**The One Hue Per Account Rule.** An Account's hue comes from its index on the wheel and follows it
to every surface (column head, chip, row swatch, chart series). No other element borrows a wheel hue
as decoration.

**The Cool Paper Rule.** The ground is cool table paper, faintly green (hue 150). Never cream, never
warm off-white.

**The Calm Change Rule.** Gains and losses are coloured text, never filled cells, arrows in circles
or flashing figures.

## Typography

- **Display Font:** Archivo Variable (with ui-sans-serif, system-ui)
- **Body Font:** Archivo Variable
- **Label Font:** Archivo Variable at condensed width

**Character:** One family carries the whole voice by changing width. Condensed caps (62–85% width)
read as the timetable's printed heads and the wordmark on its cover; normal width carries every
figure; `tabular-nums` is set on `body` so columns align everywhere.

### Hierarchy

**The Timetable Ramp.** Sizes are rem literals in the code, set as one ramp in four bands. Each step
is a frontmatter `typography` key; a size off this list is off the system.

_Figures_ (normal width, tabular, light to medium):

- **Display** (`display-sm` 3.5rem → `display-md` 4.5rem from `sm` → `display-lg` 5.75rem from `lg`;
  300, line height 1, -0.03em): the portfolio's CAD value, once per app, on the dashboard. The cents
  sit at 0.4em in Muted Ink after the dollars.
- **Figure** (`figure` 1.75rem from `sm`, 1.25rem on phones; 500): the headline figures beside the
  value (total return, dividends, realized).

_Heads_ (bold, condensed 78–80% width, line height about 1):

- **Cover** (`cover` 2.5rem → `cover-lg` 3.5rem from `sm`; 78% width, -0.02em): the landing page
  headline only.
- **Headline** (`headline` 1.875rem → `headline-lg` 2.25rem from `sm`; 80% width, -0.01em): page
  titles in `PageShell` over the 2px ink rule; the auth sheet's title holds at 1.875rem.
- **Wordmark** (`wordmark` 1.375rem; 800 and 400, 62% width, uppercase): `BrandMark` only.
- **Title** (`title` 1.125rem; 80% width): section heads in `SectionHeader` and the chart's head.

_Reading_ (normal width, regular):

- **Line** (`line` 0.9375rem): one-line notices and band links: the band's section nav, fired-alert
  lines, pending-split lines.
- **Body** (`body` 0.875rem): table cells, subtitles (capped at 65ch), buttons, inputs. Smaller
  notes (currency codes, captions, the printed key) use Tailwind's 0.75rem `text-xs`.

_Printed caps_ (condensed, weight 650, uppercase, tracked 0.08–0.09em):

- **Tab** (`tab` 0.8125rem, 72% width): tab triggers, set in the unlayered
  `[data-slot='tabs-trigger']` rule.
- **Label** (`label` 0.75rem, 72% width, the `label-caps` utility): column heads, figure labels, the
  CAD / Native toggle, the admin section nav, auth form labels.
- **Stamp** (`stamp` 0.6875rem, 85% width): the publication stamp on the desktop band, and the
  mobile tab bar's labels (which are medium weight and not uppercase).
- **Micro** (`micro` 0.625rem, 85% width): the publication stamp under the phone wordmark, and the
  buy/sell marker letters on the Security page's price chart (set as `10px` there, the same step).

### Named Rules

**The Width-Is-Voice Rule.** Words that name things (labels, heads, titles, the wordmark) are
condensed; numbers are never condensed. Do not add a second family.

**The Tabular Rule.** Every figure uses tabular numerals; only the reference marks reset to
proportional.

**The Timetable Ramp Rule.** New text takes a step from the ramp above. Add a step only when a
shipped surface needs it, and record it here with the surfaces it serves.

## Layout

The app is a single column under the band: content sits in an 80rem container with 16px gutters on
phones, 24px from `sm`, 32px from `lg`. Page heads start 24px down (36px from `sm`) and sections
stack with a 24px gap. On phones the main area reserves 80px plus the safe-area inset at the bottom
for the tab bar.

The band is 64px from `md` (at least 56px on phones) and sticky. From `md` it carries the nav; on
phones it keeps the wordmark, the stamp under it and the Add transaction action, and a fixed
five-slot bottom tab bar (Portfolio, Trades, Accounts, Alerts, More) carries the sections. The
publication stamp moves from under the wordmark to the band's right side at `xl`.

The dashboard head is a two-column grid from `lg` (value left, a 30rem figures column right, divided
by a hairline), closed by the 2px ink rule. Holdings switch form by width: a stacked list on phones,
a flat sortable table with an Account column from `sm`, and the full timetable with Account column
groups from `lg`. Rows are about 52px tall on desktop and 12px-padded on phones.

**The Recede-Don't-Hide Rule.** Filtering by Account fades the other Accounts' columns and rows to
35% opacity (200ms); it never removes them.

## Elevation & Depth

The system is flat. `--elev-xs` and `--elev-sm` are transparent in both modes, which zeroes shadcn's
`shadow-xs` and `shadow-sm` on buttons, inputs and tabs. Depth and grouping come from rules:
hairlines between rows, a 2px ink rule over each table and under each page head, column-group
underlines in the Account's hue.

### Shadow Vocabulary

- **Overlay lift** (`--elev-md`, `0 6px 20px -6px oklch(0.2 0.03 170 / 0.22)`; dark
  `0 8px 24px -6px oklch(0 0 0 / 0.55)`): menus, popovers and dialogs only, where a floating layer
  has to separate from the page.

### Named Rules

**The Rules-Not-Shadows Rule.** Surfaces on the page are flat at rest and on hover. A shadow means a
layer is floating above the page, and nothing else.

## Shapes

Corners are nearly square. The base radius is 4px, and the scale steps down from it: `rounded-sm`
resolves to 0, `rounded-md` to 2px (buttons, inputs, chips), `rounded-lg` to 4px, `rounded-xl` to
8px. The band's action and user button use `rounded-sm` and are square. Account swatches are 10px
squares with 1px corners. The only round shapes are the spinner and the phone's More sheet, which
lifts with 2px top corners.

Lines carry the form: 1px hairlines, 2px ink rules, and 3px underlines for the current nav item,
tab, toggle, column group and mobile tab (a top bar there).

## Components

Components come from shadcn-svelte in `src/lib/components/ui/`, which is CLI output and never
hand-edited. The world reaches them two ways: tokens in `src/app.css`, and unlayered `[data-slot=…]`
rules in the same file that override the components' own utilities for table heads, tabs and the
auth sheet.

### Buttons

Square-cornered and plain.

- **Shape:** gently squared (2px).
- **Primary:** Depot Green fill, paper text, 36px tall (32px `sm`), 16px side padding, 14px medium.
- **Outline:** Field Stroke outline on the paper, ink text; used for Dismiss and inactive Account
  chips.
- **Band action:** "Add transaction" is the one primary action on every app page: Band Ink fill,
  Rail-Green text, square corners, 36px tall (40px on phones, where it collapses to the plus icon),
  white on hover.
- **Focus:** a 3px ring at 50% alpha of Focus Ring (Band Ink at 60% inside the band).

### Chips

- **Account filter chips:** small buttons, outline at rest, Depot Green when selected
  (`aria-pressed`). Each carries its Account's hue swatch, its name and its CAD value at 70%
  opacity. "All accounts" leads without a swatch.

### Cards / Containers

There are no tiles. Figures sit on the paper separated by hairlines; tables sit under a 2px ink
rule. Dialogs and sheets use Card Paper, 4px corners and the overlay lift.

### Inputs / Fields

- **Style:** 36px tall, 1px Field Stroke, 2px corners, transparent on the paper.
- **Focus:** border turns Focus Ring with a 3px ring at 50%.
- **Error:** Loss Oxide border and a 20% ring.
- **Auth sheet:** on the sign-in pages the card's box is removed: the form sits on the paper under a
  2px ink rule, labels in `label-caps`, the title in the headline voice.

### Navigation

- **App band (desktop):** section links at 15px medium in Band Muted, the current one in Band Ink
  with a 3px Band Ink underline flush to the band's bottom edge.
- **Tabs:** condensed caps (13px), Muted Ink, no well and no pill; the active tab turns ink with a
  3px Ink Rule underline, 20px apart. The CAD / Native toggle on Holdings uses the same underline
  language.
- **Mobile tab bar:** fixed at the bottom on the paper under a 2px ink rule, five equal slots with a
  Lucide icon and an 11px label; the active slot gets a 3px Depot Green bar on top and a heavier
  icon stroke. More opens a bottom sheet with the remaining sections in a two-column grid.

### Holdings Timetable (signature)

From `lg`, Holdings is a timetable: a Security column, then three columns (Qty, Value, Return) per
Account under a centred condensed-caps group head with a 3px underline in that Account's hue, then
an "All accounts" group (Close, Value, Today) under a 3px ink underline. Groups are separated by
vertical hairlines. Column heads are condensed caps in Muted Ink over an ink rule; sortable heads
turn ink and show an arrow when active. Empty cells show an em dash; missing values say "awaiting"
in small italic Muted Ink. The printed key sits under the table.

### Reference Marks and the Printed Key (signature)

- **†** alert fired at the latest Daily update. On the dashboard, each fired alert is also a line
  under the headline figures, led by a † at 18px.
- **‡** awaiting price or USD/CAD, left out of the totals. Also footnotes the headline value when
  any Holding is excluded.
- **§** close older than the newest on its market. Marks follow the ticker in Signal Red. The key
  under the table lists only the marks present, one line each, in 12px Muted Ink. An armed alert is
  a Lamp Amber bell icon, not a mark.

### Publication Stamp (signature)

The band's "in effect" line: `Published <time> · closes of <day>`, in condensed caps at 85% width,
the connecting words in Band Muted and the time and date in Band Ink. It says "Update failed" or
"(partial: N missed)" in the same voice. Prices are never shown as live.

### Notice Lines

Fired alerts and pending splits are single lines between hairlines, not cards or banners: a mark or
a Lamp Amber icon, the ticker in bold, the explanation in Muted Ink, and any actions (Accept /
Dismiss) as small buttons at the right.

## Do's and Don'ts

### Do:

- **Do** use `label-caps` for any label, column head or small heading; use the headline voice (bold,
  80% width) for page titles.
- **Do** set every figure at normal width with tabular numerals, and colour signed amounts only
  through `tone()`.
- **Do** give each Account its hue from `accountHue(index)` and carry it to every surface the
  Account appears on.
- **Do** mark missing or stale data with † ‡ § and print the key on the same surface.
- **Do** put a 2px ink rule under a page head and above a table; separate rows with hairlines.
- **Do** restyle shadcn components through tokens or unlayered `[data-slot=…]` rules in
  `src/app.css`.
- **Do** fade unselected Accounts to 35% when filtering.

### Don't:

- **Don't** hand-edit `src/lib/components/ui/`.
- **Don't** use a cream, beige or warm off-white ground.
- **Don't** reintroduce budget's sidebar, KPI stat cards or pill (segmented) tabs.
- **Don't** use Signal Red for losses, buttons or banners; losses are Loss Oxide.
- **Don't** wrap figures in padded tiles or put shadows on in-page surfaces.
- **Don't** add a second type family or condense a number.
- **Don't** hide an Account's data when filtering, or value a missing price at zero.
- **Don't** imply live prices: no tickers, pulses or "live" badges.
