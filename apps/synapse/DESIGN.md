---
name: Synapse
description:
  A one-page-a-day planner on grid paper, bound in indigo cloth, each domain written in its own pen.
colors:
  cover-indigo: 'oklch(0.34 0.08 263)'
  cover-indigo-deep: 'oklch(0.28 0.07 263)'
  cover-thread: 'oklch(0.93 0.025 255)'
  cover-thread-muted: 'oklch(0.74 0.05 258)'
  grid-paper: 'oklch(0.978 0.004 170)'
  grid-line: 'oklch(0.88 0.02 235 / 0.5)'
  rule-hairline: 'oklch(0.84 0.014 240)'
  rule-strong: 'oklch(0.3 0.012 250)'
  ink: 'oklch(0.24 0.014 255)'
  ink-muted: 'oklch(0.47 0.016 250)'
  sheet-card: 'oklch(0.99 0.003 170)'
  wash-muted: 'oklch(0.95 0.007 220)'
  input-stroke: 'oklch(0.8 0.014 240)'
  focus-ring: 'oklch(0.45 0.13 263)'
  destructive-red: 'oklch(0.55 0.2 27)'
  pen-brand-aizome: 'oklch(0.42 0.11 263)'
  pen-journal-ink-blue: 'oklch(0.48 0.17 258)'
  pen-fitness-green: 'oklch(0.52 0.13 155)'
  pen-tasks-vermilion: 'oklch(0.6 0.19 38)'
  pen-mind-violet: 'oklch(0.5 0.16 300)'
  pen-people-magenta: 'oklch(0.56 0.19 350)'
  pen-worship-walnut: 'oklch(0.47 0.08 55)'
  pen-warn-amber: 'oklch(0.66 0.15 70)'
typography:
  display:
    fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui, sans-serif'
    fontSize: '7.5rem'
    fontWeight: 900
    lineHeight: 0.8
    letterSpacing: '-0.04em'
    fontFeature: 'tnum'
  headline:
    fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui, sans-serif'
    fontSize: '2.25rem'
    fontWeight: 900
    lineHeight: 1.15
    letterSpacing: '-0.02em'
  title:
    fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.125rem'
    fontWeight: 900
    lineHeight: 1.4
    letterSpacing: '-0.025em'
  reading:
    fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui, sans-serif'
    fontSize: '3rem'
    fontWeight: 900
    lineHeight: 1
    fontFeature: 'tnum'
  body:
    fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui, sans-serif'
    fontSize: '0.875rem'
    fontWeight: 400
    lineHeight: 1.43
  prose:
    fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui, sans-serif'
    fontSize: '15px'
    fontWeight: 400
    lineHeight: 1.75
  label:
    fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui, sans-serif'
    fontSize: '0.75rem'
    fontWeight: 700
    lineHeight: 1.33
  running-head:
    fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui, sans-serif'
    fontSize: '0.75rem'
    fontWeight: 900
    letterSpacing: '0.16em'
rounded:
  hairline: '1px'
  sm: '2px'
  md: '3px'
spacing:
  grid: '14px'
  row: '44px'
  gutter: '40px'
  section: '48px'
  sheet-x-mobile: '16px'
  sheet-x-desktop: '32px'
  binding: '10px'
components:
  button-ink:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.grid-paper}'
    rounded: '{rounded.md}'
    typography: '{typography.label}'
    height: '36px'
    padding: '0 14px'
  button-pen:
    backgroundColor: '{colors.pen-tasks-vermilion}'
    textColor: '{colors.grid-paper}'
    rounded: '{rounded.md}'
    height: '36px'
    padding: '0 14px'
  button-outline:
    backgroundColor: '{colors.sheet-card}'
    textColor: '{colors.ink}'
    rounded: '{rounded.md}'
    height: '36px'
    padding: '0 14px'
  button-ghost-hover:
    backgroundColor: '{colors.wash-muted}'
    textColor: '{colors.ink}'
    rounded: '{rounded.md}'
  washi-tag:
    textColor: '{colors.ink}'
    rounded: '{rounded.hairline}'
    padding: '1px 8px'
    typography: '{typography.label}'
  index-tab-active:
    backgroundColor: '{colors.grid-paper}'
    textColor: '{colors.pen-journal-ink-blue}'
    rounded: '{rounded.md}'
    height: '44px'
  pen-check:
    rounded: '{rounded.sm}'
    size: '28px'
  sheet-card:
    backgroundColor: '{colors.sheet-card}'
    textColor: '{colors.ink}'
    rounded: '{rounded.md}'
    padding: '16px'
  input:
    backgroundColor: '{colors.sheet-card}'
    textColor: '{colors.ink}'
    rounded: '{rounded.md}'
    height: '32px'
    padding: '4px 10px'
---

# Design System: Synapse

<!-- impeccable:design-map -->

Name: Synapse Colors: primary: focus-ring oklch(0.45 0.13 263); secondary: pen-journal-ink-blue
oklch(0.48 0.17 258); tertiary: pen-warn-amber oklch(0.66 0.15 70); neutral: cover-indigo oklch(0.34
0.08 263) (+19 more in the sidecar) Fonts: Zen Kaku Gothic New (display, headline, title, reading,
body, prose, label, running-head) Spacing: grid 14px, row 44px, gutter 40px, section 48px,
sheet-x-mobile 16px, sheet-x-desktop 32px, binding 10px Radius: hairline 1px, sm 2px, md 3px North
Star: "The Daybook" Rules:

- The One Pen Per Domain Rule. Each domain writes in exactly one pen, set once as `--pen` on its
- The Pen At Strength Or As Washi Rule. A pen is either full strength on small, meaningful marks
- The Cloth Frames, Paper Holds Rule. Indigo cloth is only the binding around the sheet.
- The One Face Rule. Zen Kaku Gothic New is the only family.
- The Numeral Leads Rule. When a figure matters, it is written large, black-weight and tabular in
- The Ruled Line Rule. Sections are divided by a heading set on a strong hairline, and entries by
- The Paper Lies Flat Rule. Nothing written on the sheet has a drop shadow. Elevation:
- Float low: 0 6px 18px -10px oklch(0.2 0.03 260 / 0.35)
- Float mid: 0 14px 34px -14px oklch(0.2 0.03 260 / 0.4)
- Float high: 0 22px 48px -18px oklch(0.2 0.03 260 / 0.45) Don't:
- Don't put drop shadows on anything written on the sheet; shadows belong only to floating
- Don't wrap dashboard readings or list sections in rounded stat tiles or card grids; rule them
- Don't use a pen for another domain's content, or fill a large area of paper with a solid pen.
- Don't add a second typeface for headings or text, or a gradient greeting.
- Don't make pill-shaped buttons, tags or containers.
- Don't set a small tracked uppercase label or ID above a heading as a kicker; small uppercase
- Don't let paper bounce: no spring, overshoot or scale-up motion on sheet content. Do:
- Do put every app screen on the grid-paper sheet inside the indigo cover, with the running head
- Do declare a section's pen once as `--pen: oklch(var(--color-<pen>))` and let marks, ticks,
- Do leave the Admin area's header, tabs and API keys and logs pages in the look all four apps share
  (`packages/admin-ui`, `docs/adr/0002-shared-admin-pages.md`), not this app's own style.
- Do lead page titles with the 12px pen square and section headings with the 10px square, set on
- Do write key figures as black-weight tabular numerals in the domain pen, labelled in plain
- (+3 more) Map: src/app.css Full: .impeccable/design-full.md (read a section when you need its
  detail)
