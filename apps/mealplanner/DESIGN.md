---
name: Meal Planner
description:
  A two-person household's dinner plan, kept on a magnetic dry-erase week board on the fridge.
colors:
  marker-blue: 'oklch(50% 0.18 262deg)'
  marker-green: 'oklch(48% 0.12 150deg)'
  marker-red: 'oklch(56% 0.21 27deg)'
  highlighter-yellow: 'oklch(92% 0.17 102deg)'
  door: 'oklch(93.5% 0.004 250deg)'
  board: 'oklch(98.6% 0.003 250deg)'
  card: 'oklch(100% 0 0deg)'
  frame: 'oklch(82% 0.008 250deg)'
  frame-lo: 'oklch(68% 0.01 252deg)'
  rule: 'oklch(89% 0.012 250deg)'
  rule-strong: 'oklch(80% 0.014 252deg)'
  ink: 'oklch(17.5% 0.006 260deg)'
  ink-soft: 'oklch(45% 0.015 260deg)'
  ink-faint: 'oklch(55% 0.015 258deg)'
  on-marker: 'oklch(99% 0 0deg)'
  door-dark: 'oklch(13% 0.004 260deg)'
  board-dark: 'oklch(17.5% 0.006 260deg)'
  card-dark: 'oklch(23% 0.007 260deg)'
  frame-dark: 'oklch(33% 0.008 260deg)'
  ink-dark: 'oklch(96% 0.004 250deg)'
  marker-blue-dark: 'oklch(78% 0.12 245deg)'
  marker-green-dark: 'oklch(82% 0.16 152deg)'
  marker-red-dark: 'oklch(74% 0.16 18deg)'
  on-marker-dark: 'oklch(16% 0.01 260deg)'
typography:
  display:
    fontFamily: "'Atkinson Hyperlegible Next', system-ui, -apple-system, sans-serif"
    fontSize: '2.5rem (3.75rem from 640px)'
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: '-0.025em'
  headline:
    fontFamily: "'Atkinson Hyperlegible Next', system-ui, -apple-system, sans-serif"
    fontSize: '2rem (2.5rem from 640px)'
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: '-0.025em'
  title:
    fontFamily: "'Atkinson Hyperlegible Next', system-ui, -apple-system, sans-serif"
    fontSize: '1.3rem'
    fontWeight: 700
    lineHeight: 1.375
    letterSpacing: '-0.025em'
  dish:
    fontFamily: "'Atkinson Hyperlegible Next', system-ui, -apple-system, sans-serif"
    fontSize: '1.075rem (1.2rem from 640px)'
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: "'Atkinson Hyperlegible Next', system-ui, -apple-system, sans-serif"
    fontSize: '1.125rem'
    fontWeight: 400
    lineHeight: 1.625
  recipe-step:
    fontFamily: "'Atkinson Hyperlegible Next', system-ui, -apple-system, sans-serif"
    fontSize: '1.1rem'
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "'Atkinson Hyperlegible Next', system-ui, -apple-system, sans-serif"
    fontSize: '0.875rem'
    fontWeight: 600
    lineHeight: 1.43
    fontFeature: "'tnum' 1"
  marker:
    fontFamily: "'Shantell Sans', 'Atkinson Hyperlegible Next', system-ui, sans-serif"
    fontSize: '1.125rem-1.5rem'
    fontWeight: 600
    lineHeight: 1
    letterSpacing: '0'
rounded:
  tile: '2px'
  card: '3px'
  base: '6px'
  control: '8px'
  pill: '999px'
spacing:
  unit: '4px'
  board-gutter: '20px'
  board-gutter-wide: '40px'
  frame: '6px'
  row-min: '68px'
  row-min-wide: '76px'
  tap: '40px'
