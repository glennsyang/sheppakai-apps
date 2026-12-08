---
version: 1
slug: 'src-routes-app-dashboard-page-svelte'
primary_target: 'src/routes/(app)/dashboard/+page.svelte'
related_targets: ['src/routes/(app)/+layout.svelte']
---

# Invest app shell and dashboard

Scope: the whole signed-in app (shell, navigation, every page) plus landing and auth pages, starting
from the dashboard. Mode: Operate. Phone glance, desktop review, trade entry. User: must not look
like budget; must not be dense or terminal-like. Phone first look: portfolio value and today's
change.

## Direction contract

THESIS: The portfolio is published once a day and read like a railway public timetable: fixed
columns, accounts as column groups, honest reference marks with a printed key. Refuses the
sidebar-plus-KPI-cards SaaS dashboard budget ships.

OWN-WORLD: Rail-green top band (#123d33 family) carrying the wordmark in condensed caps, nav and the
publication stamp; cool table-paper ground (#f6f7f4, never cream); black ink; signal red reserved
for reference marks († ‡ §) and changes; deep green for gains, oxide for losses. One family,
Archivo, condensed widths for labels and column heads, normal width for figures, tabular numerals
everywhere. Hairline rule system, a 2px ink rule under page heads, no card shadows, no padded tiles.
Each Account owns a fixed hue from a small wheel, on its column head, chart series and filter chip.
Dark mode: night timetable, band and ground inverted, same rules.

STORY: The owner opens it on the phone, reads value and today's change at once, sees any fired alert
as a † line, then scans Holdings by account. At the desk they review return, dividends and charts.
After a trade they add it from the band's one primary action.

FIRST VIEWPORT: Band 64px: wordmark left, nav (Portfolio, Transactions, Securities, Accounts,
Alerts), "Published 03:00 UTC · closes of <date>" and Add transaction right. Below, the CAD value at
~92px light with cents smaller, today's change and cost under it; right column: total return,
dividends, realized and a value sparkline. A 2px rule, fired-alert † lines, then the Holdings
timetable with account column groups and a key at its foot. Phone: band shrinks to wordmark plus
stamp, value leads at ~56px, bottom tab bar.

FORM: Rail Timetable, position 6 of 7 on the grounded list; seed:f889090a40b0b95e. Signature move:
Holdings set as a timetable, accounts as coloured column groups, notes as reference marks with a
printed key. Raises: fixed tabular cells, changed figures marked once (split-flap); one hairline
rule system (high-density web); one hue per Account (acetate manual); filtering recedes other
columns instead of hiding them (streaming wall).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the
verdict, DESIGN.md, and every shipping raster carrying its provenance
