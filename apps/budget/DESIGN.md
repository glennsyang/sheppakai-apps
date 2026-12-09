---
name: Sheppakai Budget
description:
  Household finances and side-business bookkeeping on one calm surface, with the answer first and
  the month's pace drawn honestly beneath it.
colors:
  page-grey: 'oklch(0.985 0.003 264)'
  panel-white: 'oklch(1 0 0)'
  shell-grey: 'oklch(0.958 0.005 264)'
  ink: 'oklch(0.205 0.012 264)'
  muted-ink: 'oklch(0.515 0.016 264)'
  quiet-fill: 'oklch(0.957 0.005 264)'
  hairline: 'oklch(0.918 0.005 264)'
  input-stroke: 'oklch(0.882 0.007 264)'
  track: 'oklch(0.935 0.005 264)'
  shell-hover: 'oklch(0.925 0.007 264)'
  action-indigo: 'oklch(0.51 0.2 270)'
  on-indigo: 'oklch(0.99 0.004 270)'
  indigo-tint: 'oklch(0.95 0.012 270)'
  focus-indigo: 'oklch(0.6 0.17 270)'
  money-green: 'oklch(0.545 0.135 156)'
  money-amber: 'oklch(0.6 0.14 62)'
  money-red: 'oklch(0.575 0.215 26)'
  series-1: 'oklch(0.62 0.13 240)'
  series-2: 'oklch(0.66 0.12 220)'
  series-3: 'oklch(0.66 0.11 185)'
  series-4: 'oklch(0.63 0.16 310)'
  series-5: 'oklch(0.68 0.15 50)'
  series-6: 'oklch(0.65 0.15 350)'
  series-7: 'oklch(0.72 0.12 95)'
  series-8: 'oklch(0.58 0.06 250)'
typography:
  display:
    fontFamily: "'Inter Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '3.5rem'
    fontWeight: 600
    lineHeight: 1
    letterSpacing: '-0.035em'
    fontFeature: "'tnum', 'cv11', 'ss03'"
    fontVariation: "'opsz' auto"
  display-phone:
    fontFamily: "'Inter Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '2.75rem'
    fontWeight: 600
    lineHeight: 1
    letterSpacing: '-0.035em'
    fontFeature: "'tnum', 'cv11', 'ss03'"
    fontVariation: "'opsz' auto"
  headline:
    fontFamily: "'Inter Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '1.75rem'
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: '-0.025em'
  title:
    fontFamily: "'Inter Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '1rem'
    fontWeight: 600
    lineHeight: 1.5
    letterSpacing: '-0.025em'
  figure:
    fontFamily: "'Inter Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '1.25rem'
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: '-0.025em'
    fontFeature: "'tnum', 'cv11', 'ss03'"
  body:
    fontFamily: "'Inter Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '0.875rem'
    fontWeight: 400
    lineHeight: 1.43
    fontFeature: "'cv11', 'ss03'"
  label:
    fontFamily: "'Inter Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '0.75rem'
    fontWeight: 400
    lineHeight: 1.33
  axis:
    fontFamily: "'Inter Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '0.6875rem'
    fontWeight: 400
    lineHeight: 1.4
    fontFeature: "'tnum'"
rounded:
  sm: '8px'
  md: '10px'
  lg: '12px'
  xl: '16px'
  full: '9999px'
spacing:
  '1': '4px'
  '2': '8px'
  '3': '12px'
  '4': '16px'
  '5': '20px'
  '6': '24px'
  '8': '32px'