components:
  button-primary:
    backgroundColor: '{colors.marker-blue}'
    textColor: '{colors.on-marker}'
    rounded: '{rounded.control}'
    padding: '12px 24px'
    typography: '{typography.body}'
  button-primary-dark:
    backgroundColor: '{colors.marker-blue-dark}'
    textColor: '{colors.on-marker-dark}'
    rounded: '{rounded.control}'
  button-green:
    backgroundColor: '{colors.marker-green}'
    textColor: '{colors.on-marker}'
    rounded: '{rounded.control}'
  button-red:
    backgroundColor: '{colors.marker-red}'
    textColor: '{colors.on-marker}'
    rounded: '{rounded.control}'
  button-quiet:
    backgroundColor: 'transparent'
    textColor: '{colors.ink}'
    rounded: '{rounded.control}'
    padding: '12px 20px'
  button-text:
    backgroundColor: 'transparent'
    textColor: '{colors.marker-blue}'
  board:
    backgroundColor: '{colors.board}'
    rounded: '{rounded.base}'
  index-card:
    backgroundColor: '{colors.card}'
    textColor: '{colors.ink}'
    rounded: '{rounded.card}'
    padding: '24px 20px 20px'
  tile:
    backgroundColor: '{colors.card}'
    textColor: '{colors.ink}'
    rounded: '{rounded.tile}'
    padding: '4px 4px 4px 12px'
  magnet:
    backgroundColor: '{colors.marker-red}'
    rounded: '{rounded.pill}'
    size: '1.05rem'
  input:
    backgroundColor: '{colors.board}'
    textColor: '{colors.ink}'
    rounded: '{rounded.base}'
  nav-tray:
    backgroundColor: '{colors.frame}'
    textColor: '{colors.ink}'
    rounded: '{rounded.control}'
  week-row:
    backgroundColor: '{colors.board}'
    textColor: '{colors.ink}'
    height: '{spacing.row-min}'
---

# Design System: Meal Planner

<!-- impeccable:design-map -->

Name: Meal Planner Colors: primary: marker-blue oklch(50% 0.18 262deg); secondary: marker-green
oklch(48% 0.12 150deg); tertiary: marker-red oklch(56% 0.21 27deg); neutral: highlighter-yellow
oklch(92% 0.17 102deg) (+20 more in the sidecar) Fonts: Atkinson Hyperlegible Next (display,
headline, title, dish, body, recipe-step, label); Shantell Sans (marker) Spacing: unit 4px,
board-gutter 20px, board-gutter-wide 40px, frame 6px, row-min 68px, row-min-wide 76px, tap 40px
Radius: tile 2px, card 3px, base 6px, control 8px, pill 999px North Star: "The Fridge Week Board"
Rules:

- The Four Inks Rule. Black, blue, red, green are the only hues in the interface.
- The State By Form Rule. A row's state is shown by how it is written, not by a fill colour: empty
- The Written vs Printed Rule. Shantell Sans is only for things a person would write on the board:
- The Tabular Minutes Rule. Every prep-minute value, date and count uses tabular numerals, and
- The One Board Rule. A screen is one board.
- The Stuck-On Rule. Only things that are physically on the board cast a shadow, and it is short
- The Flat Materials Rule. Laminate, frame and card stock are solid colours. Elevation:
- Frame ring
- Magnet button rest: 0 2px 4px -1px hsl(var(--shadow-ink) / 0.35)
- Magnet: 0 2px 3px -0.5px hsl(var(--shadow-ink) / 0.45)
- Index card: 0 0 0 1px
- Word tile: 0 0 0 1px var(--rule), 0 1px 1px
- Side sheet: -24px 0 48px -24px hsl(var(--shadow-ink) / 0.55)
- Lifted while placing: 0 18px 22px -12px Don't:
- Don't split the week, or any board section, into a grid of rounded stat cards.
- Don't add a fifth ink, decorative gradients, bevels, radial highlights or brushed-metal
- Don't set body copy, recipe steps, buttons, form labels or navigation in Shantell Sans.
- Don't give flat surfaces (the board, sections, the nav rail) a drop shadow; only stuck-on
- Don't fade things in from nowhere; enter by dropping on or sliding in from an edge.
- Don't use faint ink for the only copy of text someone must read; it is for idle icons and Do:
- Do put every screen's content on one `.board` and divide it with 1px rule-strong section lines
- Do use blue for anything that acts, red for today, erase and errors, green for added, ready
- (+5 more) Full: .impeccable/design-full.md (read a section when you need its detail)
