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

<!-- impeccable:design-map -->

Name: Sheppakai Invest Colors: primary: rail-green-band oklch(0.31 0.05 170); secondary: signal-red
oklch(0.55 0.19 27); tertiary: gain-green oklch(0.47 0.1 158); neutral: table-paper oklch(0.974
0.004 150) (+26 more in the sidecar) Fonts: Archivo Variable (display-lg, display-md, display-sm,
cover-lg, cover, headline-lg, headline, figure, wordmark, title, line, body, tab, label, stamp,
micro) Spacing: gutter-phone 16px, gutter-tablet 24px, gutter-desktop 32px, section 24px, row 12px,
container 80rem Radius: none 0px, sm 0px, md 2px, lg 4px, xl 8px North Star: "The Rail Timetable"
Rules:

- The Signal Red Rule. Signal red marks a note that has a line in the printed key.
- The One Hue Per Account Rule. An Account's hue comes from its index on the wheel and follows it
- The Cool Paper Rule. The ground is cool table paper, faintly green (hue 150).
- The Calm Change Rule. Gains and losses are coloured text, never filled cells, arrows in circles
- The Width-Is-Voice Rule. Words that name things (labels, heads, titles, the wordmark) are
- The Tabular Rule. Every figure uses tabular numerals; only the reference marks reset to
- The Timetable Ramp Rule. New text takes a step from the ramp above.
- The Recede-Don't-Hide Rule. Filtering by Account fades the other Accounts' columns and rows to
- The Rules-Not-Shadows Rule. Surfaces on the page are flat at rest and on hover. Elevation:
- Overlay lift: --elev-md Don't:
- Don't hand-edit `src/lib/components/ui/`.
- Don't use a cream, beige or warm off-white ground.
- Don't reintroduce budget's sidebar, KPI stat cards or pill (segmented) tabs.
- Don't use Signal Red for losses, buttons or banners; losses are Loss Oxide.
- Don't wrap figures in padded tiles or put shadows on in-page surfaces.
- Don't add a second type family or condense a number.
- Don't hide an Account's data when filtering, or value a missing price at zero.
- Don't imply live prices: no tickers, pulses or "live" badges. Do:
- Do leave the Admin area's header, tabs and API keys and logs pages in the look all four apps share
  (`packages/admin-ui`, `docs/adr/0002-shared-admin-pages.md`), not this app's own style.
- Do use `label-caps` for any label, column head or small heading; use the headline voice (bold,
- Do set every figure at normal width with tabular numerals, and colour signed amounts only
- (+5 more) Map: src/app.css Map: src/lib/tone.ts Map: src/lib/account-hue.ts Map:
  src/lib/components/ui/ Full: .impeccable/design-full.md (read a section when you need its detail)