components:
  button-primary:
    backgroundColor: '{colors.action-indigo}'
    textColor: '{colors.on-indigo}'
    typography: '{typography.body}'
    rounded: '{rounded.md}'
    padding: '8px 16px'
    height: '36px'
  button-outline:
    backgroundColor: '{colors.page-grey}'
    textColor: '{colors.ink}'
    rounded: '{rounded.md}'
    padding: '8px 16px'
    height: '36px'
  button-outline-hover:
    backgroundColor: '{colors.indigo-tint}'
  input:
    backgroundColor: '{colors.page-grey}'
    textColor: '{colors.ink}'
    rounded: '{rounded.md}'
    padding: '4px 12px'
    height: '36px'
  segmented-control:
    backgroundColor: '{colors.quiet-fill}'
    textColor: '{colors.ink}'
    rounded: '{rounded.lg}'
    padding: '3px'
    height: '36px'
  segmented-control-active:
    backgroundColor: '{colors.page-grey}'
    rounded: '{rounded.md}'
  panel:
    backgroundColor: '{colors.panel-white}'
    textColor: '{colors.ink}'
    rounded: '{rounded.xl}'
    padding: '24px'
  stat-cell:
    backgroundColor: '{colors.panel-white}'
    textColor: '{colors.ink}'
    typography: '{typography.figure}'
    padding: '20px'
  category-row:
    textColor: '{colors.ink}'
    typography: '{typography.body}'
    padding: '12px 20px'
  category-row-hover:
    backgroundColor: '{colors.quiet-fill}'
  meter:
    backgroundColor: '{colors.track}'
    rounded: '{rounded.full}'
    height: '6px'
  nav-item:
    textColor: '{colors.ink}'
    rounded: '{rounded.md}'
    padding: '8px'
    height: '32px'
  nav-item-active:
    backgroundColor: '{colors.shell-hover}'
    textColor: '{colors.ink}'
  page-header:
    textColor: '{colors.ink}'
    typography: '{typography.headline}'
  period-picker:
    backgroundColor: '{colors.panel-white}'
    textColor: '{colors.ink}'
    typography: '{typography.body}'
    rounded: '{rounded.md}'
    height: '36px'
  period-picker-phone:
    height: '44px'
  ledger-panel:
    backgroundColor: '{colors.panel-white}'
    textColor: '{colors.ink}'
    rounded: '{rounded.xl}'
  ledger-table-header:
    textColor: '{colors.muted-ink}'
    typography: '{typography.label}'
    padding: '0 12px'
    height: '40px'
  ledger-table-row:
    textColor: '{colors.ink}'
    typography: '{typography.body}'
    padding: '8px 12px'
    height: '48px'
  ledger-table-row-hover:
    backgroundColor: '{colors.quiet-fill}'
  ledger-row-phone:
    textColor: '{colors.ink}'
    typography: '{typography.body}'
    padding: '10px 8px 10px 16px'
    height: '56px'
  ledger-group-heading:
    backgroundColor: '{colors.quiet-fill}'
    textColor: '{colors.muted-ink}'
    typography: '{typography.label}'
    padding: '6px 16px'
  status-badge:
    backgroundColor: '{colors.quiet-fill}'
    textColor: '{colors.ink}'
    typography: '{typography.label}'
    rounded: '{rounded.md}'
    padding: '0 6px'
    height: '20px'
  status-badge-positive:
    textColor: '{colors.money-green}'
  status-badge-negative:
    textColor: '{colors.money-red}'
  status-badge-muted:
    textColor: '{colors.muted-ink}'
  tag-chip:
    textColor: '{colors.muted-ink}'
    typography: '{typography.axis}'
    rounded: '{rounded.md}'
    padding: '2px 6px'
  dialog:
    backgroundColor: '{colors.panel-white}'
    textColor: '{colors.ink}'
    rounded: '{rounded.xl}'
    padding: '24px'
    width: '512px'
  dialog-sheet:
    backgroundColor: '{colors.panel-white}'
    textColor: '{colors.ink}'
    rounded: '{rounded.xl}'
    padding: '20px'
    width: '100%'
  dialog-title:
    textColor: '{colors.ink}'
    typography: '{typography.title}'
  goal-row:
    textColor: '{colors.ink}'
    typography: '{typography.body}'
    padding: '16px 20px'
  goal-meter:
    backgroundColor: '{colors.track}'
    rounded: '{rounded.full}'
    height: '6px'
  goal-meter-fill:
    backgroundColor: '{colors.money-green}'
  choice-row:
    textColor: '{colors.ink}'
    typography: '{typography.body}'
    padding: '12px 20px'
  choice-radio-selected:
    backgroundColor: '{colors.action-indigo}'
    rounded: '{rounded.full}'
    size: '16px'
  paid-toggle:
    rounded: '{rounded.full}'
    size: '20px'
  paid-toggle-on:
    backgroundColor: '{colors.action-indigo}'
    textColor: '{colors.on-indigo}'
  tab-nav-item:
    textColor: '{colors.muted-ink}'
    typography: '{typography.body}'
    rounded: '{rounded.md}'
    padding: '0 12px'
    height: '30px'
  tab-nav-item-active:
    backgroundColor: '{colors.page-grey}'
    textColor: '{colors.ink}'
  form-message:
    backgroundColor: '{colors.quiet-fill}'
    textColor: '{colors.ink}'
    typography: '{typography.body}'
    rounded: '{rounded.md}'
    padding: '10px 12px'
---

# Design System: Sheppakai Budget

<!-- impeccable:design-map -->

Name: Sheppakai Budget Colors: primary: action-indigo oklch(0.51 0.2 270); secondary: money-green
oklch(0.545 0.135 156); tertiary: series-1 oklch(0.62 0.13 240); neutral: page-grey oklch(0.985
0.003 264) (+22 more in the sidecar) Fonts: Inter Variable (display, display-phone, headline, title,
figure, body, label, axis) Spacing: 1 4px, 2 8px, 3 12px, 4 16px, 5 20px, 6 24px, 8 32px Radius: sm
8px, md 10px, lg 12px, xl 16px, full 9999px North Star: "The Quiet Ledger" Rules:

- The Money Means Money Rule. Green, amber and red appear only when they report money state
- The One Voice Rule. Indigo is for action, selection, focus and the today marker.
- The Separate Bands Rule. Category hues (190, 220, 250, 280, 310, 340, 115) stay out of the money
- The Neutral Ink Rule. Data ink defaults to the foreground colour: the actual-spend line, meter
- The Tabular Money Rule. Every currency amount, percentage and day count is set with
- The Sentence Case Rule. Titles, labels, sidebar nav items ("Savings goals"), tab labels
- The Thumb Rule. Below `md`, every control a thumb hits is 44px: the period picker, toolbar
- The One Header Rule. A route has one header (Headline title plus muted subtitle) and at most one
- The Tonal Dark Rule. In dark mode, a surface is raised by lightness, never by shadow.
- The One Layer Rule. A panel never sits inside another panel. Elevation:
- elev-xs: 0 1px 2px 0 oklch(0.2 0.02 264 / 0.05)
- elev-sm: 0 1px 2px 0 oklch(0.2 0.02 264 / 0.04), 0 2px 8px -2px oklch(0.2 0.02 264 / 0.06)
- elev-md Don't:
- Don't nest a card inside a card.
- Don't use sparklines, progress rings or same-size KPI card grids.
- Don't put gradient washes on surfaces, panels, buttons or text.
- Don't use spinning beams, shimmer borders or looping decorative animation.
- Don't use a money hue for a category, or indigo for a category or chart series.
- Don't put icons before panel titles, uppercase eyebrows or kickers above titles.
- Don't set a second display family or use weight 700 for figures.
- Don't use an amount without `tabular-nums`.
- Don't put summary totals in separate boxes beside the table.
- Don't add a side panel beside the ledger below `2xl`, or one that repeats the stat strip. Map:
  src/lib/components/SettingsSection.svelte Full: .impeccable/design-full.md (read a section when
  you need its detail)
